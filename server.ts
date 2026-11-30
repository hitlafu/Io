import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { COUNTRIES } from './src/shared/countries.js';
import { TerritoryEngine } from './src/shared/engine.js';
import { getMapById, MAPS } from './src/shared/maps.js';
import { SKINS } from './src/shared/skins.js';
import {
  ArenaShape,
  ChatMessage,
  LeaderboardEntry,
  LobbyPlayer,
  MapId,
  MAX_ROOM_PLAYERS,
  RoomInfo,
  RoomSettings,
  VoicePeerState,
} from './src/shared/types.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.join(process.cwd(), '.data');
const LEADERBOARD_FILE = path.join(DATA_DIR, 'leaderboard.json');

const MAX_TOTAL_ROOMS = 250;
const MAX_WS_PER_IP = 16;
const MAX_CHAT_HISTORY = 40;
const MAX_CHAT_LEN = 160;
const MAX_SIGNAL_BYTES = 16384;

function ensureDataDir() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
  } catch {
    // ignore read-only fs
  }
}

function readLeaderboard(): LeaderboardEntry[] {
  try {
    ensureDataDir();
    if (!fs.existsSync(LEADERBOARD_FILE)) {
      return [];
    }
    const raw = fs.readFileSync(LEADERBOARD_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLeaderboard(entries: LeaderboardEntry[]) {
  try {
    ensureDataDir();
    fs.writeFileSync(LEADERBOARD_FILE, JSON.stringify(entries, null, 2), 'utf-8');
  } catch {
    // ignore write failures
  }
}

let memoryLeaderboard: LeaderboardEntry[] = readLeaderboard();

interface ClientConn {
  id: string;
  ip: string;
  ws: WebSocket;
  roomCode: string | null;
  name: string;
  countryCode: string;
  skinId: string;
  lastSeenMs: number;
  msgWindowStartMs: number;
  msgCountInWindow: number;
  chatTimestamps: number[];
}

interface GameRoom {
  code: string;
  status: 'lobby' | 'playing' | 'ended';
  settings: RoomSettings;
  clients: Map<string, ClientConn>;
  hostId: string;
  engine: TerritoryEngine | null;
  interval: NodeJS.Timeout | null;
  lastTickMs: number;
  createdAtMs: number;
  persistentPublic?: boolean;
  chatHistory: ChatMessage[];
  voicePeers: Map<string, boolean>; // playerId -> muted
}

const rooms = new Map<string, GameRoom>();
const clients = new Map<string, ClientConn>();
const ipWsCounts = new Map<string, number>();
const rateBuckets = new Map<string, number[]>();

function getClientIp(req: http.IncomingMessage): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length > 0) {
    return fwd.split(',')[0].trim().slice(0, 64);
  }
  return (req.socket?.remoteAddress || 'unknown').slice(0, 64);
}

function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const list = rateBuckets.get(key) || [];
  const filtered = list.filter((ts) => now - ts < windowMs);
  if (filtered.length >= maxRequests) {
    rateBuckets.set(key, filtered);
    return false;
  }
  filtered.push(now);
  rateBuckets.set(key, filtered);
  return true;
}

function stripControlChars(val: string): string {
  return val.replace(/[\u0000-\u001F\u007F-\u009F\u202A-\u202E]/g, '');
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  do {
    code = '';
    for (let i = 0; i < 6; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
  } while (rooms.has(code));
  return code;
}

function sanitizeRoomCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.toUpperCase().trim();
  return /^[A-Z0-9]{4,8}$/.test(cleaned) ? cleaned : null;
}

function sanitizeName(name: unknown): string {
  if (typeof name !== 'string') return 'Player';
  const trimmed = stripControlChars(name).trim().slice(0, 16);
  return trimmed || 'Player';
}

function sanitizeChatText(text: unknown): string {
  if (typeof text !== 'string') return '';
  return stripControlChars(text).replace(/\s+/g, ' ').trim().slice(0, MAX_CHAT_LEN);
}

