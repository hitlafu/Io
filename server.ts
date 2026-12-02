import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { COUNTRIES } from './src/shared/countries.js';
import { TerritoryEngine } from './src/shared/engine.js';
import { getMapById, MAPS } from './src/shared/maps.js';
import { DEFAULT_STARTER_SKINS, getSkinById, isSkinUnlockedInRanked, SKINS } from './src/shared/skins.js';
import { evaluateUnlockedBadges } from './src/shared/badges.js';
import {
  AccountAchievementId,
  AdminActionType,
  ArenaShape,
  ChatMessage,
  LeaderboardEntry,
  LobbyPlayer,
  MapId,
  MatchHistoryRecord,
  MAX_ROOM_PLAYERS,
  MpesaClaim,
  PayoutSplit,
  PayoutSummary,
  PlayerAccountSummary,
  PlayerSnapshot,
  RoomInfo,
  RoomKind,
  RoomSettings,
  SeatPaymentStatus,
  SideBet,
  VoicePeerState,
  WagerSettings,
  WagerWinRule,
} from './src/shared/types.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.join(process.cwd(), '.data');
const LEADERBOARD_FILE = path.join(DATA_DIR, 'leaderboard.json');
const ACCOUNTS_FILE = path.join(DATA_DIR, 'accounts.json');
const SESSIONS_FILE = path.join(DATA_DIR, 'sessions.json');

const MAX_TOTAL_ROOMS = 250;
const MAX_WS_PER_IP = 16;
const MAX_CHAT_HISTORY = 40;
const MAX_CHAT_LEN = 160;
const MAX_SIGNAL_BYTES = 32768;
const SESSION_COOKIE_NAME = 'chromaloop_sid';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

interface StoredAccount {
  id: string;
  username: string;
  passwordHash: string;
  nickname: string;
  countryCode: string;
  skinId: string;
  xp: number;
  coins: number;
  unlockedSkins?: string[];
  adRewardsCount?: number;
  adCoinsEarned?: number;
  lastAdRewardAt?: number;
  gamesPlayed: number;
  wins: number;
  winStreak: number;
  bestWinStreak: number;
  bestPct: number;
  bestScore: number;
  totalKills: number;
  achievements: AccountAchievementId[];
  recentMatches: MatchHistoryRecord[];
  createdAt: string;
}

interface StoredSession {
  tokenHash: string;
  userId: string;
  expiresAt: number;
}

function ensureDataDir() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
  } catch {
    // ignore read-only fs
  }
}

function readJsonArray<T>(filePath: string): T[] {
  try {
    ensureDataDir();
    if (!fs.existsSync(filePath)) {
      return [];
    }
    const raw = fs.readFileSync(filePath, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function writeJsonArray<T>(filePath: string, items: T[]) {
  try {
    ensureDataDir();
    fs.writeFileSync(filePath, JSON.stringify(items, null, 2), 'utf-8');
  } catch {
    // ignore write failures
  }
}

let memoryLeaderboard: LeaderboardEntry[] = readJsonArray<LeaderboardEntry>(LEADERBOARD_FILE);
let memoryAccounts: StoredAccount[] = readJsonArray<StoredAccount>(ACCOUNTS_FILE);
let memorySessions: StoredSession[] = readJsonArray<StoredSession>(SESSIONS_FILE).filter(
  (s) => s && typeof s.expiresAt === 'number' && s.expiresAt > Date.now()
);

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function sanitizeUsername(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const normalized = raw.trim().toLowerCase();
  return /^[a-z0-9_]{3,20}$/.test(normalized) ? normalized : null;
}

function computeLevelFromXp(xp: number): number {
  return Math.max(1, Math.floor(Math.max(0, xp) / 500) + 1);
}

function getNormalizedUnlockedSkins(acc: StoredAccount): string[] {
  const level = computeLevelFromXp(acc.xp);
  const owned = new Set<string>(DEFAULT_STARTER_SKINS);
  if (Array.isArray(acc.unlockedSkins)) {
    for (const id of acc.unlockedSkins) {
      if (SKINS.some((s) => s.id === id)) owned.add(id);
    }
  }
  for (const s of SKINS) {
    if (level >= s.unlockLevel) {
      owned.add(s.id);
    }
  }
  return Array.from(owned);
}

function toAccountSummary(acc: StoredAccount): PlayerAccountSummary {
  const level = computeLevelFromXp(acc.xp);
  return {
    id: acc.id,
    username: acc.username,
    nickname: acc.nickname,
    countryCode: acc.countryCode,
    skinId: acc.skinId,
    xp: acc.xp,
    level,
    coins: acc.coins,
    unlockedSkins: getNormalizedUnlockedSkins(acc),
    adRewardsCount: acc.adRewardsCount || 0,
    adCoinsEarned: acc.adCoinsEarned || 0,
    gamesPlayed: acc.gamesPlayed,
    wins: acc.wins,
    winStreak: acc.winStreak,
    bestWinStreak: acc.bestWinStreak,
    bestPct: acc.bestPct,
    bestScore: acc.bestScore,
    totalKills: acc.totalKills,
    achievements: acc.achievements,
    recentMatches: acc.recentMatches,
    createdAt: acc.createdAt,
  };
}

function parseCookies(req: express.Request): Record<string, string> {
  const header = req.headers.cookie;
  const result: Record<string, string> = {};
  if (!header) return result;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

function isHttpsRequest(req: express.Request): boolean {
  const xfProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  return Boolean(req.secure || xfProto === 'https');
}

function setSessionCookie(req: express.Request, res: express.Response, token: string) {
  const secure = isHttpsRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
    secure ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (secure) {
    parts.push('Secure', 'Partitioned');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req: express.Request, res: express.Response) {
  const secure = isHttpsRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
    secure ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (secure) {
    parts.push('Secure', 'Partitioned');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function createAccountSession(userId: string): string {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  memorySessions = memorySessions.filter((s) => s.expiresAt > now);
  memorySessions.push({
    tokenHash: hashSessionToken(rawToken),
    userId,
    expiresAt: now + SESSION_TTL_MS,
  });
  if (memorySessions.length > 2000) {
    memorySessions = memorySessions.slice(-2000);
  }
  writeJsonArray(SESSIONS_FILE, memorySessions);
  return rawToken;
}

function verifyMutationCsrf(req: express.Request): boolean {
  if (req.headers['x-requested-with'] === 'ChromaLoop') return true;
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const originHost = new URL(origin).host;
    const targetHost = String(req.headers['x-forwarded-host'] || req.headers.host || '');
    return Boolean(originHost && targetHost && originHost === targetHost);
  } catch {
    return false;
  }
}

function resolveAuthenticatedAccount(
  req: express.Request,
  requireCsrfOnCookie = false
): StoredAccount | null {
  const authHeader = req.headers.authorization;
  let token = '';
  let fromCookie = false;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else {
    const cookies = parseCookies(req);
    if (cookies[SESSION_COOKIE_NAME]) {
      token = cookies[SESSION_COOKIE_NAME];
      fromCookie = true;
    }
  }
  if (!token) return null;
  if (fromCookie && requireCsrfOnCookie && !verifyMutationCsrf(req)) {
    return null;
  }
  const hashed = hashSessionToken(token);
  const session = memorySessions.find((s) => s.tokenHash === hashed && s.expiresAt > Date.now());
  if (!session) return null;
  return memoryAccounts.find((a) => a.id === session.userId) || null;
}

function upsertLeaderboardForEntry(entry: LeaderboardEntry) {
  memoryLeaderboard.push(entry);
  memoryLeaderboard.sort((a, b) => b.territoryPct - a.territoryPct || b.score - a.score);
  memoryLeaderboard = memoryLeaderboard.slice(0, 100);
  writeJsonArray(LEADERBOARD_FILE, memoryLeaderboard);
}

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
  seatStatus: SeatPaymentStatus;
  paidAmountKes: number;
  mpesaPhone?: string;
  needsTerritoryResync?: boolean;
}

interface PendingStkCheckout {
  roomCode: string;
  playerId: string;
  amountKes: number;
  phoneNumber: string;
  purpose: 'seat' | 'side_bet';
  targetPlayerId?: string;
  targetPlayerName?: string;
  createdAt: number;
}

interface GameRoom {
  code: string;
  status: 'lobby' | 'playing' | 'ended';
  settings: RoomSettings;
  clients: Map<string, ClientConn>;
  hostId: string;
  adminToken: string;
  pausedByAdmin: boolean;
  lastPauseBroadcastMs: number;
  startedContenderCount: number;
  engine: TerritoryEngine | null;
  interval: NodeJS.Timeout | null;
  lastTickMs: number;
  createdAtMs: number;
  persistentPublic?: boolean;
  chatHistory: ChatMessage[];
  voicePeers: Map<string, boolean>; // playerId -> muted
  claims: MpesaClaim[];
  sideBets: SideBet[];
  usedTxCodes: Set<string>;
  payoutSummary?: PayoutSummary;
}

const rooms = new Map<string, GameRoom>();
const clients = new Map<string, ClientConn>();
const ipWsCounts = new Map<string, number>();
const rateBuckets = new Map<string, number[]>();
const pendingStkCheckouts = new Map<string, PendingStkCheckout>();

function isDarajaConfigured(): boolean {
  return Boolean(
    process.env.MPESA_CONSUMER_KEY?.trim() &&
      process.env.MPESA_CONSUMER_SECRET?.trim() &&
      process.env.MPESA_SHORTCODE?.trim() &&
      process.env.MPESA_PASSKEY?.trim()
  );
}

function getDarajaBaseUrl(): string {
  return process.env.MPESA_ENV === 'production'
    ? 'https://api.safaricom.co.ke'
    : 'https://sandbox.safaricom.co.ke';
}

function formatMpesaTimestamp(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    date.getFullYear() +
    pad(date.getMonth() + 1) +
    pad(date.getDate()) +
    pad(date.getHours()) +
    pad(date.getMinutes()) +
    pad(date.getSeconds())
  );
}

async function initiateDarajaStkPush(params: {
  phone254: string;
  amountKes: number;
  accountRef: string;
  description: string;
  callbackUrl: string;
}): Promise<{ checkoutRequestId: string; customerMessage: string }> {
  const baseUrl = getDarajaBaseUrl();
  const key = process.env.MPESA_CONSUMER_KEY!.trim();
  const secret = process.env.MPESA_CONSUMER_SECRET!.trim();
  const shortcode = process.env.MPESA_SHORTCODE!.trim();
  const passkey = process.env.MPESA_PASSKEY!.trim();

  const authHeader = Buffer.from(`${key}:${secret}`).toString('base64');
  const tokenRes = await fetch(`${baseUrl}/oauth/v1/generate?grant_type=client_credentials`, {
    headers: { Authorization: `Basic ${authHeader}` },
  });
  if (!tokenRes.ok) {
    throw new Error('Failed to authenticate with Safaricom Daraja');
  }
  const tokenJson = (await tokenRes.json()) as { access_token?: string };
  if (!tokenJson.access_token) {
    throw new Error('Missing Daraja access token');
  }

  const timestamp = formatMpesaTimestamp();
  const password = Buffer.from(`${shortcode}${passkey}${timestamp}`).toString('base64');

  const stkRes = await fetch(`${baseUrl}/mpesa/stkpush/v1/processrequest`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${tokenJson.access_token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      BusinessShortCode: shortcode,
      Password: password,
      Timestamp: timestamp,
      TransactionType: 'CustomerPayBillOnline',
      Amount: Math.max(1, Math.round(params.amountKes)),
      PartyA: params.phone254,
      PartyB: shortcode,
      PhoneNumber: params.phone254,
      CallBackURL: params.callbackUrl,
      AccountReference: params.accountRef.slice(0, 12),
      TransactionDesc: params.description.slice(0, 20),
    }),
  });
  const stkData = (await stkRes.json()) as {
    ResponseCode?: string;
    CheckoutRequestID?: string;
    CustomerMessage?: string;
    errorMessage?: string;
  };
  if (!stkRes.ok || stkData.ResponseCode !== '0' || !stkData.CheckoutRequestID) {
    throw new Error(stkData.errorMessage || 'M-Pesa STK Push request declined');
  }
  return {
    checkoutRequestId: stkData.CheckoutRequestID,
    customerMessage: stkData.CustomerMessage || 'Check your phone to enter your M-Pesa PIN.',
  };
}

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
    if (obj.sdp.length > 24576) return null;
    return { type: obj.type, sdp: obj.sdp };
  }
  if (obj.type === 'candidate' && obj.candidate && typeof obj.candidate === 'object') {
    const cand = obj.candidate as Record<string, unknown>;
    if (typeof cand.candidate !== 'string' || cand.candidate.length > 2048) return null;
    return {
      type: 'candidate',
      candidate: {
        candidate: cand.candidate,
        sdpMid: typeof cand.sdpMid === 'string' ? cand.sdpMid.slice(0, 64) : undefined,
        sdpMLineIndex: typeof cand.sdpMLineIndex === 'number' ? cand.sdpMLineIndex : undefined,
        usernameFragment:
          typeof cand.usernameFragment === 'string' ? cand.usernameFragment.slice(0, 64) : undefined,
      },
    };
  }
  return null;
}