function sanitizeCountryCode(code: unknown): string {
  if (typeof code === 'string') {
    const upper = code.trim().toUpperCase();
    if (COUNTRIES.some((c) => c.code === upper)) {
      return upper;
    }
  }
  return 'GLOBAL';
}

function sanitizeSkinId(skinId: unknown): string {
  if (typeof skinId === 'string' && SKINS.some((s) => s.id === skinId)) {
    return skinId;
  }
  return SKINS[0].id;
}

function sanitizeMapId(mapId: unknown): MapId {
  if (typeof mapId === 'string' && MAPS.some((m) => m.id === mapId)) {
    return mapId as MapId;
  }
  return 'ocean';
}

function sanitizeShape(shape: unknown): ArenaShape {
  const valid: ArenaShape[] = ['circle', 'hexagon', 'diamond', 'stadium', 'star', 'random', 'square'];
  if (typeof shape === 'string' && valid.includes(shape as ArenaShape)) {
    return shape as ArenaShape;
  }
  return 'circle';
}

function sanitizeVoiceSignal(raw: unknown): {
  type: 'offer' | 'answer' | 'candidate';
  sdp?: string;
  candidate?: Record<string, unknown>;
} | null {
  if (!raw || typeof raw !== 'object') return null;
  const serializedLen = JSON.stringify(raw).length;
  if (serializedLen > MAX_SIGNAL_BYTES) return null;
  const obj = raw as Record<string, unknown>;

  if ((obj.type === 'offer' || obj.type === 'answer') && typeof obj.sdp === 'string') {
    if (obj.sdp.length > 12288) return null;
    return { type: obj.type, sdp: obj.sdp };
  }
  if (obj.type === 'candidate' && obj.candidate && typeof obj.candidate === 'object') {
    const cand = obj.candidate as Record<string, unknown>;
    if (typeof cand.candidate !== 'string' || cand.candidate.length > 1024) return null;
    return {
      type: 'candidate',
      candidate: {
        candidate: cand.candidate,
        sdpMid: typeof cand.sdpMid === 'string' ? cand.sdpMid.slice(0, 64) : undefined,
        sdpMLineIndex: typeof cand.sdpMLineIndex === 'number' ? cand.sdpMLineIndex : undefined,
      },
    };
  }
  return null;
}

function sendJson(ws: WebSocket, payload: unknown) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function getRoomInfo(room: GameRoom): RoomInfo {
  const players: LobbyPlayer[] = [];
  let num = 1;
  for (const c of room.clients.values()) {
    players.push({
      id: c.id,
      numId: num++,
      name: c.name,
      countryCode: c.countryCode,
      skinId: c.skinId,
      isHost: c.id === room.hostId,
      isBot: false,
      ready: true,
    });
  }
  return {
    code: room.code,
    status: room.status,
    maxPlayers: MAX_ROOM_PLAYERS,
    settings: room.settings,
    players,
  };
}

function getRoomVoicePeers(room: GameRoom): VoicePeerState[] {
  const peers: VoicePeerState[] = [];
  for (const [playerId, muted] of room.voicePeers.entries()) {
    const c = room.clients.get(playerId);
    if (!c) continue;
    peers.push({
      playerId,
      name: c.name,
      skinId: c.skinId,
      muted,
    });
  }
  return peers;
}

function broadcastRoom(room: GameRoom, payload: unknown) {
  const raw = JSON.stringify(payload);
  for (const c of room.clients.values()) {
    if (c.ws.readyState === WebSocket.OPEN) {
      c.ws.send(raw);
    }
  }
}

function stopRoomLoop(room: GameRoom) {
  if (room.interval) {
    clearInterval(room.interval);
    room.interval = null;
  }
}

function startRoomMatch(room: GameRoom) {
  stopRoomLoop(room);
  room.status = 'playing';
  room.engine = new TerritoryEngine({
    mapId: room.settings.mapId,
    arenaShape: room.settings.arenaShape,
    arenaSize: room.settings.arenaSize,
    speedMode: room.settings.speedMode,
    matchMode: room.settings.matchMode,
    botDifficulty: 'competitive',
    autoRespawnBots: true,
  });

  for (const c of room.clients.values()) {
    room.engine.addPlayer(c.id, c.name, c.skinId, false, c.countryCode);
  }

  // Private rooms never spawn AI bots — strictly real players only
  if (room.settings.isPublic && room.settings.botCount > 0) {
    room.engine.addBots(room.settings.botCount);
  }

  const initialPayload = room.engine.getFullStatePayload();
  broadcastRoom(room, {
    type: 'match_started',
    room: getRoomInfo(room),
    world: initialPayload,
    chatHistory: room.chatHistory,
    voicePeers: getRoomVoicePeers(room),
  });

  room.lastTickMs = Date.now();
  room.interval = setInterval(() => {
    if (!room.engine || room.status !== 'playing') return;
    const now = Date.now();
    const dt = (now - room.lastTickMs) / 1000;
    room.lastTickMs = now;

    const tickPayload = room.engine.step(dt);
    broadcastRoom(room, {
      type: 'world_tick',
      world: tickPayload,
    });

    if (room.settings.matchMode === 'timed' && tickPayload.timeLeft <= 0) {
      room.status = 'ended';
      stopRoomLoop(room);
      const sorted = [...tickPayload.players].sort(
        (a, b) => b.territoryPct - a.territoryPct || b.score - a.score
      );
      broadcastRoom(room, {
        type: 'match_ended',
        winner: sorted[0] || null,
        players: sorted,
      });
    }
  }, 40);
}

function leaveCurrentRoom(client: ClientConn) {
  if (!client.roomCode) return;
  const room = rooms.get(client.roomCode);
  client.roomCode = null;
  if (!room) return;

  const wasInVoice = room.voicePeers.delete(client.id);
  room.clients.delete(client.id);
  if (room.engine) {
    room.engine.removePlayer(client.id);
  }

  if (room.clients.size === 0) {
    stopRoomLoop(room);
    if (room.persistentPublic) {
      room.status = 'lobby';
      room.engine = null;
      room.hostId = '';
      room.voicePeers.clear();
      room.chatHistory = [];
    } else {
      rooms.delete(room.code);
    }
    return;
  }

  if (room.hostId === client.id) {
    const nextHost = room.clients.values().next().value;
    if (nextHost) {
      room.hostId = nextHost.id;
    }
  }

  broadcastRoom(room, {
    type: 'room_updated',
    room: getRoomInfo(room),
  });
  if (wasInVoice) {
    broadcastRoom(room, {
      type: 'voice_peers',
      peers: getRoomVoicePeers(room),
    });
  }
}

function createRoomObject(
  code: string,
  hostId: string,
  settings?: Partial<RoomSettings>
): GameRoom {
  const mapId = sanitizeMapId(settings?.mapId || 'ocean');
  const mapDef = getMapById(mapId);
  const isPublic = Boolean(settings?.isPublic);
  const resolvedBots = isPublic
    ? typeof settings?.botCount === 'number' && Number.isFinite(settings.botCount)
      ? Math.max(0, Math.min(8, Math.round(settings.botCount)))
      : 3
    : 0;

  return {
    code,
    status: 'lobby',
    settings: {
      mapId,
      arenaShape: settings?.arenaShape ? sanitizeShape(settings.arenaShape) : mapDef.defaultShape,
      arenaSize: settings?.arenaSize || 'standard',
      speedMode: settings?.speedMode || 'normal',
      matchMode: settings?.matchMode || 'endless',
      botCount: resolvedBots,
      isPublic,
    },
    clients: new Map(),
    hostId,
    engine: null,
    interval: null,
    lastTickMs: Date.now(),
    createdAtMs: Date.now(),
    chatHistory: [],
    voicePeers: new Map(),
  };
}