function sanitizePhoneNumber(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const digits = raw.replace(/[\s\-+()]/g, '');
  if (/^254[17]\d{8}$/.test(digits)) return digits;
  if (/^0[17]\d{8}$/.test(digits)) return `254${digits.slice(1)}`;
  if (/^[17]\d{8}$/.test(digits)) return `254${digits}`;
  return null;
}

function sanitizeMpesaDisplayPhone(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return stripControlChars(raw).replace(/[^0-9+\-\s]/g, '').trim().slice(0, 18);
}

function sanitizeMpesaTxCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = stripControlChars(raw).toUpperCase().replace(/[^A-Z0-9]/g, '').trim();
  return /^[A-Z0-9]{8,14}$/.test(cleaned) ? cleaned : null;
}

function sanitizeKesAmount(raw: unknown, min = 10, max = 100_000): number | null {
  const n = Number(raw);
  if (!Number.isFinite(n)) return null;
  const rounded = Math.round(n);
  if (rounded < min || rounded > max) return null;
  return rounded;
}

function verifyAdminToken(room: GameRoom, client: ClientConn, provided: unknown): boolean {
  if (room.hostId !== client.id) return false;
  if (typeof provided !== 'string' || !provided) return false;
  const expected = Buffer.from(room.adminToken, 'utf8');
  const actual = Buffer.from(provided, 'utf8');
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

function sendJson(ws: WebSocket, payload: unknown) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function pushSystemChat(room: GameRoom, text: string) {
  const sysMsg: ChatMessage = {
    id: `sys_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    senderId: 'system',
    senderName: 'Arena Control',
    senderSkinId: 'cobalt',
    text: text.slice(0, MAX_CHAT_LEN),
    createdAt: Date.now(),
    system: true,
  };
  room.chatHistory.push(sysMsg);
  if (room.chatHistory.length > MAX_CHAT_HISTORY) {
    room.chatHistory.shift();
  }
  broadcastRoom(room, { type: 'chat_message', message: sysMsg });
}

function isRoomWagerRequired(room: GameRoom): boolean {
  return (
    (room.settings.roomKind === 'wager' || room.settings.wager.enabled) &&
    room.settings.wager.entryFeeKes > 0
  );
}

function computeTotalPotKes(room: GameRoom): number {
  let seatSum = 0;
  for (const c of room.clients.values()) {
    if (c.seatStatus === 'paid') {
      seatSum += c.paidAmountKes;
    }
  }
  return seatSum + Math.max(0, room.settings.wager.bonusPotKes || 0);
}

function computeSideBetPotKes(room: GameRoom): number {
  return room.sideBets
    .filter((b) => b.status === 'approved')
    .reduce((acc, b) => acc + b.amountKes, 0);
}

function getRoomInfo(room: GameRoom): RoomInfo {
  const wagerRequired = isRoomWagerRequired(room);
  const players: LobbyPlayer[] = [];
  let num = 1;
  for (const c of room.clients.values()) {
    const isAdmin = c.id === room.hostId;
    const isSpectator =
      (isAdmin && room.settings.wager.enabled && !room.settings.wager.adminPlays) ||
      (wagerRequired && !isAdmin && c.seatStatus !== 'paid');
    players.push({
      id: c.id,
      numId: num++,
      name: c.name,
      countryCode: c.countryCode,
      skinId: c.skinId,
      isHost: isAdmin,
      isAdmin,
      isBot: false,
      ready: !wagerRequired || isAdmin || c.seatStatus === 'paid',
      seatStatus: wagerRequired
        ? isAdmin && c.seatStatus !== 'paid'
          ? 'free'
          : c.seatStatus
        : 'free',
      paidAmountKes: c.paidAmountKes,
      role: isSpectator ? 'spectator' : 'fighter',
    });
  }
  return {
    code: room.code,
    status: room.status,
    maxPlayers: MAX_ROOM_PLAYERS,
    settings: room.settings,
    players,
    pausedByAdmin: room.pausedByAdmin,
    wagerState: {
      totalPotKes: computeTotalPotKes(room),
      sideBetPotKes: computeSideBetPotKes(room),
      darajaConfigured: isDarajaConfigured(),
      claims: room.claims.slice(-30),
      sideBets: room.sideBets.slice(-40),
      payoutSummary: room.payoutSummary,
    },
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

function broadcastRoom(
  room: GameRoom,
  payload: unknown,
  dropIfCongested = false,
  hasTerritoryDeltas = false
) {
  let raw: string | null = null;
  for (const c of room.clients.values()) {
    if (c.ws.readyState !== WebSocket.OPEN) continue;
    if (dropIfCongested && c.ws.bufferedAmount > 48 * 1024) {
      if (hasTerritoryDeltas) {
        c.needsTerritoryResync = true;
      }
      continue;
    }
    if (dropIfCongested && c.needsTerritoryResync && room.engine && c.ws.bufferedAmount < 16 * 1024) {
      c.needsTerritoryResync = false;
      sendJson(c.ws, {
        type: 'world_tick',
        world: room.engine.getFullStatePayload(),
      });
      continue;
    }
    if (!raw) raw = JSON.stringify(payload);
    c.ws.send(raw);
  }
}

function stopRoomLoop(room: GameRoom) {
  if (room.interval) {
    clearInterval(room.interval);
    room.interval = null;
  }
}

function computePayoutSummary(
  room: GameRoom,
  sortedPlayers: PlayerSnapshot[],
  settledByAdmin = false
): PayoutSummary | undefined {
  if (!room.settings.wager.enabled && room.settings.roomKind !== 'wager') {
    return undefined;
  }
  const totalPotKes = computeTotalPotKes(room);
  const sideBetPotKes = computeSideBetPotKes(room);
  const winner = sortedPlayers[0];
  if (!winner) return undefined;
  const runnerUp = sortedPlayers[1];

  let winnerPayoutKes = totalPotKes;
  let runnerUpPayoutKes = 0;
  let hostFeeKes = 0;

  if (room.settings.wager.payoutSplit === 'top_two' && runnerUp) {
    winnerPayoutKes = Math.round(totalPotKes * 0.8);
    runnerUpPayoutKes = Math.max(0, totalPotKes - winnerPayoutKes);
  } else if (room.settings.wager.payoutSplit === 'host_cut_10') {
    hostFeeKes = Math.round(totalPotKes * 0.1);
    winnerPayoutKes = Math.max(0, totalPotKes - hostFeeKes);
  }

  const approvedBets = room.sideBets.filter((b) => b.status === 'approved');
  const winningBets = approvedBets.filter((b) => b.targetPlayerId === winner.id);
  const winningStakeSum = winningBets.reduce((acc, b) => acc + b.amountKes, 0);
  const sideBetWinners =
    winningStakeSum > 0
      ? winningBets.map((b) => ({
          bettorName: b.bettorName,
          targetPlayerName: b.targetPlayerName,
          stakedKes: b.amountKes,
          wonKes: Math.round((b.amountKes / winningStakeSum) * sideBetPotKes),
        }))
      : [];

  return {
    totalPotKes,
    sideBetPotKes,
    winnerId: winner.id,
    winnerName: winner.name,
    winnerSkinId: winner.skinId,
    winnerCountryCode: winner.countryCode,
    winnerPayoutKes,
    runnerUpName: runnerUp?.name,
    runnerUpPayoutKes: runnerUpPayoutKes > 0 ? runnerUpPayoutKes : undefined,
    hostFeeKes,
    sideBetWinners,
    settledByAdmin,
  };
}

function finishRoomMatch(room: GameRoom, players: PlayerSnapshot[], settledByAdmin = false) {
  if (room.status === 'ended') return;
  room.status = 'ended';
  room.pausedByAdmin = false;
  stopRoomLoop(room);

  const sorted = [...players].sort((a, b) => {
    if (room.settings.wager.enabled && room.settings.wager.winRule === 'last_standing') {
      if (a.alive !== b.alive) return a.alive ? -1 : 1;
    }
    return b.territoryPct - a.territoryPct || b.score - a.score;
  });

  const payoutSummary = computePayoutSummary(room, sorted, settledByAdmin);
  room.payoutSummary = payoutSummary;

  broadcastRoom(room, {
    type: 'room_updated',
    room: getRoomInfo(room),
  });
  broadcastRoom(room, {
    type: 'match_ended',
    winner: sorted[0] || null,
    players: sorted,
    payoutSummary,
    entryFeeKes: room.settings.wager.entryFeeKes,
  });
}

function startRoomMatch(room: GameRoom) {
  stopRoomLoop(room);
  room.status = 'playing';
  room.pausedByAdmin = false;
  room.payoutSummary = undefined;

  const wagerRequired = isRoomWagerRequired(room);
  const effectiveMatchMode =
    room.settings.wager.enabled && room.settings.wager.winRule === 'timed_highest'
      ? 'timed'
      : room.settings.wager.enabled &&
        (room.settings.wager.winRule === 'target_pct' || room.settings.wager.winRule === 'last_standing')
      ? 'endless'
      : room.settings.matchMode;

  room.engine = new TerritoryEngine({
    mapId: room.settings.mapId,
    arenaShape: room.settings.arenaShape,
    arenaSize: room.settings.arenaSize,
    speedMode: room.settings.speedMode,
    matchMode: effectiveMatchMode,
    botDifficulty: 'competitive',
    autoRespawnBots: true,
  });

  let spawnedFighters = 0;
  for (const c of room.clients.values()) {
    const isAdmin = c.id === room.hostId;
    if (isAdmin && room.settings.wager.enabled && !room.settings.wager.adminPlays) {
      continue;
    }
    if (wagerRequired && !isAdmin && c.seatStatus !== 'paid') {
      continue;
    }
    room.engine.addPlayer(c.id, c.name, c.skinId, false, c.countryCode);
    spawnedFighters++;
  }
  room.startedContenderCount = spawnedFighters;

  // Private & Wager rooms never spawn AI bots — strictly real players only
  if (room.settings.roomKind === 'public' && room.settings.isPublic && room.settings.botCount > 0) {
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
  room.lastPauseBroadcastMs = 0;
  room.interval = setInterval(() => {
    if (!room.engine || room.status !== 'playing') return;
    const now = Date.now();
    const dt = (now - room.lastTickMs) / 1000;
    room.lastTickMs = now;

    if (room.pausedByAdmin) {
      if (now - room.lastPauseBroadcastMs >= 250) {
        room.lastPauseBroadcastMs = now;
        broadcastRoom(
          room,
          {
            type: 'world_tick',
            world: room.engine.getPausedPayload('Match paused by Room Admin'),
          },
          true
        );
      }
      return;
    }

    const tickPayload = room.engine.step(dt, true);
    broadcastRoom(
      room,
      {
        type: 'world_tick',
        world: tickPayload,
      },
      true,
      Boolean(tickPayload.territoryDeltas && tickPayload.territoryDeltas.length > 0)
    );

    // Total Arena Domination win (triggers cleanly once a player reaches 95%+ and snaps to 100%)
    if (tickPayload.players.some((p) => p.territoryPct >= 99.9)) {
      finishRoomMatch(room, tickPayload.players, false);
      return;
    }

    if (effectiveMatchMode === 'timed' && tickPayload.timeLeft <= 0) {
      finishRoomMatch(room, tickPayload.players, false);
      return;
    }

    if (room.settings.wager.enabled && room.settings.wager.winRule === 'target_pct') {
      const target = Math.max(15, Math.min(95, room.settings.wager.targetPct || 40));
      if (tickPayload.players.some((p) => p.territoryPct >= target)) {
        finishRoomMatch(room, tickPayload.players, false);
        return;
      }
    }

    if (
      room.settings.wager.enabled &&
      room.settings.wager.winRule === 'last_standing' &&
      room.startedContenderCount >= 2
    ) {
      const aliveCount = tickPayload.players.filter((p) => p.alive).length;
      if (aliveCount <= 1) {
        finishRoomMatch(room, tickPayload.players, false);
        return;
      }
    }
  }, 33);
}

function leaveCurrentRoom(client: ClientConn) {
  if (!client.roomCode) return;
  const room = rooms.get(client.roomCode);
  client.roomCode = null;
  client.seatStatus = 'free';
  client.paidAmountKes = 0;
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
      room.pausedByAdmin = false;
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
      room.adminToken = crypto.randomBytes(24).toString('hex');
      sendJson(nextHost.ws, {
        type: 'admin_promoted',
        adminToken: room.adminToken,
      });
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

function sanitizeWagerSettings(raw?: Partial<WagerSettings>, roomKind: RoomKind = 'private'): WagerSettings {
  const enabled = roomKind === 'wager' ? true : Boolean(raw?.enabled);
  const entryFeeKes =
    typeof raw?.entryFeeKes === 'number' && Number.isFinite(raw.entryFeeKes)
      ? Math.max(0, Math.min(100_000, Math.round(raw.entryFeeKes)))
      : roomKind === 'wager'
      ? 0
      : 0;
  const winRule: WagerWinRule =
    raw?.winRule === 'target_pct' || raw?.winRule === 'last_standing' || raw?.winRule === 'timed_highest'
      ? raw.winRule
      : 'timed_highest';
  const payoutSplit: PayoutSplit =
    raw?.payoutSplit === 'top_two' || raw?.payoutSplit === 'host_cut_10' || raw?.payoutSplit === 'winner_all'
      ? raw.payoutSplit
      : 'winner_all';

  return {
    enabled,
    entryFeeKes: enabled ? entryFeeKes : 0,
    mpesaSendNumber: sanitizeMpesaDisplayPhone(raw?.mpesaSendNumber) || '0712 345 678',
    mpesaRecipientName: sanitizeName(raw?.mpesaRecipientName || 'Room Admin'),
    winRule,
    targetPct:
      typeof raw?.targetPct === 'number' && Number.isFinite(raw.targetPct)
        ? Math.max(15, Math.min(95, Math.round(raw.targetPct)))
        : 40,
    payoutSplit,
    bettingOpen: raw?.bettingOpen !== false,
    adminPlays: raw?.adminPlays !== false,
    bonusPotKes:
      typeof raw?.bonusPotKes === 'number' && Number.isFinite(raw.bonusPotKes)
        ? Math.max(0, Math.min(100_000, Math.round(raw.bonusPotKes)))
        : 0,
  };
}

function createRoomObject(
  code: string,
  hostId: string,
  settings?: Partial<RoomSettings>
): GameRoom {
  const mapId = sanitizeMapId(settings?.mapId || 'ocean');
  const mapDef = getMapById(mapId);
  const roomKind: RoomKind =
    settings?.roomKind === 'wager' || settings?.roomKind === 'public' || settings?.roomKind === 'private'
      ? settings.roomKind
      : settings?.isPublic
      ? 'public'
      : 'private';
  const isPublic = roomKind === 'public' ? true : roomKind === 'wager' ? Boolean(settings?.isPublic) : false;
  const resolvedBots =
    roomKind === 'public'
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
      matchMode: settings?.matchMode || (roomKind === 'wager' ? 'timed' : 'endless'),
      botCount: resolvedBots,
      isPublic,
      roomKind,
      wager: sanitizeWagerSettings(settings?.wager, roomKind),
    },
    clients: new Map(),
    hostId,
    adminToken: crypto.randomBytes(24).toString('hex'),
    pausedByAdmin: false,
    lastPauseBroadcastMs: 0,
    startedContenderCount: 0,
    engine: null,
    interval: null,
    lastTickMs: Date.now(),
    createdAtMs: Date.now(),
    chatHistory: [],
    voicePeers: new Map(),
    claims: [],
    sideBets: [],
    usedTxCodes: new Set(),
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
    const roomKind: RoomKind =
      body.roomKind === 'wager' ? 'wager' : Boolean(body.isPublic) ? 'public' : 'private';
    const isPublic = roomKind === 'public' ? true : roomKind === 'wager' ? Boolean(body.isPublic) : false;
    const code = generateRoomCode();
    const room = createRoomObject(code, '', {
      mapId: sanitizeMapId(body.mapId),
      arenaShape: body.arenaShape ? sanitizeShape(body.arenaShape) : undefined,
      isPublic,
      roomKind,
      wager: body.wager,
      botCount:
        roomKind === 'public'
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

  app.post('/api/mpesa/callback', (req, res) => {
    const configuredSecret = process.env.MPESA_CALLBACK_SECRET?.trim();
    if (configuredSecret) {
      const provided = String(req.query.secret || req.headers['x-mpesa-secret'] || '');
      const expectedBuf = Buffer.from(configuredSecret, 'utf8');
      const providedBuf = Buffer.from(provided, 'utf8');
      if (
        expectedBuf.length !== providedBuf.length ||
        !crypto.timingSafeEqual(expectedBuf, providedBuf)
      ) {
        res.status(403).json({ error: 'Invalid callback signature' });
        return;
      }
    }

    const stkCallback = req.body?.Body?.stkCallback;
    const checkoutId = typeof stkCallback?.CheckoutRequestID === 'string' ? stkCallback.CheckoutRequestID : '';
    const pending = pendingStkCheckouts.get(checkoutId);
    if (!pending) {
      res.status(200).json({ ResultCode: 0, ResultDesc: 'Accepted' });
      return;
    }
    pendingStkCheckouts.delete(checkoutId);

    if (Number(stkCallback?.ResultCode) === 0) {
      const items: Array<{ Name?: string; Value?: unknown }> =
        stkCallback?.CallbackMetadata?.Item || [];
      const receipt = String(
        items.find((i) => i.Name === 'MpesaReceiptNumber')?.Value ||
          checkoutId.slice(-10).toUpperCase()
      )
        .toUpperCase()
        .slice(0, 14);
      const room = rooms.get(pending.roomCode);
      const payer = room?.clients.get(pending.playerId);
      if (room && payer) {
        room.usedTxCodes.add(receipt);
        if (pending.purpose === 'seat') {
          payer.seatStatus = 'paid';
          payer.paidAmountKes += pending.amountKes;
          payer.mpesaPhone = pending.phoneNumber;
          room.claims.push({
            id: `stk_${Date.now()}`,
            playerId: payer.id,
            playerName: payer.name,
            phoneNumber: pending.phoneNumber,
            txCode: receipt,
            amountKes: pending.amountKes,
            method: 'stk_push',
            status: 'approved',
            createdAt: Date.now(),
          });
          if (room.status === 'playing' && room.engine) {
            room.engine.addPlayer(payer.id, payer.name, payer.skinId, false, payer.countryCode);
          }
          pushSystemChat(room, `${payer.name} paid KES ${pending.amountKes} via M-Pesa STK Push!`);
        } else if (pending.purpose === 'side_bet' && pending.targetPlayerId) {
          room.sideBets.push({
            id: `bet_${Date.now()}`,
            bettorId: payer.id,
            bettorName: payer.name,
            targetPlayerId: pending.targetPlayerId,
            targetPlayerName: pending.targetPlayerName || 'Contender',
            amountKes: pending.amountKes,
            phoneNumber: pending.phoneNumber,
            txCode: receipt,
            status: 'approved',
            createdAt: Date.now(),
          });
          pushSystemChat(
            room,
            `${payer.name} backed ${pending.targetPlayerName || 'Contender'} for KES ${pending.amountKes}!`
          );
        }
        broadcastRoom(room, { type: 'room_updated', room: getRoomInfo(room) });
      }
    }

    res.status(200).json({ ResultCode: 0, ResultDesc: 'Accepted' });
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
    writeJsonArray(LEADERBOARD_FILE, memoryLeaderboard);

    res.status(201).json({ entry });
  });

  // Player Accounts & High-Score Persistence API
  app.post('/api/auth/register', (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`auth_reg_${ip}`, 10, 60_000)) {
      res.status(429).json({ error: 'Too many sign-up attempts. Please wait a minute.' });
      return;
    }

    const body = req.body || {};
    const username = sanitizeUsername(body.username);
    const password = typeof body.password === 'string' ? body.password : '';
    if (!username) {
      res.status(400).json({
        error: 'Username must be 3–20 characters (letters, numbers, or underscores).',
      });
      return;
    }
    if (password.length < 4 || password.length > 100) {
      res.status(400).json({ error: 'Password must be at least 4 characters.' });
      return;
    }
    if (memoryAccounts.some((a) => a.username === username)) {
      res.status(409).json({ error: 'That username is already taken. Try logging in instead.' });
      return;
    }

    const account: StoredAccount = {
      id: `acc_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
      username,
      passwordHash: hashPassword(password),
      nickname: sanitizeName(body.nickname || username),
      countryCode: sanitizeCountryCode(body.countryCode),
      skinId: sanitizeSkinId(body.skinId),
      xp: 0,
      coins: 150,
      unlockedSkins: [...DEFAULT_STARTER_SKINS],
      adRewardsCount: 0,
      adCoinsEarned: 0,
      gamesPlayed: 0,
      wins: 0,
      winStreak: 0,
      bestWinStreak: 0,
      bestPct: 0,
      bestScore: 0,
      totalKills: 0,
      achievements: [],
      recentMatches: [],
      createdAt: new Date().toISOString(),
    };

    memoryAccounts.push(account);
    writeJsonArray(ACCOUNTS_FILE, memoryAccounts);

    const token = createAccountSession(account.id);
    setSessionCookie(req, res, token);
    res.status(201).json({ token, account: toAccountSummary(account) });
  });

  app.post('/api/auth/login', (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`auth_login_${ip}`, 20, 60_000)) {
      res.status(429).json({ error: 'Too many login attempts. Please wait a minute.' });
      return;
    }

    const body = req.body || {};
    const username = sanitizeUsername(body.username);
    const password = typeof body.password === 'string' ? body.password : '';
    if (!username || !password) {
      res.status(400).json({ error: 'Enter both username and password.' });
      return;
    }

    const account = memoryAccounts.find((a) => a.username === username);
    if (!account || !verifyPassword(password, account.passwordHash)) {
      res.status(401).json({ error: 'Invalid username or password.' });
      return;
    }

    const token = createAccountSession(account.id);
    setSessionCookie(req, res, token);
    res.json({ token, account: toAccountSummary(account) });
  });

  app.post('/api/auth/logout', (req, res) => {
    const authHeader = req.headers.authorization;
    let token = '';
    if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
    } else {
      const cookieToken = parseCookies(req)[SESSION_COOKIE_NAME] || '';
      if (cookieToken && !verifyMutationCsrf(req)) {
        res.status(403).json({ error: 'Invalid request origin' });
        return;
      }
      token = cookieToken;
    }
    if (token) {
      const hashed = hashSessionToken(token);
      memorySessions = memorySessions.filter((s) => s.tokenHash !== hashed);
      writeJsonArray(SESSIONS_FILE, memorySessions);
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', (req, res) => {
    const account = resolveAuthenticatedAccount(req, false);
    if (!account) {
      res.status(401).json({ error: 'Not signed in' });
      return;
    }
    res.json({ account: toAccountSummary(account) });
  });

  app.put('/api/auth/profile', (req, res) => {
    const account = resolveAuthenticatedAccount(req, true);
    if (!account) {
      res.status(401).json({ error: 'Sign in required' });
      return;
    }
    const body = req.body || {};
    if (typeof body.nickname === 'string' && body.nickname.trim()) {
      account.nickname = sanitizeName(body.nickname);
    }
    if (typeof body.countryCode === 'string') {
      account.countryCode = sanitizeCountryCode(body.countryCode);
    }
    if (typeof body.skinId === 'string') {
      account.skinId = sanitizeSkinId(body.skinId);
    }
    writeJsonArray(ACCOUNTS_FILE, memoryAccounts);
    res.json({ account: toAccountSummary(account) });
  });

  app.post('/api/auth/record-match', (req, res) => {
    const account = resolveAuthenticatedAccount(req, true);
    if (!account) {
      res.status(401).json({ error: 'Sign in required' });
      return;
    }

    const body = req.body || {};
    const score = Math.max(0, Math.min(500_000, Math.round(Number(body.score) || 0)));
    const territoryPct = Math.round(
      Math.max(0, Math.min(100, Number(body.territoryPct) || 0)) * 100
    ) / 100;
    const kills = Math.max(0, Math.min(500, Math.round(Number(body.kills) || 0)));
    const mode: 'solo' | 'multiplayer' = body.mode === 'multiplayer' ? 'multiplayer' : 'solo';
    const won = Boolean(body.won);
    const mapId = body.mapId ? sanitizeMapId(body.mapId) : undefined;

    const xpEarned = Math.max(
      25,
      Math.round(territoryPct * 4 + kills * 35 + (won ? 220 : 40))
    );
    const coinsEarned = Math.max(
      15,
      Math.round(territoryPct * 2 + kills * 20 + (won ? 150 : 20))
    );

    account.gamesPlayed += 1;
    account.xp += xpEarned;
    account.coins += coinsEarned;
    account.totalKills += kills;
    account.bestPct = Math.max(account.bestPct, territoryPct);
    account.bestScore = Math.max(account.bestScore, score);
    if (won) {
      account.wins += 1;
      account.winStreak += 1;
      account.bestWinStreak = Math.max(account.bestWinStreak, account.winStreak);
    } else {
      account.winStreak = 0;
    }

    account.unlockedSkins = getNormalizedUnlockedSkins(account);

    const badgeEval = evaluateUnlockedBadges({
      existing: account.achievements,
      wins: account.wins,
      bestPct: account.bestPct,
      latestPct: territoryPct,
      bestScore: account.bestScore,
      bestWinStreak: account.bestWinStreak,
      gamesPlayed: account.gamesPlayed,
      totalKills: account.totalKills,
      unlockedSkinsCount: account.unlockedSkins.length,
      totalSkinsCount: SKINS.length,
      adRewardsCount: account.adRewardsCount || 0,
    });
    account.achievements = badgeEval.badges;
    const badgeBonusCoins = badgeEval.newlyEarned.reduce((sum, b) => sum + b.rewardCoins, 0);
    if (badgeBonusCoins > 0) {
      account.coins += badgeBonusCoins;
    }

    const record: MatchHistoryRecord = {
      id: `m_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      mode,
      mapId,
      score,
      territoryPct,
      kills,
      won,
      xpEarned,
      coinsEarned: coinsEarned + badgeBonusCoins,
      playedAt: new Date().toISOString(),
    };
    account.recentMatches = [record, ...account.recentMatches].slice(0, 15);
    writeJsonArray(ACCOUNTS_FILE, memoryAccounts);

    if (score > 0) {
      upsertLeaderboardForEntry({
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        name: account.nickname,
        countryCode: account.countryCode,
        skinId: account.skinId,
        score,
        territoryPct,
        kills,
        mode,
        won,
        createdAt: new Date().toISOString(),
      });
    }

    res.json({
      account: toAccountSummary(account),
      matchRecord: record,
      newBadges: badgeEval.newlyEarned,
    });
  });

  app.post('/api/auth/unlock-skill', (req, res) => {
    const account = resolveAuthenticatedAccount(req, true);
    if (!account) {
      res.status(401).json({ error: 'Sign in required to purchase ranked skills' });
      return;
    }
    const rawSkinId = typeof req.body?.skinId === 'string' ? req.body.skinId.trim() : '';
    const skin = SKINS.find((s) => s.id === rawSkinId);
    if (!skin) {
      res.status(400).json({ error: 'Invalid fighter skin or skill' });
      return;
    }

    const unlocked = getNormalizedUnlockedSkins(account);
    const level = computeLevelFromXp(account.xp);
    if (isSkinUnlockedInRanked(skin, unlocked, level)) {
      account.unlockedSkins = unlocked;
      account.skinId = skin.id;
      writeJsonArray(ACCOUNTS_FILE, memoryAccounts);
      res.json({ account: toAccountSummary(account), alreadyUnlocked: true });
      return;
    }

    if (account.coins < skin.unlockPoints) {
      res.status(400).json({
        error: `Need ${skin.unlockPoints} points to unlock ${skin.name} (you have ${account.coins}).`,
      });
      return;
    }

    account.coins -= skin.unlockPoints;
    account.unlockedSkins = Array.from(new Set([...unlocked, skin.id]));
    account.skinId = skin.id;

    const badgeEval = evaluateUnlockedBadges({
      existing: account.achievements,
      wins: account.wins,
      bestPct: account.bestPct,
      latestPct: account.bestPct,
      bestScore: account.bestScore,
      bestWinStreak: account.bestWinStreak,
      gamesPlayed: account.gamesPlayed,
      totalKills: account.totalKills,
      unlockedSkinsCount: account.unlockedSkins.length,
      totalSkinsCount: SKINS.length,
      adRewardsCount: account.adRewardsCount || 0,
    });
    account.achievements = badgeEval.badges;
    const bonus = badgeEval.newlyEarned.reduce((sum, b) => sum + b.rewardCoins, 0);
    if (bonus > 0) account.coins += bonus;

    writeJsonArray(ACCOUNTS_FILE, memoryAccounts);
    res.json({
      account: toAccountSummary(account),
      newBadges: badgeEval.newlyEarned,
    });
  });

  app.post('/api/auth/claim-ad-reward', (req, res) => {
    const account = resolveAuthenticatedAccount(req, true);
    if (!account) {
      res.status(401).json({ error: 'Sign in required' });
      return;
    }
    const ip = getClientIp(req);
    if (!checkRateLimit(`ad_reward_${ip}`, 18, 60 * 60_000)) {
      res.status(429).json({ error: 'Hourly ad reward limit reached. Try again soon!' });
      return;
    }

    const nowMs = Date.now();
    if (account.lastAdRewardAt && nowMs - account.lastAdRewardAt < 20_000) {
      res.status(429).json({ error: 'Please wait a few seconds before claiming another ad bonus.' });
      return;
    }

    const coinsEarned = 150;
    account.coins += coinsEarned;
    account.adRewardsCount = (account.adRewardsCount || 0) + 1;
    account.adCoinsEarned = (account.adCoinsEarned || 0) + coinsEarned;
    account.lastAdRewardAt = nowMs;
    account.unlockedSkins = getNormalizedUnlockedSkins(account);

    const badgeEval = evaluateUnlockedBadges({
      existing: account.achievements,
      wins: account.wins,
      bestPct: account.bestPct,
      latestPct: account.bestPct,
      bestScore: account.bestScore,
      bestWinStreak: account.bestWinStreak,
      gamesPlayed: account.gamesPlayed,
      totalKills: account.totalKills,
      unlockedSkinsCount: account.unlockedSkins.length,
      totalSkinsCount: SKINS.length,
      adRewardsCount: account.adRewardsCount,
    });
    account.achievements = badgeEval.badges;
    const badgeBonus = badgeEval.newlyEarned.reduce((sum, b) => sum + b.rewardCoins, 0);
    if (badgeBonus > 0) account.coins += badgeBonus;

    writeJsonArray(ACCOUNTS_FILE, memoryAccounts);
    res.json({
      account: toAccountSummary(account),
      coinsEarned: coinsEarned + badgeBonus,
      newBadges: badgeEval.newlyEarned,
    });
  });

  const server = http.createServer(app);
  server.on('connection', (socket) => {
    socket.setNoDelay(true);
  });
  const wss = new WebSocketServer({
    server,
    path: '/ws',
    maxPayload: 64 * 1024,
    perMessageDeflate: false,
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
      seatStatus: 'free',
      paidAmountKes: 0,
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

            const roomKind: RoomKind =
              msg.roomKind === 'wager'
                ? 'wager'
                : Boolean(msg.isPublic)
                ? 'public'
                : 'private';
            const isPublic = roomKind === 'public' ? true : roomKind === 'wager' ? Boolean(msg.isPublic) : false;
            const code = generateRoomCode();
            const room = createRoomObject(code, client.id, {
              mapId: sanitizeMapId(msg.mapId),
              arenaShape: msg.arenaShape ? sanitizeShape(msg.arenaShape) : undefined,
              isPublic,
              roomKind,
              wager: msg.wager,
              botCount:
                roomKind === 'public'
                  ? typeof msg.botCount === 'number' && Number.isFinite(msg.botCount)
                    ? msg.botCount
                    : 3
                  : 0,
            });
            if (roomKind === 'wager' && room.settings.wager.entryFeeKes > 0) {
              client.seatStatus = 'free';
              client.paidAmountKes = 0;
            }
            room.clients.set(client.id, client);
            rooms.set(code, room);
            client.roomCode = code;

            sendJson(ws, {
              type: 'room_joined',
              playerId: client.id,
              adminToken: room.adminToken,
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
                  r.settings.roomKind === 'public' &&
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
                roomKind: 'public',
                botCount: 3,
              });
              rooms.set(code, targetRoom);
              targetRoom.clients.set(client.id, client);
              client.roomCode = code;
              sendJson(ws, { type: 'admin_promoted', adminToken: targetRoom.adminToken });
              startRoomMatch(targetRoom);
            } else {
              if (!targetRoom.hostId || !targetRoom.clients.has(targetRoom.hostId)) {
                targetRoom.hostId = client.id;
                sendJson(ws, { type: 'admin_promoted', adminToken: targetRoom.adminToken });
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
            const becameHost = !room.hostId || !room.clients.has(room.hostId);
            if (becameHost) {
              room.hostId = client.id;
            }
            const wagerRequired = isRoomWagerRequired(room);
            client.seatStatus = wagerRequired && !becameHost ? 'unpaid' : 'free';
            client.paidAmountKes = 0;
            room.clients.set(client.id, client);

            if (room.status === 'playing' && room.engine) {
              if (!wagerRequired || becameHost) {
                room.engine.addPlayer(
                  client.id,
                  client.name,
                  client.skinId,
                  false,
                  client.countryCode
                );
              }
              sendJson(ws, {
                type: 'match_started',
                adminToken: becameHost ? room.adminToken : undefined,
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
                adminToken: becameHost ? room.adminToken : undefined,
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
            if (!room || !verifyAdminToken(room, client, msg.adminToken) || room.status === 'playing') {
              return;
            }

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
            if (
              !room.persistentPublic &&
              (s.roomKind === 'public' || s.roomKind === 'private' || s.roomKind === 'wager')
            ) {
              room.settings.roomKind = s.roomKind;
            }
            if (!room.persistentPublic && typeof s.isPublic === 'boolean') {
              room.settings.isPublic = room.settings.roomKind === 'public' ? true : room.settings.roomKind === 'private' ? false : s.isPublic;
            }
            if (room.settings.roomKind !== 'public') {
              room.settings.botCount = 0;
            } else if (typeof s.botCount === 'number' && Number.isFinite(s.botCount)) {
              room.settings.botCount = Math.max(0, Math.min(8, Math.round(s.botCount)));
            }

            if (s.wager && typeof s.wager === 'object') {
              const prevRequired = isRoomWagerRequired(room);
              room.settings.wager = sanitizeWagerSettings(
                { ...room.settings.wager, ...s.wager },
                room.settings.roomKind
              );
              const nowRequired = isRoomWagerRequired(room);
              if (prevRequired !== nowRequired) {
                for (const c of room.clients.values()) {
                  if (c.id === room.hostId) continue;
                  if (nowRequired && c.seatStatus === 'free') {
                    c.seatStatus = 'unpaid';
                  } else if (!nowRequired && c.seatStatus === 'unpaid') {
                    c.seatStatus = 'free';
                  }
                }
              }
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

          case 'submit_mpesa_claim': {
            if (!client.roomCode) return;
            const room = rooms.get(client.roomCode);
            if (!room || !isRoomWagerRequired(room)) return;
            if (!room.settings.wager.bettingOpen && client.id !== room.hostId) {
              sendJson(ws, { type: 'mpesa_error', message: 'Room Admin has locked new paid entries.' });
              return;
            }
            const phone = sanitizePhoneNumber(msg.phoneNumber);
            const txCode = sanitizeMpesaTxCode(msg.txCode);
            if (!phone) {
              sendJson(ws, { type: 'mpesa_error', message: 'Enter a valid Kenyan M-Pesa phone number (e.g. 0712345678).' });
              return;
            }
            if (!txCode) {
              sendJson(ws, { type: 'mpesa_error', message: 'Enter the M-Pesa confirmation code (8-14 alphanumeric chars).' });
              return;
            }
            if (room.usedTxCodes.has(txCode)) {
              sendJson(ws, { type: 'mpesa_error', message: `M-Pesa code ${txCode} has already been used in this room.` });
              return;
            }

            room.usedTxCodes.add(txCode);
            const amount = room.settings.wager.entryFeeKes;
            client.mpesaPhone = phone;

            if (client.id === room.hostId) {
              // Admin funding their own spot goes straight into the Pot
              client.seatStatus = 'paid';
              client.paidAmountKes += amount;
              room.claims.push({
                id: `clm_${now}_${Math.random().toString(36).slice(2, 6)}`,
                playerId: client.id,
                playerName: client.name,
                phoneNumber: phone,
                txCode,
                amountKes: amount,
                method: 'send_money',
                status: 'approved',
                createdAt: now,
              });
              pushSystemChat(room, `Admin ${client.name} staked KES ${amount} into the Prize Pot.`);
            } else {
              client.seatStatus = 'pending_review';
              room.claims.push({
                id: `clm_${now}_${Math.random().toString(36).slice(2, 6)}`,
                playerId: client.id,
                playerName: client.name,
                phoneNumber: phone,
                txCode,
                amountKes: amount,
                method: 'send_money',
                status: 'pending',
                createdAt: now,
              });
              pushSystemChat(room, `${client.name} sent KES ${amount} (Ref: ${txCode}) — awaiting Admin approval.`);
            }

            broadcastRoom(room, { type: 'room_updated', room: getRoomInfo(room) });
            break;
          }

          case 'trigger_mpesa_stk': {
            if (!client.roomCode) return;
            const room = rooms.get(client.roomCode);
            if (!room || !room.settings.wager.enabled) return;
            if (!isDarajaConfigured()) {
              sendJson(ws, {
                type: 'mpesa_error',
                message: 'Automatic STK Push is not configured on this server yet. Send money via M-Pesa to the Admin number and submit your confirmation code for instant approval.',
              });
              return;
            }
            const phone = sanitizePhoneNumber(msg.phoneNumber);
            if (!phone) {
              sendJson(ws, { type: 'mpesa_error', message: 'Enter a valid M-Pesa phone number (07... or 2547...).' });
              return;
            }
            const purpose = msg.purpose === 'side_bet' ? 'side_bet' : 'seat';
            const amount =
              purpose === 'seat'
                ? room.settings.wager.entryFeeKes
                : sanitizeKesAmount(msg.amountKes, 10, 50_000);
            if (!amount) {
              sendJson(ws, { type: 'mpesa_error', message: 'Invalid KES amount.' });
              return;
            }
            const targetPlayer =
              typeof msg.targetPlayerId === 'string'
                ? room.clients.get(msg.targetPlayerId)
                : undefined;

            const callbackUrl =
              process.env.MPESA_CALLBACK_URL?.trim() ||
              `${process.env.APP_URL || ''}/api/mpesa/callback${
                process.env.MPESA_CALLBACK_SECRET
                  ? `?secret=${encodeURIComponent(process.env.MPESA_CALLBACK_SECRET)}`
                  : ''
              }`;

            initiateDarajaStkPush({
              phone254: phone,
              amountKes: amount,
              accountRef: room.code,
              description: purpose === 'seat' ? `Spot ${room.code}` : `Bet ${room.code}`,
              callbackUrl,
            })
              .then((res) => {
                pendingStkCheckouts.set(res.checkoutRequestId, {
                  roomCode: room.code,
                  playerId: client.id,
                  amountKes: amount,
                  phoneNumber: phone,
                  purpose,
                  targetPlayerId: targetPlayer?.id,
                  targetPlayerName: targetPlayer?.name,
                  createdAt: Date.now(),
                });
                sendJson(ws, { type: 'mpesa_stk_sent', message: res.customerMessage });
              })
              .catch((err: Error) => {
                sendJson(ws, { type: 'mpesa_error', message: err.message });
              });
            break;
          }

          case 'submit_side_bet': {
            if (!client.roomCode) return;
            const room = rooms.get(client.roomCode);
            if (!room || !room.settings.wager.enabled) return;
            if (!room.settings.wager.bettingOpen) {
              sendJson(ws, { type: 'mpesa_error', message: 'Side betting is currently locked by the Admin.' });
              return;
            }
            const targetId = typeof msg.targetPlayerId === 'string' ? msg.targetPlayerId : '';
            const target = room.clients.get(targetId);
            if (!target) {
              sendJson(ws, { type: 'mpesa_error', message: 'Select a player currently in the room.' });
              return;
            }
            if (room.sideBets.length >= 100) {
              sendJson(ws, { type: 'mpesa_error', message: 'Betting slip limit reached for this room.' });
              return;
            }

            const isFreeBet =
              room.settings.wager.entryFeeKes === 0 || Number(msg.amountKes) === 0;
            if (isFreeBet) {
              room.sideBets.push({
                id: `bet_${now}_${Math.random().toString(36).slice(2, 6)}`,
                bettorId: client.id,
                bettorName: client.name,
                targetPlayerId: target.id,
                targetPlayerName: target.name,
                amountKes: 0,
                phoneNumber: 'FREE',
                txCode: `FREE-${now.toString(36).toUpperCase().slice(-4)}`,
                status: 'approved',
                createdAt: now,
              });
              pushSystemChat(
                room,
                `${client.name} backed ${target.name} to win (Free Friendly Bet)!`
              );
              broadcastRoom(room, { type: 'room_updated', room: getRoomInfo(room) });
              break;
            }

            const amount = sanitizeKesAmount(msg.amountKes, 10, 50_000);
            const phone = sanitizePhoneNumber(msg.phoneNumber);
            const txCode = sanitizeMpesaTxCode(msg.txCode);
            if (!amount) {
              sendJson(ws, { type: 'mpesa_error', message: 'Side bet must be between KES 10 and 50,000.' });
              return;
            }
            if (!phone) {
              sendJson(ws, { type: 'mpesa_error', message: 'Enter a valid M-Pesa phone number.' });
              return;
            }
            if (!txCode) {
              sendJson(ws, { type: 'mpesa_error', message: 'Enter a valid M-Pesa transaction code.' });
              return;
            }
            if (room.usedTxCodes.has(txCode)) {
              sendJson(ws, { type: 'mpesa_error', message: `M-Pesa code ${txCode} already submitted.` });
              return;
            }

            room.usedTxCodes.add(txCode);
            const autoApprove = client.id === room.hostId;
            room.sideBets.push({
              id: `bet_${now}_${Math.random().toString(36).slice(2, 6)}`,
              bettorId: client.id,
              bettorName: client.name,
              targetPlayerId: target.id,
              targetPlayerName: target.name,
              amountKes: amount,
              phoneNumber: phone,
              txCode,
              status: autoApprove ? 'approved' : 'pending',
              createdAt: now,
            });
            pushSystemChat(
              room,
              `${client.name} placed KES ${amount} bet on ${target.name}${autoApprove ? '!' : ' (pending Admin approval).'}`
            );
            broadcastRoom(room, { type: 'room_updated', room: getRoomInfo(room) });
            break;
          }

          case 'review_mpesa_claim': {
            if (!client.roomCode) return;
            const room = rooms.get(client.roomCode);
            if (!room || !verifyAdminToken(room, client, msg.adminToken)) return;

            const claim = room.claims.find((c) => c.id === msg.claimId && c.status === 'pending');
            if (!claim) return;

            const approve = msg.decision === 'approve';
            claim.status = approve ? 'approved' : 'rejected';
            const payer = room.clients.get(claim.playerId);
            if (payer) {
              if (approve) {
                const alreadyPaid = payer.seatStatus === 'paid';
                payer.seatStatus = 'paid';
                if (!alreadyPaid) {
                  payer.paidAmountKes += claim.amountKes;
                }
                if (room.status === 'playing' && room.engine) {
                  room.engine.addPlayer(payer.id, payer.name, payer.skinId, false, payer.countryCode);
                  room.startedContenderCount++;
                }
                pushSystemChat(room, `Admin approved ${payer.name}'s spot (KES ${claim.amountKes})!`);
              } else {
                payer.seatStatus = 'rejected';
                pushSystemChat(room, `Admin declined M-Pesa receipt ${claim.txCode} for ${payer.name}.`);
              }
            }
            broadcastRoom(room, { type: 'room_updated', room: getRoomInfo(room) });
            break;
          }

          case 'admin_set_seat_payment': {
            if (!client.roomCode) return;
            const room = rooms.get(client.roomCode);
            if (!room || !verifyAdminToken(room, client, msg.adminToken)) return;
            const targetId = typeof msg.targetPlayerId === 'string' ? msg.targetPlayerId : '';
            const target = room.clients.get(targetId);
            if (!target) return;

            const paid = Boolean(msg.paid);
            const fee =
              sanitizeKesAmount(msg.amountKes ?? room.settings.wager.entryFeeKes, 1, 100_000) ??
              (room.settings.wager.entryFeeKes || 100);

            if (paid) {
              const wasPaid = target.seatStatus === 'paid';
              target.seatStatus = 'paid';
              target.paidAmountKes = wasPaid ? Math.max(target.paidAmountKes, fee) : fee;
              for (const cl of room.claims) {
                if (cl.playerId === target.id && cl.status === 'pending') {
                  cl.status = 'approved';
                }
              }
              if (room.status === 'playing' && room.engine) {
                room.engine.addPlayer(target.id, target.name, target.skinId, false, target.countryCode);
                room.startedContenderCount++;
              }
              pushSystemChat(room, `Admin confirmed ${target.name} as PAID (KES ${target.paidAmountKes}).`);
            } else {
              target.seatStatus = target.id === room.hostId ? 'free' : 'unpaid';
              target.paidAmountKes = 0;
              for (const cl of room.claims) {
                if (cl.playerId === target.id && cl.status === 'pending') {
                  cl.status = 'rejected';
                }
              }
              if (room.status === 'playing' && room.engine && isRoomWagerRequired(room) && target.id !== room.hostId) {
                room.engine.removePlayer(target.id);
              }
              pushSystemChat(room, `Admin marked ${target.name} as UNPAID.`);
            }
            broadcastRoom(room, { type: 'room_updated', room: getRoomInfo(room) });
            break;
          }

          case 'review_side_bet': {
            if (!client.roomCode) return;
            const room = rooms.get(client.roomCode);
            if (!room || !verifyAdminToken(room, client, msg.adminToken)) return;

            const bet = room.sideBets.find((b) => b.id === msg.betId && b.status === 'pending');
            if (!bet) return;
            bet.status = msg.decision === 'approve' ? 'approved' : 'rejected';
            pushSystemChat(
              room,
              `Admin ${bet.status} ${bet.bettorName}'s KES ${bet.amountKes} bet on ${bet.targetPlayerName}.`
            );
            broadcastRoom(room, { type: 'room_updated', room: getRoomInfo(room) });
            break;
          }

          case 'host_seed_stake': {
            if (!client.roomCode) return;
            const room = rooms.get(client.roomCode);
            if (!room || !verifyAdminToken(room, client, msg.adminToken)) return;
            const amt = sanitizeKesAmount(msg.amountKes ?? room.settings.wager.entryFeeKes, 10, 100_000);
            if (!amt) return;
            client.seatStatus = 'paid';
            client.paidAmountKes += amt;
            pushSystemChat(room, `Admin ${client.name} added KES ${amt} to the Prize Pot!`);
            broadcastRoom(room, { type: 'room_updated', room: getRoomInfo(room) });
            break;
          }

          case 'admin_command': {
            if (!client.roomCode) return;
            const room = rooms.get(client.roomCode);
            if (!room || !verifyAdminToken(room, client, msg.adminToken)) return;
            const action = msg.action as AdminActionType;
            const targetId = typeof msg.targetPlayerId === 'string' ? msg.targetPlayerId : '';

            switch (action) {
              case 'toggle_pause':
                if (room.status === 'playing') {
                  room.pausedByAdmin = !room.pausedByAdmin;
                  pushSystemChat(
                    room,
                    room.pausedByAdmin ? 'Arena PAUSED by Room Admin.' : 'Arena RESUMED by Room Admin!'
                  );
                  broadcastRoom(room, { type: 'room_updated', room: getRoomInfo(room) });
                }
                break;
              case 'set_speed':
                if (room.engine && (msg.speedMode === 'normal' || msg.speedMode === 'turbo')) {
                  room.settings.speedMode = msg.speedMode;
                  room.engine.setDynamicSpeedMode(msg.speedMode);
                  pushSystemChat(room, `Admin switched arena speed to ${msg.speedMode.toUpperCase()}!`);
                  broadcastRoom(room, { type: 'room_updated', room: getRoomInfo(room) });
                }
                break;
              case 'drop_blasts':
                if (room.engine && room.status === 'playing') {
                  room.engine.spawnBlastZoneWave(4);
                  pushSystemChat(room, 'Admin dropped 4 volatile Blast Zones!');
                }
                break;
              case 'drop_pickups':
                if (room.engine && room.status === 'playing') {
                  room.engine.spawnPickupWave(4);
                  pushSystemChat(room, 'Admin dropped Shield & Overdrive perks!');
                }
                break;
              case 'adjust_time':
                if (room.engine && room.status === 'playing') {
                  const delta = Number(msg.deltaSeconds);
                  if (Number.isFinite(delta)) {
                    if (delta === -999) {
                      room.engine.setTimeLeftExact(15);
                      pushSystemChat(room, 'Admin triggered 15s SUDDEN DEATH!');
                    } else {
                      room.engine.adjustTimeLeft(Math.max(-120, Math.min(180, Math.round(delta))));
                      pushSystemChat(
                        room,
                        `Admin ${delta >= 0 ? 'added' : 'trimmed'} ${Math.abs(Math.round(delta))}s match time.`
                      );
                    }
                  }
                }
                break;
              case 'toggle_betting':
                room.settings.wager.bettingOpen = !room.settings.wager.bettingOpen;
                pushSystemChat(
                  room,
                  room.settings.wager.bettingOpen
                    ? 'Admin opened betting & spot buy-ins.'
                    : 'Admin locked betting & new entries.'
                );
                broadcastRoom(room, { type: 'room_updated', room: getRoomInfo(room) });
                break;
              case 'freeze_player':
                if (room.engine && targetId && room.engine.adminFreezePlayer(targetId, 4)) {
                  const pName = room.clients.get(targetId)?.name || 'Player';
                  pushSystemChat(room, `Admin froze ${pName} for 4s!`);
                }
                break;
              case 'shield_player':
                if (room.engine && targetId && room.engine.adminGiftShield(targetId, 6)) {
                  const pName = room.clients.get(targetId)?.name || 'Player';
                  pushSystemChat(room, `Admin granted ${pName} a 6s Phase Shield!`);
                }
                break;
              case 'eliminate_player':
                if (room.engine && targetId && room.engine.adminEliminatePlayer(targetId)) {
                  const pName = room.clients.get(targetId)?.name || 'Player';
                  pushSystemChat(room, `Admin eliminated ${pName}!`);
                }
                break;
              case 'respawn_player':
                if (room.engine && targetId && room.engine.respawnPlayer(targetId)) {
                  const pName = room.clients.get(targetId)?.name || 'Player';
                  pushSystemChat(room, `Admin respawned ${pName}.`);
                }
                break;
              case 'kick_player': {
                const target = room.clients.get(targetId);
                if (target && target.id !== room.hostId) {
                  sendJson(target.ws, {
                    type: 'room_error',
                    message: 'You were removed from the room by the Admin.',
                  });
                  leaveCurrentRoom(target);
                  pushSystemChat(room, `Admin removed ${target.name} from the room.`);
                }
                break;
              }
              case 'settle_match':
                if (room.engine && room.status === 'playing') {
                  finishRoomMatch(room, room.engine.getSnapshots(), true);
                }
                break;
            }
            break;
          }

          case 'start_match': {
            if (!client.roomCode) return;
            const room = rooms.get(client.roomCode);
            if (!room || !verifyAdminToken(room, client, msg.adminToken)) return;
            startRoomMatch(room);
            break;
          }

          case 'return_to_lobby': {
            if (!client.roomCode) return;
            const room = rooms.get(client.roomCode);
            if (!room || !verifyAdminToken(room, client, msg.adminToken)) return;
            stopRoomLoop(room);
            room.status = 'lobby';
            room.pausedByAdmin = false;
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
            if (!room || !room.engine || room.status !== 'playing' || room.pausedByAdmin) return;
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
            if (!room || !room.engine || room.status !== 'playing' || room.pausedByAdmin) return;
            if (room.settings.wager.enabled && room.settings.wager.winRule === 'last_standing') {
              return;
            }
            if (isRoomWagerRequired(room) && client.id !== room.hostId && client.seatStatus !== 'paid') {
              return;
            }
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

  const pwaAssetRoot =
    process.env.NODE_ENV !== 'production'
      ? path.resolve(__dirname, 'public')
      : path.resolve(__dirname, 'dist');

  app.get('/ads.txt', (_req, res) => {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.sendFile(path.join(pwaAssetRoot, 'ads.txt'));
  });

  app.get('/manifest.json', (_req, res) => {
    res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(pwaAssetRoot, 'manifest.json'));
  });

  app.get('/sw.js', (_req, res) => {
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Service-Worker-Allowed', '/');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.sendFile(path.join(pwaAssetRoot, 'sw.js'));
  });

  if (process.env.NODE_ENV !== 'production') {
    app.use(express.static(path.resolve(__dirname, 'public')));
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