async function bootstrap() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', true);
  app.use(express.json({ limit: '16kb' }));

  // Baseline HTTP security headers (iframe-compatible for preview & deployed web)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'microphone=(self), camera=(), geolocation=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, activeRooms: rooms.size, connectedPlayers: clients.size });
  });

  // Seed one default open 8-player public arena room so players always see an open room
  const defaultPublic = createRoomObject('PUBLIC', '', {
    mapId: 'ocean',
    arenaShape: 'circle',
    arenaSize: 'standard',
    speedMode: 'normal',
    matchMode: 'endless',
    botCount: 3,
    isPublic: true,
  });
  defaultPublic.persistentPublic = true;
  rooms.set('PUBLIC', defaultPublic);

  // Public & cURL-friendly room listing & creation API
  app.get('/api/rooms', (_req, res) => {
    const publicRooms: RoomInfo[] = [];
    for (const room of rooms.values()) {
      if (room.settings.isPublic && room.clients.size < MAX_ROOM_PLAYERS && room.status !== 'ended') {
        publicRooms.push(getRoomInfo(room));
      }
    }
    publicRooms.sort((a, b) => b.players.length - a.players.length);
    res.json({ rooms: publicRooms });
  });

  app.post('/api/rooms', (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`http_room_${ip}`, 12, 60_000)) {
      res.status(429).json({ error: 'Too many rooms created. Please wait a minute.' });
      return;
    }
    if (rooms.size >= MAX_TOTAL_ROOMS) {
      res.status(503).json({ error: 'Server room capacity reached. Try joining an open room.' });
      return;
    }

    const body = req.body || {};
    const isPublic = Boolean(body.isPublic);
    const code = generateRoomCode();
    const room = createRoomObject(code, '', {
      mapId: sanitizeMapId(body.mapId),
      arenaShape: body.arenaShape ? sanitizeShape(body.arenaShape) : undefined,
      isPublic,
      botCount: isPublic
        ? typeof body.botCount === 'number' && Number.isFinite(body.botCount)
          ? Math.max(0, Math.min(8, Math.round(body.botCount)))
          : 3
        : 0,
    });
    rooms.set(code, room);
    const proto = req.headers['x-forwarded-proto'] || req.protocol || 'https';
    const host = req.headers['x-forwarded-host'] || req.get('host') || 'localhost:3000';
    const joinUrl = `${proto}://${host}/?room=${code}`;
    res.status(201).json({ code, joinUrl, room: getRoomInfo(room) });
  });

  app.get('/api/rooms/:code', (req, res) => {
    const code = sanitizeRoomCode(req.params.code);
    if (!code) {
      res.status(400).json({ error: 'Invalid room code' });
      return;
    }
    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ error: 'Room not found' });
      return;
    }
    res.json({ room: getRoomInfo(room) });
  });

  app.get('/api/leaderboard', (req, res) => {
    const mode = req.query.mode;
    let items = [...memoryLeaderboard];
    if (mode === 'solo' || mode === 'multiplayer') {
      items = items.filter((e) => e.mode === mode);
    }
    items.sort((a, b) => b.territoryPct - a.territoryPct || b.score - a.score);
    res.json({ entries: items.slice(0, 50) });
  });

  app.post('/api/leaderboard', (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`http_lb_${ip}`, 12, 60_000)) {
      res.status(429).json({ error: 'Rate limit exceeded for leaderboard submissions' });
      return;
    }

    const body = req.body || {};
    const score = Number(body.score);
    const territoryPct = Number(body.territoryPct);
    const kills = Number(body.kills);

    if (
      !Number.isFinite(score) ||
      !Number.isFinite(territoryPct) ||
      score <= 0 ||
      score > 500_000 ||
      territoryPct < 0 ||
      territoryPct > 100
    ) {
      res.status(400).json({ error: 'Invalid score payload' });
      return;
    }

    const entry: LeaderboardEntry = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      name: sanitizeName(body.name),
      countryCode: sanitizeCountryCode(body.countryCode),
      skinId: sanitizeSkinId(body.skinId),
      score: Math.round(score),
      territoryPct: Math.round(territoryPct * 100) / 100,
      kills: Math.min(500, Math.max(0, Math.round(Number.isFinite(kills) ? kills : 0))),
      mode: body.mode === 'multiplayer' ? 'multiplayer' : 'solo',
      won: Boolean(body.won),
      createdAt: new Date().toISOString(),
    };

    memoryLeaderboard.push(entry);
    memoryLeaderboard.sort((a, b) => b.territoryPct - a.territoryPct || b.score - a.score);
    memoryLeaderboard = memoryLeaderboard.slice(0, 100);
    writeLeaderboard(memoryLeaderboard);

    res.status(201).json({ entry });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({
    server,
    path: '/ws',
    maxPayload: 32 * 1024,
  });

  let connSeq = 1;

  // Periodic cleanup for idle rooms, stale sockets, and expired rate buckets
  setInterval(() => {
    const now = Date.now();
    for (const [code, room] of rooms.entries()) {
      if (!room.persistentPublic && room.clients.size === 0 && now - room.createdAtMs > 10 * 60 * 1000) {
        stopRoomLoop(room);
        rooms.delete(code);
      }
    }
    for (const c of clients.values()) {
      if (now - c.lastSeenMs > 95_000) {
        c.ws.terminate();
      }
    }
    for (const [key, list] of rateBuckets.entries()) {
      const fresh = list.filter((ts) => now - ts < 60_000);
      if (fresh.length === 0) rateBuckets.delete(key);
      else rateBuckets.set(key, fresh);
    }
  }, 45 * 1000);

  wss.on('connection', (ws, req) => {
    const ip = getClientIp(req);
    const activeFromIp = ipWsCounts.get(ip) || 0;
    if (activeFromIp >= MAX_WS_PER_IP) {
      ws.close(1008, 'Too many active connections');
      return;
    }
    ipWsCounts.set(ip, activeFromIp + 1);

    const clientId = `p_${connSeq++}_${Math.random().toString(36).slice(2, 6)}`;
    const client: ClientConn = {
      id: clientId,
      ip,
      ws,
      roomCode: null,
      name: 'Player',
      countryCode: 'GLOBAL',
      skinId: SKINS[0].id,
      lastSeenMs: Date.now(),
      msgWindowStartMs: Date.now(),
      msgCountInWindow: 0,
      chatTimestamps: [],
    };
    clients.set(clientId, client);

    sendJson(ws, { type: 'connected', playerId: clientId });

    ws.on('message', (raw) => {
      const now = Date.now();
      client.lastSeenMs = now;

      // Per-socket message flood guard (80 packets/sec ceiling)
      if (now - client.msgWindowStartMs >= 1000) {
        client.msgWindowStartMs = now;
        client.msgCountInWindow = 0;
      }
      client.msgCountInWindow++;
      if (client.msgCountInWindow > 80) {
        return;
      }

      try {
        const msg = JSON.parse(raw.toString());
        if (!msg || typeof msg.type !== 'string') return;

        switch (msg.type) {
          case 'ping': {
            const ts = typeof msg.ts === 'number' && Number.isFinite(msg.ts) ? msg.ts : now;
            sendJson(ws, { type: 'pong', ts });
            break;
          }

          case 'create_room': {
            if (!checkRateLimit(`ws_create_${client.ip}`, 10, 60_000)) {
              sendJson(ws, { type: 'room_error', message: 'Please wait a moment before creating another room.' });
              return;
            }
            if (rooms.size >= MAX_TOTAL_ROOMS) {
              sendJson(ws, { type: 'room_error', message: 'Server room limit reached.' });
              return;
            }

            leaveCurrentRoom(client);
            client.name = sanitizeName(msg.name);
            client.countryCode = sanitizeCountryCode(msg.countryCode);
            client.skinId = sanitizeSkinId(msg.skinId);

            const isPublic = Boolean(msg.isPublic);
            const code = generateRoomCode();
            const room = createRoomObject(code, client.id, {
              mapId: sanitizeMapId(msg.mapId),
              arenaShape: msg.arenaShape ? sanitizeShape(msg.arenaShape) : undefined,
              isPublic,
              botCount: isPublic
                ? typeof msg.botCount === 'number' && Number.isFinite(msg.botCount)
                  ? msg.botCount
                  : 3
                : 0,
            });
            room.clients.set(client.id, client);
            rooms.set(code, room);
            client.roomCode = code;

            sendJson(ws, {
              type: 'room_joined',
              playerId: client.id,
              room: getRoomInfo(room),
              chatHistory: room.chatHistory,
              voicePeers: getRoomVoicePeers(room),
            });
            break;
          }

          case 'quick_match': {
            leaveCurrentRoom(client);
            client.name = sanitizeName(msg.name);
            client.countryCode = sanitizeCountryCode(msg.countryCode);
            client.skinId = sanitizeSkinId(msg.skinId);

            const openPublic = Array.from(rooms.values())
              .filter(
                (r) =>
                  r.settings.isPublic &&
                  r.clients.size < MAX_ROOM_PLAYERS &&
                  r.status !== 'ended'
              )
              .sort((a, b) => b.clients.size - a.clients.size);

            let targetRoom: GameRoom | null = openPublic[0] || null;

            if (!targetRoom) {
              if (rooms.size >= MAX_TOTAL_ROOMS) {
                sendJson(ws, { type: 'room_error', message: 'Server room limit reached.' });
                return;
              }
              const code = generateRoomCode();
              targetRoom = createRoomObject(code, client.id, {
                mapId: sanitizeMapId(msg.mapId),
                arenaShape: msg.arenaShape ? sanitizeShape(msg.arenaShape) : 'circle',
                isPublic: true,
                botCount: 3,
              });
              rooms.set(code, targetRoom);
              targetRoom.clients.set(client.id, client);
              client.roomCode = code;
              startRoomMatch(targetRoom);
            } else {
              if (!targetRoom.hostId || !targetRoom.clients.has(targetRoom.hostId)) {
                targetRoom.hostId = client.id;
              }
              targetRoom.clients.set(client.id, client);
              client.roomCode = targetRoom.code;

              if (targetRoom.status === 'playing' && targetRoom.engine) {
                targetRoom.engine.addPlayer(
                  client.id,
                  client.name,
                  client.skinId,
                  false,
                  client.countryCode
                );
                sendJson(ws, {
                  type: 'match_started',
                  room: getRoomInfo(targetRoom),
                  world: targetRoom.engine.getFullStatePayload(),
                  chatHistory: targetRoom.chatHistory,
                  voicePeers: getRoomVoicePeers(targetRoom),
                });
                broadcastRoom(targetRoom, {
                  type: 'room_updated',
                  room: getRoomInfo(targetRoom),
                });
              } else {
                startRoomMatch(targetRoom);
              }
            }
            break;
          }

          case 'join_room': {
            const code = sanitizeRoomCode(msg.code);
            if (!code) {
              sendJson(ws, { type: 'room_error', message: 'Enter a valid 6-character room code.' });
              return;
            }
            const room = rooms.get(code);
            if (!room) {
              sendJson(ws, { type: 'room_error', message: `Room "${code}" not found.` });
              return;
            }
            if (room.clients.size >= MAX_ROOM_PLAYERS) {
              sendJson(ws, {
                type: 'room_error',
                message: `Room is full (${MAX_ROOM_PLAYERS} players max).`,
              });
              return;
            }

            leaveCurrentRoom(client);
            client.name = sanitizeName(msg.name);
            client.countryCode = sanitizeCountryCode(msg.countryCode);
            client.skinId = sanitizeSkinId(msg.skinId);
            client.roomCode = code;
            if (!room.hostId || !room.clients.has(room.hostId)) {
              room.hostId = client.id;
            }
            room.clients.set(client.id, client);

            if (room.status === 'playing' && room.engine) {
              room.engine.addPlayer(
                client.id,
                client.name,
                client.skinId,
                false,
                client.countryCode
              );
              sendJson(ws, {
                type: 'match_started',
                room: getRoomInfo(room),
                world: room.engine.getFullStatePayload(),
                chatHistory: room.chatHistory,
                voicePeers: getRoomVoicePeers(room),
              });
              broadcastRoom(room, {
                type: 'room_updated',
                room: getRoomInfo(room),
              });
            } else {
              if (room.status === 'ended') {
                room.status = 'lobby';
              }
              sendJson(ws, {
                type: 'room_joined',
                playerId: client.id,
                room: getRoomInfo(room),
                chatHistory: room.chatHistory,
                voicePeers: getRoomVoicePeers(room),
              });
              broadcastRoom(room, {
                type: 'room_updated',
                room: getRoomInfo(room),
              });
            }
            break;
          }

          case 'update_player': {
            if (client.roomCode) {
              const room = rooms.get(client.roomCode);
              if (room && room.status === 'playing') return;
            }
            client.name = sanitizeName(msg.name);
            client.countryCode = sanitizeCountryCode(msg.countryCode);
            client.skinId = sanitizeSkinId(msg.skinId);
            if (client.roomCode) {
              const room = rooms.get(client.roomCode);
              if (room) {
                broadcastRoom(room, {
                  type: 'room_updated',
                  room: getRoomInfo(room),
                });
                if (room.voicePeers.has(client.id)) {
                  broadcastRoom(room, {
                    type: 'voice_peers',
                    peers: getRoomVoicePeers(room),
                  });
                }
              }
            }
            break;
          }

          case 'update_room_settings': {
            if (!client.roomCode) return;
            const room = rooms.get(client.roomCode);
            if (!room || room.hostId !== client.id || room.status === 'playing') return;

            const s = msg.settings || {};
            if (typeof s.mapId === 'string' && MAPS.some((m) => m.id === s.mapId)) {
              room.settings.mapId = s.mapId as MapId;
            }
            if (s.arenaShape) {
              room.settings.arenaShape = sanitizeShape(s.arenaShape);
            }
            if (s.arenaSize === 'compact' || s.arenaSize === 'standard' || s.arenaSize === 'grand') {
              room.settings.arenaSize = s.arenaSize;
            }
            if (s.speedMode === 'normal' || s.speedMode === 'turbo') {
              room.settings.speedMode = s.speedMode;
            }
            if (s.matchMode === 'endless' || s.matchMode === 'timed') {
              room.settings.matchMode = s.matchMode;
            }
            if (!room.persistentPublic && typeof s.isPublic === 'boolean') {
              room.settings.isPublic = s.isPublic;
            }
            if (!room.settings.isPublic) {
              room.settings.botCount = 0;
            } else if (typeof s.botCount === 'number' && Number.isFinite(s.botCount)) {
              room.settings.botCount = Math.max(0, Math.min(8, Math.round(s.botCount)));
            }

            broadcastRoom(room, {
              type: 'room_updated',
              room: getRoomInfo(room),
            });
            break;
          }

          case 'chat_message': {
            if (!client.roomCode) return;
            const room = rooms.get(client.roomCode);
            if (!room) return;

            // Max 5 chat messages per 4 seconds
            client.chatTimestamps = client.chatTimestamps.filter((t) => now - t < 4000);
            if (client.chatTimestamps.length >= 5) return;

            const text = sanitizeChatText(msg.text);
            if (!text) return;

            client.chatTimestamps.push(now);
            const chatMsg: ChatMessage = {
              id: `msg_${now}_${Math.random().toString(36).slice(2, 7)}`,
              senderId: client.id,
              senderName: client.name,
              senderCountry: client.countryCode,
              senderSkinId: client.skinId,
              text,
              createdAt: now,
            };
            room.chatHistory.push(chatMsg);
            if (room.chatHistory.length > MAX_CHAT_HISTORY) {
              room.chatHistory.shift();
            }

            broadcastRoom(room, {
              type: 'chat_message',
              message: chatMsg,
            });
            break;
          }

          case 'voice_join': {
            if (!client.roomCode) return;
            const room = rooms.get(client.roomCode);
            if (!room) return;
            room.voicePeers.set(client.id, Boolean(msg.muted));
            broadcastRoom(room, {
              type: 'voice_peers',
              peers: getRoomVoicePeers(room),
            });
            break;
          }

          case 'voice_leave': {
            if (!client.roomCode) return;
            const room = rooms.get(client.roomCode);
            if (!room) return;
            if (room.voicePeers.delete(client.id)) {
              broadcastRoom(room, {
                type: 'voice_peers',
                peers: getRoomVoicePeers(room),
              });
            }
            break;
          }

          case 'voice_mute': {
            if (!client.roomCode) return;
            const room = rooms.get(client.roomCode);
            if (!room || !room.voicePeers.has(client.id)) return;
            room.voicePeers.set(client.id, Boolean(msg.muted));
            broadcastRoom(room, {
              type: 'voice_peers',
              peers: getRoomVoicePeers(room),
            });
            break;
          }

          case 'voice_signal': {
            if (!client.roomCode) return;
            const room = rooms.get(client.roomCode);
            if (!room || !room.voicePeers.has(client.id)) return;
            if (typeof msg.toId !== 'string') return;
            const target = room.clients.get(msg.toId);
            if (!target || target.id === client.id || !room.voicePeers.has(target.id)) return;

            const safeSignal = sanitizeVoiceSignal(msg.signal);
            if (!safeSignal) return;

            sendJson(target.ws, {
              type: 'voice_signal',
              fromId: client.id,
              signal: safeSignal,
            });
            break;
          }

          case 'start_match': {
            if (!client.roomCode) return;
            const room = rooms.get(client.roomCode);
            if (!room || room.hostId !== client.id) return;
            startRoomMatch(room);
            break;
          }

          case 'return_to_lobby': {
            if (!client.roomCode) return;
            const room = rooms.get(client.roomCode);
            if (!room || room.hostId !== client.id) return;
            stopRoomLoop(room);
            room.status = 'lobby';
            room.engine = null;
            broadcastRoom(room, {
              type: 'room_updated',
              room: getRoomInfo(room),
            });
            break;
          }

          case 'input': {
            if (!client.roomCode) return;
            const room = rooms.get(client.roomCode);
            if (!room || !room.engine || room.status !== 'playing') return;
            let angleArg: number | null = null;
            if (msg.angle !== null && msg.angle !== undefined) {
              const parsed = Number(msg.angle);
              if (Number.isFinite(parsed)) {
                angleArg = parsed;
              }
            }
            room.engine.setPlayerInput(
              client.id,
              angleArg,
              Boolean(msg.boost),
              Boolean(msg.power)
            );
            break;
          }

          case 'respawn': {
            if (!client.roomCode) return;
            const room = rooms.get(client.roomCode);
            if (!room || !room.engine || room.status !== 'playing') return;
            room.engine.respawnPlayer(client.id);
            break;
          }

          case 'leave_room': {
            leaveCurrentRoom(client);
            break;
          }
        }
      } catch {
        // ignore malformed packets
      }
    });

    ws.on('close', () => {
      leaveCurrentRoom(client);
      clients.delete(client.id);
      const count = ipWsCounts.get(client.ip) || 1;
      if (count <= 1) ipWsCounts.delete(client.ip);
      else ipWsCounts.set(client.ip, count - 1);
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`ChromaLoop server running on http://0.0.0.0:${PORT}`);
  });
}

bootstrap();
