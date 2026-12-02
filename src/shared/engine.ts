import { COUNTRIES } from './countries';
import { applyArenaShape, VOID_CELL } from './maps';
import { BOT_NAMES, getSkinById, SKINS } from './skins';
import {
  ArenaShape,
  ArenaSize,
  BlastZoneSnapshot,
  BotDifficulty,
  GameEvent,
  MapId,
  MatchMode,
  PickupSnapshot,
  PlayerSnapshot,
  SkinPowerId,
  SpeedMode,
  WorldTickPayload,
} from './types';

export const CELL_SIZE = 14;

export function getGridDimension(size: ArenaSize): number {
  switch (size) {
    case 'compact':
      return 120;
    case 'grand':
      return 196;
    case 'standard':
    default:
      return 160;
  }
}

export interface EngineConfig {
  mapId: MapId;
  arenaShape: ArenaShape;
  shapeSeed?: number;
  arenaSize: ArenaSize;
  speedMode: SpeedMode;
  matchMode: MatchMode;
  botDifficulty: BotDifficulty;
  autoRespawnBots: boolean;
}

interface InternalPlayer {
  id: string;
  numId: number;
  name: string;
  countryCode?: string;
  skinId: string;
  isBot: boolean;
  x: number;
  y: number;
  angle: number;
  targetAngle: number;
  alive: boolean;
  spawnShield: number;
  score: number;
  kills: number;
  capturedTrophies: string[];
  territoryCells: number;
  territoryPct: number;
  peakPct: number;
  boostEnergy: number;
  boostInput: boolean;
  isBoosting: boolean;
  powerId: SkinPowerId;
  powerCooldown: number;
  powerMaxCooldown: number;
  powerActive: number;
  shieldTimer: number;
  slowedTimer: number;
  trail: Array<{ x: number; y: number }>;
  trailCellSet: Set<number>;
  lastGridX: number;
  lastGridY: number;
  wasOutside: boolean;
  deathReason?: string;
  respawnTimer: number;
  aiTimer: number;
  aiTurnDir: number;
  aiStepsOutside: number;
}

interface InternalBlastZone {
  id: string;
  x: number;
  y: number;
  radius: number;
  active: boolean;
  respawnTimer: number;
}

interface InternalPickup {
  id: string;
  kind: 'overdrive' | 'shield';
  x: number;
  y: number;
  active: boolean;
  respawnTimer: number;
}

export function encodeRle(arr: Int16Array): number[] {
  const out: number[] = [];
  if (arr.length === 0) return out;
  let current = arr[0];
  let count = 1;
  for (let i = 1; i < arr.length; i++) {
    if (arr[i] === current) {
      count++;
    } else {
      out.push(current, count);
      current = arr[i];
      count = 1;
    }
  }
  out.push(current, count);
  return out;
}

export function decodeRle(rle: number[], target: Int16Array): void {
  let offset = 0;
  for (let i = 0; i < rle.length; i += 2) {
    const val = rle[i];
    const count = rle[i + 1];
    target.fill(val, offset, offset + count);
    offset += count;
  }
}

function normalizeAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function distSq(x1: number, y1: number, x2: number, y2: number): number {
  const dx = x1 - x2;
  const dy = y1 - y2;
  return dx * dx + dy * dy;
}

function pointToSegmentDistSq(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;
  if (lenSq <= 0.0001) return distSq(px, py, ax, ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / lenSq));
  const projX = ax + t * abx;
  const projY = ay + t * aby;
  return distSq(px, py, projX, projY);
}

function simplifyTrailForWire(trail: Array<{ x: number; y: number }>): Array<{ x: number; y: number }> {
  const len = trail.length;
  if (len <= 28) {
    return trail.map((pt) => ({ x: Math.round(pt.x), y: Math.round(pt.y) }));
  }
  const out: Array<{ x: number; y: number }> = [];
  const keepTail = 6;
  const headLimit = len - keepTail;
  const stride = Math.max(1, Math.ceil(headLimit / 22));
  for (let i = 0; i < headLimit; i += stride) {
    out.push({ x: Math.round(trail[i].x), y: Math.round(trail[i].y) });
  }
  for (let i = headLimit; i < len; i++) {
    out.push({ x: Math.round(trail[i].x), y: Math.round(trail[i].y) });
  }
  return out;
}

export class TerritoryEngine {
  public readonly mapId: MapId;
  public readonly arenaShape: ArenaShape;
  public readonly shapeSeed: number;
  public readonly gridW: number;
  public readonly gridH: number;
  public readonly cellSize = CELL_SIZE;
  public readonly worldW: number;
  public readonly worldH: number;
  public readonly totalCells: number;
  public readonly playableCells: number;
  public readonly territory: Int16Array;
  public readonly trailGrid: Int16Array;

  private readonly bfsVisited: Uint8Array;
  private readonly bfsQueue: Int32Array;
  private players: Map<string, InternalPlayer> = new Map();
  private blastZones: InternalBlastZone[] = [];
  private pickups: InternalPickup[] = [];
  private nextNumId = 1;
  private tickCount = 0;
  private timeLeft: number;
  private config: EngineConfig;
  private pendingDeltas: number[] = [];
  private pendingEvents: GameEvent[] = [];
  private botCounter = 0;

  constructor(config: EngineConfig) {
    this.config = { ...config };
    this.mapId = config.mapId || 'ocean';
    this.arenaShape = config.arenaShape || 'circle';
    this.shapeSeed =
      typeof config.shapeSeed === 'number'
        ? config.shapeSeed
        : Math.floor(Math.random() * 10000) + 1;
    this.gridW = getGridDimension(config.arenaSize);
    this.gridH = this.gridW;
    this.totalCells = this.gridW * this.gridH;
    this.worldW = this.gridW * this.cellSize;
    this.worldH = this.gridH * this.cellSize;
    this.territory = new Int16Array(this.totalCells);
    this.trailGrid = new Int16Array(this.totalCells);
    this.bfsVisited = new Uint8Array(this.totalCells);
    this.bfsQueue = new Int32Array(this.totalCells);
    this.timeLeft = config.matchMode === 'timed' ? 180 : -1;

    this.playableCells = applyArenaShape(
      this.arenaShape,
      this.shapeSeed,
      this.territory,
      this.gridW,
      this.gridH
    );

    // Spawn 5 volatile Blast Zones and 4 Perk Pickups inside playable shape
    for (let i = 0; i < 5; i++) {
      const pos = this.findSafePlayablePoint(9);
      this.blastZones.push({
        id: `bz_${i}`,
        x: pos.wx,
        y: pos.wy,
        radius: 44,
        active: true,
        respawnTimer: 0,
      });
    }

    for (let i = 0; i < 4; i++) {
      const pos = this.findSafePlayablePoint(7);
      this.pickups.push({
        id: `pk_${i}`,
        kind: i % 2 === 0 ? 'overdrive' : 'shield',
        x: pos.wx,
        y: pos.wy,
        active: true,
        respawnTimer: 0,
      });
    }
  }

  public getTimeLeft(): number {
    return this.timeLeft;
  }

  public getSpeedMode(): SpeedMode {
    return this.config.speedMode;
  }

  public setDynamicSpeedMode(mode: SpeedMode) {
    this.config.speedMode = mode;
  }

  public adjustTimeLeft(deltaSeconds: number) {
    if (this.timeLeft < 0) {
      this.timeLeft = Math.max(10, Math.abs(deltaSeconds));
      this.config.matchMode = 'timed';
      return;
    }
    this.timeLeft = Math.max(5, this.timeLeft + deltaSeconds);
  }

  public setTimeLeftExact(seconds: number) {
    this.timeLeft = Math.max(5, seconds);
    this.config.matchMode = 'timed';
  }

  public spawnBlastZoneWave(count = 4) {
    for (let i = 0; i < count; i++) {
      const pos = this.findSafePlayablePoint(8);
      this.blastZones.push({
        id: `bz_adm_${this.tickCount}_${i}_${Math.random().toString(36).slice(2, 5)}`,
        x: pos.wx,
        y: pos.wy,
        radius: 46,
        active: true,
        respawnTimer: 0,
      });
    }
    if (this.blastZones.length > 12) {
      this.blastZones = this.blastZones.slice(-12);
    }
  }

  public spawnPickupWave(count = 4) {
    for (let i = 0; i < count; i++) {
      const pos = this.findSafePlayablePoint(7);
      this.pickups.push({
        id: `pk_adm_${this.tickCount}_${i}_${Math.random().toString(36).slice(2, 5)}`,
        kind: i % 2 === 0 ? 'overdrive' : 'shield',
        x: pos.wx,
        y: pos.wy,
        active: true,
        respawnTimer: 0,
      });
    }
    if (this.pickups.length > 12) {
      this.pickups = this.pickups.slice(-12);
    }
  }

  public adminFreezePlayer(id: string, seconds = 3.5): boolean {
    const p = this.players.get(id);
    if (!p || !p.alive) return false;
    p.slowedTimer = Math.max(p.slowedTimer, seconds);
    return true;
  }

  public adminGiftShield(id: string, seconds = 6): boolean {
    const p = this.players.get(id);
    if (!p || !p.alive) return false;
    p.shieldTimer = Math.max(p.shieldTimer, seconds);
    return true;
  }

  public adminEliminatePlayer(id: string, reason = 'Removed by Room Admin'): boolean {
    const p = this.players.get(id);
    if (!p || !p.alive) return false;
    this.eliminatePlayer(p, null, reason);
    return true;
  }

  public getPausedPayload(adminNotice?: string): WorldTickPayload {
    const deltas = this.pendingDeltas;
    const events = this.pendingEvents;
    this.pendingDeltas = [];
    this.pendingEvents = [];
    return {
      tick: this.tickCount,
      mapId: this.mapId,
      arenaShape: this.arenaShape,
      shapeSeed: this.shapeSeed,
      gridW: this.gridW,
      gridH: this.gridH,
      cellSize: this.cellSize,
      timeLeft: this.timeLeft,
      players: this.getSnapshots(),
      blastZones: this.blastZones
        .filter((bz) => bz.active)
        .map((bz) => ({ id: bz.id, x: bz.x, y: bz.y, radius: bz.radius })),
      pickups: this.pickups
        .filter((pk) => pk.active)
        .map((pk) => ({ id: pk.id, kind: pk.kind, x: pk.x, y: pk.y })),
      territoryDeltas: deltas.length > 0 ? deltas : undefined,
      events,
      pausedByAdmin: true,
      speedMode: this.config.speedMode,
      adminNotice,
    };
  }

  private isCellPlayable(gx: number, gy: number): boolean {
    if (gx < 1 || gx >= this.gridW - 1 || gy < 1 || gy >= this.gridH - 1) return false;
    return this.territory[gy * this.gridW + gx] !== VOID_CELL;
  }

  private findSafePlayablePoint(clearRadiusCells: number): {
    gx: number;
    gy: number;
    wx: number;
    wy: number;
  } {
    let bestGx = Math.floor(this.gridW / 2);
    let bestGy = Math.floor(this.gridH / 2);
    let bestScore = -1;

    for (let attempt = 0; attempt < 60; attempt++) {
      const gx = clearRadiusCells + Math.floor(Math.random() * (this.gridW - clearRadiusCells * 2));
      const gy = clearRadiusCells + Math.floor(Math.random() * (this.gridH - clearRadiusCells * 2));

      let valid = true;
      for (let dy = -clearRadiusCells; dy <= clearRadiusCells && valid; dy += 2) {
        for (let dx = -clearRadiusCells; dx <= clearRadiusCells; dx += 2) {
          if (!this.isCellPlayable(gx + dx, gy + dy)) {
            valid = false;
            break;
          }
        }
      }
      if (!valid) continue;

      const wx = (gx + 0.5) * this.cellSize;
      const wy = (gy + 0.5) * this.cellSize;
      let minD = Infinity;
      for (const other of this.players.values()) {
        if (!other.alive) continue;
        const d = Math.hypot(other.x - wx, other.y - wy);
        if (d < minD) minD = d;
      }
      const neutralBonus = this.territory[gy * this.gridW + gx] === 0 ? 180 : 0;
      const score = (minD === Infinity ? 2200 : minD) + neutralBonus;
      if (score > bestScore) {
        bestScore = score;
        bestGx = gx;
        bestGy = gy;
      }
    }

    return {
      gx: bestGx,
      gy: bestGy,
      wx: (bestGx + 0.5) * this.cellSize,
      wy: (bestGy + 0.5) * this.cellSize,
    };
  }

  public addPlayer(
    id: string,
    name: string,
    skinId: string,
    isBot: boolean,
    countryCode?: string
  ): PlayerSnapshot {
    const existing = this.players.get(id);
    if (existing) {
      return this.toSnapshot(existing);
    }

    const skin = getSkinById(skinId);
    const numId = this.nextNumId++;
    const player: InternalPlayer = {
      id,
      numId,
      name: name.trim().slice(0, 16) || 'Player',
      countryCode,
      skinId,
      isBot,
      x: this.worldW / 2,
      y: this.worldH / 2,
      angle: 0,
      targetAngle: 0,
      alive: false,
      spawnShield: 0,
      score: 0,
      kills: 0,
      capturedTrophies: [],
      territoryCells: 0,
      territoryPct: 0,
      peakPct: 0,
      boostEnergy: 100,
      boostInput: false,
      isBoosting: false,
      powerId: skin.powerId,
      powerCooldown: 0,
      powerMaxCooldown: skin.powerCooldown,
      powerActive: 0,
      shieldTimer: 0,
      slowedTimer: 0,
      trail: [],
      trailCellSet: new Set(),
      lastGridX: 0,
      lastGridY: 0,
      wasOutside: false,
      respawnTimer: 0,
      aiTimer: 0,
      aiTurnDir: Math.random() < 0.5 ? 1 : -1,
      aiStepsOutside: 0,
    };

    this.players.set(id, player);
    this.spawnPlayer(player);
    return this.toSnapshot(player);
  }

  public addBots(count: number, excludeSkinId?: string) {
    const usedNames = new Set(Array.from(this.players.values()).map((p) => p.name));
    const availableSkins = SKINS.filter((s) => s.id !== excludeSkinId);
    const botCountries = COUNTRIES.filter((c) => c.code !== 'GLOBAL');

    for (let i = 0; i < count; i++) {
      this.botCounter++;
      const nameCandidate =
        BOT_NAMES.find((n) => !usedNames.has(n)) || `Bot-${this.botCounter}`;
      usedNames.add(nameCandidate);
      const skin = availableSkins[(this.botCounter + i) % availableSkins.length];
      const botCountry = botCountries[(this.botCounter * 3 + i) % botCountries.length]?.code;
      this.addPlayer(`bot_${this.botCounter}`, nameCandidate, skin.id, true, botCountry);
    }
  }

  public removePlayer(id: string) {
    const p = this.players.get(id);
    if (!p) return;
    this.clearPlayerTerritoryAndTrail(p);
    this.players.delete(id);
    this.recomputeCounts();
  }

  public setPlayerInput(
    id: string,
    angle: number | null,
    boost: boolean,
    triggerPower = false
  ) {
    const p = this.players.get(id);
    if (!p || !p.alive) return;
    if (angle !== null && Number.isFinite(angle)) {
      p.targetAngle = normalizeAngle(angle);
    }
    p.boostInput = Boolean(boost);
    if (triggerPower) {
      this.activateSkinPower(p);
    }
  }

  public respawnPlayer(id: string): boolean {
    const p = this.players.get(id);
    if (!p || p.alive) return false;
    this.spawnPlayer(p);
    return true;
  }

  private spawnPlayer(p: InternalPlayer) {
    this.clearPlayerTerritoryAndTrail(p);
    const { gx, gy, wx, wy } = this.findSafePlayablePoint(6);

    const r = 4.2;
    const rSq = r * r;
    for (let dy = -5; dy <= 5; dy++) {
      for (let dx = -5; dx <= 5; dx++) {
        if (dx * dx + dy * dy > rSq) continue;
        const cx = gx + dx;
        const cy = gy + dy;
        if (this.isCellPlayable(cx, cy)) {
          const idx = cy * this.gridW + cx;
          this.territory[idx] = p.numId;
          this.pendingDeltas.push(idx, p.numId);
        }
      }
    }

    const skin = getSkinById(p.skinId);
    p.x = wx;
    p.y = wy;
    p.angle = Math.atan2(this.worldH / 2 - wy, this.worldW / 2 - wx);
    p.targetAngle = p.angle;
    p.alive = true;
    p.spawnShield = 1.8;
    p.boostEnergy = 100;
    p.boostInput = false;
    p.isBoosting = false;
    p.powerId = skin.powerId;
    p.powerCooldown = 0;
    p.powerMaxCooldown = skin.powerCooldown;
    p.powerActive = 0;
    p.shieldTimer = 0;
    p.slowedTimer = 0;
    p.capturedTrophies = [];
    p.trail = [];
    p.trailCellSet.clear();
    p.lastGridX = gx;
    p.lastGridY = gy;
    p.wasOutside = false;
    p.deathReason = undefined;
    p.aiStepsOutside = 0;

    this.recomputeCounts();
  }

  private clearPlayerTerritoryAndTrail(p: InternalPlayer) {
    for (const idx of p.trailCellSet) {
      if (this.trailGrid[idx] === p.numId) {
        this.trailGrid[idx] = 0;
      }
    }
    p.trailCellSet.clear();
    p.trail = [];

    for (let i = 0; i < this.totalCells; i++) {
      if (this.territory[i] === p.numId) {
        this.territory[i] = 0;
        this.pendingDeltas.push(i, 0);
      }
    }
  }

  private transferPlayerTerritory(victim: InternalPlayer, killer: InternalPlayer): number {
    let transferred = 0;

    // Claim the victim's exposed trail cells as killer territory too
    for (const idx of victim.trailCellSet) {
      if (this.trailGrid[idx] === victim.numId) {
        this.trailGrid[idx] = 0;
      }
      if (this.territory[idx] !== VOID_CELL && this.territory[idx] !== killer.numId) {
        this.territory[idx] = killer.numId;
        this.pendingDeltas.push(idx, killer.numId);
        transferred++;
      }
    }
    victim.trailCellSet.clear();
    victim.trail = [];

    for (let i = 0; i < this.totalCells; i++) {
      if (this.territory[i] === victim.numId) {
        this.territory[i] = killer.numId;
        this.pendingDeltas.push(i, killer.numId);
        transferred++;
      }
    }
    return transferred;
  }

  private activateSkinPower(p: InternalPlayer) {
    if (!p.alive || p.powerCooldown > 0) return;
    const skin = getSkinById(p.skinId);
    p.powerCooldown = skin.powerCooldown;
    p.powerActive = skin.powerDuration;

    this.pendingEvents.push({
      id: `pow_${this.tickCount}_${p.numId}`,
      type: 'power',
      actorName: p.name,
      actorSkinId: p.skinId,
      powerId: skin.powerId,
      x: p.x,
      y: p.y,
      timestamp: Date.now(),
    });

    if (skin.powerId === 'phase_shield') {
      p.shieldTimer = Math.max(p.shieldTimer, skin.powerDuration);
    } else if (skin.powerId === 'nova_blast') {
      this.triggerExplosion(p, p.x, p.y, 6, 110, `${skin.powerName} by ${p.name}`);
    } else if (skin.powerId === 'frost_freeze') {
      const freezeRadiusSq = 230 * 230;
      for (const other of this.players.values()) {
        if (!other.alive || other.id === p.id) continue;
        if (distSq(p.x, p.y, other.x, other.y) <= freezeRadiusSq) {
          other.slowedTimer = 2.6;
        }
      }
    } else if (skin.powerId === 'blink_warp') {
      // Instant forward blink while leaving an unbroken trail
      const warpSteps = 6;
      const stepDist = 20;
      for (let s = 0; s < warpSteps; s++) {
        const nx = p.x + Math.cos(p.angle) * stepDist;
        const ny = p.y + Math.sin(p.angle) * stepDist;
        const gx = Math.floor(nx / this.cellSize);
        const gy = Math.floor(ny / this.cellSize);
        if (!this.isCellPlayable(gx, gy)) break;

        p.x = nx;
        p.y = ny;
        const cellIdx = gy * this.gridW + gx;
        if (this.territory[cellIdx] !== p.numId) {
          p.wasOutside = true;
          p.trail.push({ x: p.x, y: p.y });
          this.stampTrailLine(p, p.lastGridX, p.lastGridY, gx, gy);
        } else if (p.wasOutside) {
          this.stampTrailLine(p, p.lastGridX, p.lastGridY, gx, gy);
          this.captureTerritory(p);
        }
        p.lastGridX = gx;
        p.lastGridY = gy;
      }
    }
  }

  private triggerExplosion(
    owner: InternalPlayer,
    wx: number,
    wy: number,
    radiusCells: number,
    killWorldRadius: number,
    killReason: string
  ) {
    const cx = Math.floor(wx / this.cellSize);
    const cy = Math.floor(wy / this.cellSize);
    const rSq = radiusCells * radiusCells;
    let claimed = 0;

    // Protect territory cells directly under any enemy standing safely inside their own home border
    const protectedHome: Array<{ numId: number; gx: number; gy: number }> = [];
    for (const other of this.players.values()) {
      if (!other.alive || other.id === owner.id) continue;
      if (this.isHomeSafe(other)) {
        protectedHome.push({
          numId: other.numId,
          gx: Math.floor(other.x / this.cellSize),
          gy: Math.floor(other.y / this.cellSize),
        });
      }
    }

    for (let dy = -radiusCells; dy <= radiusCells; dy++) {
      const gy = cy + dy;
      if (gy < 1 || gy >= this.gridH - 1) continue;
      for (let dx = -radiusCells; dx <= radiusCells; dx++) {
        if (dx * dx + dy * dy > rSq) continue;
        const gx = cx + dx;
        if (gx < 1 || gx >= this.gridW - 1) continue;
        const idx = gy * this.gridW + gx;
        const curOwner = this.territory[idx];
        if (curOwner !== VOID_CELL && curOwner !== owner.numId) {
          let isProtected = false;
          for (const ph of protectedHome) {
            if (curOwner === ph.numId) {
              const pdx = gx - ph.gx;
              const pdy = gy - ph.gy;
              if (pdx * pdx + pdy * pdy <= 9) {
                isProtected = true;
                break;
              }
            }
          }
          if (isProtected) continue;
          this.territory[idx] = owner.numId;
          this.pendingDeltas.push(idx, owner.numId);
          claimed++;
        }
      }
    }

    if (claimed > 0) {
      owner.score += claimed * 8;
    }

    const killRSq = killWorldRadius * killWorldRadius;
    const victims: InternalPlayer[] = [];
    for (const other of this.players.values()) {
      if (!other.alive || other.id === owner.id) continue;
      if (other.shieldTimer > 0) continue;
      // Players standing safely inside their own territory border cannot be killed
      if (this.isHomeSafe(other)) continue;
      if (distSq(wx, wy, other.x, other.y) <= killRSq) {
        victims.push(other);
      } else if (other.wasOutside && other.trail.length > 0) {
        for (let i = 0; i < other.trail.length; i += 2) {
          if (distSq(wx, wy, other.trail[i].x, other.trail[i].y) <= killRSq) {
            victims.push(other);
            break;
          }
        }
      }
    }

    for (const v of victims) {
      this.eliminatePlayer(v, owner, killReason);
    }

    this.pendingEvents.push({
      id: `exp_${this.tickCount}_${owner.numId}_${Math.round(wx)}`,
      type: 'explosion',
      actorName: owner.name,
      actorSkinId: owner.skinId,
      cellsClaimed: claimed,
      pctGained: (claimed / this.playableCells) * 100,
      x: wx,
      y: wy,
      radius: killWorldRadius,
      timestamp: Date.now(),
    });

    this.recomputeCounts(owner);
  }

  public step(rawDt: number, forWire = false): WorldTickPayload {
    const dt = Math.min(rawDt, 0.05);
    this.tickCount++;

    if (this.timeLeft > 0) {
      this.timeLeft = Math.max(0, this.timeLeft - dt);
    }

    // Update blast zone & pickup respawns
    for (const bz of this.blastZones) {
      if (!bz.active) {
        bz.respawnTimer -= dt;
        if (bz.respawnTimer <= 0) {
          const pos = this.findSafePlayablePoint(9);
          bz.x = pos.wx;
          bz.y = pos.wy;
          bz.active = true;
        }
      }
    }
    for (const pk of this.pickups) {
      if (!pk.active) {
        pk.respawnTimer -= dt;
        if (pk.respawnTimer <= 0) {
          const pos = this.findSafePlayablePoint(7);
          pk.x = pos.wx;
          pk.y = pos.wy;
          pk.active = true;
        }
      }
    }

    const baseSpeed = this.config.speedMode === 'turbo' ? 275 : 220;
    const turnSpeed = 9.2;

    for (const p of this.players.values()) {
      if (!p.alive) {
        if (p.isBot && this.config.autoRespawnBots) {
          p.respawnTimer -= dt;
          if (p.respawnTimer <= 0) {
            this.spawnPlayer(p);
          }
        }
        continue;
      }

      if (p.spawnShield > 0) p.spawnShield = Math.max(0, p.spawnShield - dt);
      if (p.powerCooldown > 0) p.powerCooldown = Math.max(0, p.powerCooldown - dt);
      if (p.powerActive > 0) p.powerActive = Math.max(0, p.powerActive - dt);
      if (p.shieldTimer > 0) p.shieldTimer = Math.max(0, p.shieldTimer - dt);
      if (p.slowedTimer > 0) p.slowedTimer = Math.max(0, p.slowedTimer - dt);

      if (p.isBot) {
        this.updateBotAi(p, dt);
      }

      const diff = normalizeAngle(p.targetAngle - p.angle);
      const maxTurn = turnSpeed * dt;
      if (Math.abs(diff) <= maxTurn) {
        p.angle = p.targetAngle;
      } else {
        p.angle = normalizeAngle(p.angle + Math.sign(diff) * maxTurn);
      }

      const canBoost = p.boostInput && p.boostEnergy > 4;
      p.isBoosting = canBoost;
      if (canBoost) {
        p.boostEnergy = Math.max(0, p.boostEnergy - 44 * dt);
      } else {
        const rechargeRate = p.wasOutside ? 18 : 32;
        p.boostEnergy = Math.min(100, p.boostEnergy + rechargeRate * dt);
      }

      let speedMult = 1;
      if (p.kills >= 2) speedMult *= 1.08; // Kill streak frenzy perk
      if (canBoost) speedMult *= 1.45;
      if (p.powerActive > 0) {
        if (p.powerId === 'turbo_dash') speedMult = Math.max(speedMult, 1.88);
        else if (
          p.powerId === 'phase_shield' ||
          p.powerId === 'magnet_claim' ||
          p.powerId === 'frost_freeze'
        ) {
          speedMult = Math.max(speedMult, 1.38);
        }
      }
      if (p.slowedTimer > 0) speedMult *= 0.56;

      const speed = baseSpeed * speedMult;
      const stepDist = speed * dt;
      const nx = p.x + Math.cos(p.angle) * stepDist;
      const ny = p.y + Math.sin(p.angle) * stepDist;
      const ngx = Math.floor(nx / this.cellSize);
      const ngy = Math.floor(ny / this.cellSize);

      if (this.isCellPlayable(ngx, ngy)) {
        p.x = nx;
        p.y = ny;
      } else {
        // Non-lethal boundary: slide cleanly along X/Y or tangent wall without killing the player
        const slideGx = Math.floor(nx / this.cellSize);
        const curGy = Math.floor(p.y / this.cellSize);
        const curGx = Math.floor(p.x / this.cellSize);
        const slideGy = Math.floor(ny / this.cellSize);

        let moved = false;
        if (this.isCellPlayable(slideGx, curGy)) {
          p.x = nx;
          moved = true;
        } else if (this.isCellPlayable(curGx, slideGy)) {
          p.y = ny;
          moved = true;
        } else {
          // Test tangent deflections along angled/curved borders
          const offsets = [0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.4, -1.4];
          for (const off of offsets) {
            const testAng = p.angle + off;
            const tx = p.x + Math.cos(testAng) * stepDist * 0.85;
            const ty = p.y + Math.sin(testAng) * stepDist * 0.85;
            const tgx = Math.floor(tx / this.cellSize);
            const tgy = Math.floor(ty / this.cellSize);
            if (this.isCellPlayable(tgx, tgy)) {
              p.x = tx;
              p.y = ty;
              p.angle = normalizeAngle(testAng);
              p.targetAngle = p.angle;
              moved = true;
              break;
            }
          }
        }

        if (!moved) {
          const toCenter = Math.atan2(this.worldH / 2 - p.y, this.worldW / 2 - p.x);
          const cx = p.x + Math.cos(toCenter) * stepDist * 0.6;
          const cy = p.y + Math.sin(toCenter) * stepDist * 0.6;
          if (this.isCellPlayable(Math.floor(cx / this.cellSize), Math.floor(cy / this.cellSize))) {
            p.x = cx;
            p.y = cy;
          }
          p.angle = toCenter;
          p.targetAngle = toCenter;
        }
      }

      const gx = Math.floor(p.x / this.cellSize);
      const gy = Math.floor(p.y / this.cellSize);
      if (!this.isCellPlayable(gx, gy)) {
        continue;
      }

      const cellIdx = gy * this.gridW + gx;
      const ownsCurrent = this.territory[cellIdx] === p.numId;

      // Magnet power widens capture trail while outside
      if (p.powerActive > 0 && p.powerId === 'magnet_claim') {
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nx = gx + dx;
            const ny = gy + dy;
            if (this.isCellPlayable(nx, ny)) {
              const nIdx = ny * this.gridW + nx;
              if (this.territory[nIdx] !== p.numId && this.territory[nIdx] !== VOID_CELL) {
                this.trailGrid[nIdx] = p.numId;
                p.trailCellSet.add(nIdx);
              }
            }
          }
        }
      }

      // Check map pickups
      for (const pk of this.pickups) {
        if (!pk.active) continue;
        if (distSq(p.x, p.y, pk.x, pk.y) <= 26 * 26) {
          pk.active = false;
          pk.respawnTimer = 10;
          if (pk.kind === 'overdrive') {
            p.boostEnergy = 100;
            p.powerCooldown = 0;
            p.score += 120;
          } else {
            p.shieldTimer = Math.max(p.shieldTimer, 4.5);
            p.score += 100;
          }
          this.pendingEvents.push({
            id: `pk_${this.tickCount}_${p.numId}`,
            type: 'pickup',
            actorName: p.name,
            actorSkinId: p.skinId,
            x: pk.x,
            y: pk.y,
            timestamp: Date.now(),
          });
        }
      }

      if (!ownsCurrent) {
        p.wasOutside = true;
        const lastPt = p.trail[p.trail.length - 1];
        if (!lastPt || distSq(p.x, p.y, lastPt.x, lastPt.y) >= 20) {
          p.trail.push({ x: p.x, y: p.y });
        }
        this.stampTrailLine(p, p.lastGridX, p.lastGridY, gx, gy);
      } else if (p.wasOutside) {
        this.stampTrailLine(p, p.lastGridX, p.lastGridY, gx, gy);
        this.captureTerritory(p);
      }

      p.lastGridX = gx;
      p.lastGridY = gy;
    }

    this.resolveCollisions();

    const deltas = this.pendingDeltas;
    const events = this.pendingEvents;
    this.pendingDeltas = [];
    this.pendingEvents = [];

    return {
      tick: this.tickCount,
      serverMs: Date.now(),
      mapId: this.mapId,
      arenaShape: this.arenaShape,
      shapeSeed: this.shapeSeed,
      gridW: this.gridW,
      gridH: this.gridH,
      cellSize: this.cellSize,
      timeLeft: this.timeLeft,
      players: this.getSnapshots(forWire),
      blastZones: this.blastZones
        .filter((bz) => bz.active)
        .map((bz) => ({ id: bz.id, x: Math.round(bz.x), y: Math.round(bz.y), radius: bz.radius })),
      pickups: this.pickups
        .filter((pk) => pk.active)
        .map((pk) => ({ id: pk.id, kind: pk.kind, x: Math.round(pk.x), y: Math.round(pk.y) })),
      territoryDeltas: deltas.length > 0 ? deltas : undefined,
      events,
      pausedByAdmin: false,
      speedMode: this.config.speedMode,
    };
  }

  private stampTrailLine(
    p: InternalPlayer,
    x0: number,
    y0: number,
    x1: number,
    y1: number
  ) {
    let cx = x0;
    let cy = y0;
    const dx = Math.abs(x1 - x0);
    const dy = Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx - dy;

    while (true) {
      if (this.isCellPlayable(cx, cy)) {
        const idx = cy * this.gridW + cx;
        if (this.territory[idx] !== p.numId) {
          this.trailGrid[idx] = p.numId;
          p.trailCellSet.add(idx);
        }
      }
      if (cx === x1 && cy === y1) break;
      const e2 = 2 * err;
      if (e2 > -dy && e2 < dx) {
        const nx = cx + sx;
        if (this.isCellPlayable(nx, cy)) {
          const nIdx = cy * this.gridW + nx;
          if (this.territory[nIdx] !== p.numId) {
            this.trailGrid[nIdx] = p.numId;
            p.trailCellSet.add(nIdx);
          }
        }
      }
      if (e2 > -dy) {
        err -= dy;
        cx += sx;
      }
      if (e2 < dx) {
        err += dx;
        cy += sy;
      }
    }
  }

  private captureTerritory(p: InternalPlayer) {
    p.wasOutside = false;
    let newlyClaimed = 0;

    for (const idx of p.trailCellSet) {
      if (this.trailGrid[idx] === p.numId) {
        this.trailGrid[idx] = 0;
      }
      if (this.territory[idx] !== p.numId && this.territory[idx] !== VOID_CELL) {
        this.territory[idx] = p.numId;
        this.pendingDeltas.push(idx, p.numId);
        newlyClaimed++;
      }
    }
    p.trailCellSet.clear();
    p.trail = [];

    const visited = this.bfsVisited;
    const queue = this.bfsQueue;
    visited.fill(0);
    let qHead = 0;
    let qTail = 0;

    const w = this.gridW;
    const h = this.gridH;
    const terr = this.territory;

    // Seed BFS from arena edges AND all VOID_CELL boundary cells
    for (let i = 0; i < this.totalCells; i++) {
      const x = i % w;
      const y = (i - x) / w;
      const isEdge = x === 0 || x === w - 1 || y === 0 || y === h - 1;
      if ((isEdge || terr[i] === VOID_CELL) && terr[i] !== p.numId) {
        visited[i] = 1;
        queue[qTail++] = i;
      }
    }

    while (qHead < qTail) {
      const idx = queue[qHead++];
      const x = idx % w;
      const y = (idx - x) / w;

      if (x > 0) {
        const n = idx - 1;
        if (!visited[n] && terr[n] !== p.numId) {
          visited[n] = 1;
          queue[qTail++] = n;
        }
      }
      if (x < w - 1) {
        const n = idx + 1;
        if (!visited[n] && terr[n] !== p.numId) {
          visited[n] = 1;
          queue[qTail++] = n;
        }
      }
      if (y > 0) {
        const n = idx - w;
        if (!visited[n] && terr[n] !== p.numId) {
          visited[n] = 1;
          queue[qTail++] = n;
        }
      }
      if (y < h - 1) {
        const n = idx + w;
        if (!visited[n] && terr[n] !== p.numId) {
          visited[n] = 1;
          queue[qTail++] = n;
        }
      }
    }

    for (let i = 0; i < this.totalCells; i++) {
      if (visited[i] === 0 && terr[i] !== p.numId && terr[i] !== VOID_CELL) {
        terr[i] = p.numId;
        this.pendingDeltas.push(i, p.numId);
        newlyClaimed++;
      }
    }

    if (newlyClaimed > 0) {
      p.score += newlyClaimed * 6;
      const pctGained = (newlyClaimed / this.playableCells) * 100;
      if (newlyClaimed >= 20) {
        this.pendingEvents.push({
          id: `claim_${this.tickCount}_${p.numId}`,
          type: 'claim',
          actorName: p.name,
          actorSkinId: p.skinId,
          cellsClaimed: newlyClaimed,
          pctGained,
          x: p.x,
          y: p.y,
          timestamp: Date.now(),
        });
      }
    }

    // Check if any Blast Zone is now claimed by this player!
    for (const bz of this.blastZones) {
      if (!bz.active) continue;
      const bGx = Math.floor(bz.x / this.cellSize);
      const bGy = Math.floor(bz.y / this.cellSize);
      if (bGx >= 0 && bGx < w && bGy >= 0 && bGy < h) {
        if (terr[bGy * w + bGx] === p.numId) {
          bz.active = false;
          bz.respawnTimer = 7.5;
          this.triggerExplosion(
            p,
            bz.x,
            bz.y,
            12,
            175,
            `Blown up by ${p.name}'s Blast Zone`
          );
        }
      }
    }

    this.recomputeCounts(p);
  }

  private isHomeSafe(p: InternalPlayer): boolean {
    if (!p.alive || p.wasOutside) return false;
    const gx = Math.floor(p.x / this.cellSize);
    const gy = Math.floor(p.y / this.cellSize);
    if (!this.isCellPlayable(gx, gy)) return true;
    return this.territory[gy * this.gridW + gx] === p.numId;
  }

  private resolveCollisions() {
    const aliveList = Array.from(this.players.values()).filter((p) => p.alive);
    const toEliminate: Array<{ victim: InternalPlayer; killer: InternalPlayer | null; reason: string }> = [];
    const hitRadiusSq = 16 * 16;

    for (const attacker of aliveList) {
      for (const victim of aliveList) {
        if (victim === attacker) {
          if (attacker.trail.length > 16 && attacker.shieldTimer <= 0) {
            const safeCutoff = attacker.trail.length - 15;
            for (let i = 0; i < safeCutoff - 1; i++) {
              const a = attacker.trail[i];
              const b = attacker.trail[i + 1];
              if (pointToSegmentDistSq(attacker.x, attacker.y, a.x, a.y, b.x, b.y) < 9 * 9) {
                toEliminate.push({
                  victim: attacker,
                  killer: null,
                  reason: 'Crossed own trail',
                });
                break;
              }
            }
          }
          continue;
        }

        if (!victim.wasOutside || victim.trail.length === 0) continue;
        if (victim.shieldTimer > 0) continue; // Shielded trails cannot be cut!

        let cut = false;
        if (victim.trail.length === 1) {
          if (distSq(attacker.x, attacker.y, victim.trail[0].x, victim.trail[0].y) < hitRadiusSq) {
            cut = true;
          }
        } else {
          for (let i = 0; i < victim.trail.length - 1; i++) {
            const a = victim.trail[i];
            const b = victim.trail[i + 1];
            if (pointToSegmentDistSq(attacker.x, attacker.y, a.x, a.y, b.x, b.y) < hitRadiusSq) {
              cut = true;
              break;
            }
          }
          if (!cut) {
            const last = victim.trail[victim.trail.length - 1];
            if (pointToSegmentDistSq(attacker.x, attacker.y, last.x, last.y, victim.x, victim.y) < hitRadiusSq) {
              cut = true;
            }
          }
        }

        if (cut) {
          toEliminate.push({
            victim,
            killer: attacker,
            reason: `Trail cut by ${attacker.name}`,
          });
        }
      }
    }

    for (let i = 0; i < aliveList.length; i++) {
      for (let j = i + 1; j < aliveList.length; j++) {
        const a = aliveList[i];
        const b = aliveList[j];
        const dSq = distSq(a.x, a.y, b.x, b.y);
        if (dSq < 22 * 22) {
          const aHome = this.isHomeSafe(a);
          const bHome = this.isHomeSafe(b);
          const aDash = a.isBoosting || (a.powerActive > 0 && a.powerId === 'turbo_dash');
          const bDash = b.isBoosting || (b.powerActive > 0 && b.powerId === 'turbo_dash');

          if (aHome && !bHome && b.shieldTimer <= 0) {
            toEliminate.push({ victim: b, killer: a, reason: `Intercepted in ${a.name}'s territory` });
          } else if (bHome && !aHome && a.shieldTimer <= 0) {
            toEliminate.push({ victim: a, killer: b, reason: `Intercepted in ${b.name}'s territory` });
          } else if (!aHome && !bHome) {
            // Only exposed players outside their home border can be eliminated in body collisions
            if (aDash && !bDash && b.shieldTimer <= 0) {
              toEliminate.push({ victim: b, killer: a, reason: `Rammed by dashing ${a.name}` });
            } else if (bDash && !aDash && a.shieldTimer <= 0) {
              toEliminate.push({ victim: a, killer: b, reason: `Rammed by dashing ${b.name}` });
            } else {
              const d = Math.max(0.001, Math.sqrt(dSq));
              const nx = (b.x - a.x) / d;
              const ny = (b.y - a.y) / d;
              const aTowardB = Math.cos(a.angle) * nx + Math.sin(a.angle) * ny;
              const bTowardA = Math.cos(b.angle) * -nx + Math.sin(b.angle) * -ny;
              if (aTowardB > 0.35 && bTowardA < 0.25 && b.shieldTimer <= 0) {
                toEliminate.push({ victim: b, killer: a, reason: `Ambushed by ${a.name}` });
              } else if (bTowardA > 0.35 && aTowardB < 0.25 && a.shieldTimer <= 0) {
                toEliminate.push({ victim: a, killer: b, reason: `Ambushed by ${b.name}` });
              }
            }
          }
        }
      }
    }

    const eliminatedIds = new Set<string>();
    for (const item of toEliminate) {
      if (eliminatedIds.has(item.victim.id)) continue;
      if (!item.victim.alive) continue;
      if (this.isHomeSafe(item.victim)) continue;
      if (item.victim.spawnShield > 0 && item.killer && !item.victim.wasOutside) continue;
      eliminatedIds.add(item.victim.id);
      this.eliminatePlayer(item.victim, item.killer, item.reason);
    }
  }

  private eliminatePlayer(
    victim: InternalPlayer,
    killer: InternalPlayer | null,
    reason: string
  ) {
    if (!victim.alive) return;
    victim.alive = false;
    victim.deathReason = reason;
    victim.respawnTimer = 2.6;

    const deathX = victim.x;
    const deathY = victim.y;
    let claimedCells = 0;

    if (killer && killer.id !== victim.id && killer.alive) {
      claimedCells = this.transferPlayerTerritory(victim, killer);
      killer.kills += 1;
      killer.score += 300 + claimedCells * 5;
      killer.capturedTrophies.push(victim.skinId);
      if (killer.capturedTrophies.length > 14) {
        killer.capturedTrophies.shift();
      }
    } else {
      this.clearPlayerTerritoryAndTrail(victim);
    }

    const pctGained = (claimedCells / this.playableCells) * 100;

    this.pendingEvents.push({
      id: `kill_${this.tickCount}_${victim.numId}`,
      type: 'kill',
      actorName: killer ? killer.name : victim.name,
      actorSkinId: killer ? killer.skinId : victim.skinId,
      targetName: killer ? victim.name : undefined,
      targetSkinId: killer ? victim.skinId : undefined,
      cellsClaimed: claimedCells,
      pctGained,
      x: deathX,
      y: deathY,
      timestamp: Date.now(),
    });

    this.recomputeCounts();
  }

  private recomputeCounts(conqueror?: InternalPlayer) {
    const counts = new Map<number, number>();
    let totalOwned = 0;
    for (let i = 0; i < this.totalCells; i++) {
      const owner = this.territory[i];
      if (owner > 0) {
        counts.set(owner, (counts.get(owner) || 0) + 1);
        totalOwned++;
      }
    }

    let dominantPlayer: InternalPlayer | null = null;
    for (const p of this.players.values()) {
      const c = counts.get(p.numId) || 0;
      p.territoryCells = c;
      p.territoryPct = (c / this.playableCells) * 100;
      if (p.territoryPct > p.peakPct) {
        p.peakPct = p.territoryPct;
      }

      if (p.alive && c === 0 && conqueror && conqueror.id !== p.id) {
        this.eliminatePlayer(p, conqueror, `Territory conquered by ${conqueror.name}`);
      }

      if (p.alive && !dominantPlayer) {
        const otherOwned = totalOwned - c;
        if (p.territoryPct >= 92.0 || (p.territoryPct >= 88.0 && otherOwned === 0)) {
          dominantPlayer = p;
        }
      }
    }

    // Smart Arena Sweep: automatically absorb tiny leftover boundary corners/slivers
    // once a player reaches 92%+ (or 88%+ uncontested) so they win cleanly at 100.0%
    if (dominantPlayer && dominantPlayer.territoryPct < 99.95) {
      let swept = 0;
      for (let i = 0; i < this.totalCells; i++) {
        const val = this.territory[i];
        if (val !== VOID_CELL && val !== dominantPlayer.numId) {
          this.territory[i] = dominantPlayer.numId;
          this.pendingDeltas.push(i, dominantPlayer.numId);
          swept++;
        }
      }
      if (swept > 0) {
        for (const other of this.players.values()) {
          if (other.id !== dominantPlayer.id) {
            other.territoryCells = 0;
            other.territoryPct = 0;
            if (other.alive) {
              other.alive = false;
              other.deathReason = `Arena conquered by ${dominantPlayer.name}`;
            }
          }
        }
        dominantPlayer.territoryCells = this.playableCells;
        dominantPlayer.territoryPct = 100;
        dominantPlayer.peakPct = 100;
        dominantPlayer.score += swept * 4;
        this.pendingEvents.push({
          id: `vic_${this.tickCount}_${dominantPlayer.numId}`,
          type: 'victory',
          actorName: dominantPlayer.name,
          actorSkinId: dominantPlayer.skinId,
          cellsClaimed: swept,
          pctGained: 100,
          x: dominantPlayer.x,
          y: dominantPlayer.y,
          timestamp: Date.now(),
        });
      }
    }
  }

  private isVoidAhead(bot: InternalPlayer, angle: number, lookAheadDist: number): boolean {
    const steps = 4;
    for (let i = 1; i <= steps; i++) {
      const d = (lookAheadDist * i) / steps;
      const gx = Math.floor((bot.x + Math.cos(angle) * d) / this.cellSize);
      const gy = Math.floor((bot.y + Math.sin(angle) * d) / this.cellSize);
      if (!this.isCellPlayable(gx, gy)) return true;
    }
    return false;
  }

  private updateBotAi(bot: InternalPlayer, dt: number) {
    bot.aiTimer -= dt;
    bot.boostInput = false;

    // Boundary shape avoidance
    if (this.isVoidAhead(bot, bot.angle, 120)) {
      const toCenter = Math.atan2(this.worldH / 2 - bot.y, this.worldW / 2 - bot.x);
      bot.targetAngle = toCenter;
      return;
    }

    const diffScale =
      this.config.botDifficulty === 'ruthless'
        ? 1.35
        : this.config.botDifficulty === 'casual'
        ? 0.65
        : 1.0;

    let huntTarget: { x: number; y: number; dSq: number } | null = null;
    const huntRadiusSq = 280 * diffScale * (280 * diffScale);
    for (const other of this.players.values()) {
      if (!other.alive || other.id === bot.id || !other.wasOutside || other.trail.length === 0) continue;
      for (let i = 0; i < other.trail.length; i += 2) {
        const pt = other.trail[i];
        const d2 = distSq(bot.x, bot.y, pt.x, pt.y);
        if (d2 < huntRadiusSq && (!huntTarget || d2 < huntTarget.dSq)) {
          huntTarget = { x: pt.x, y: pt.y, dSq: d2 };
        }
      }
    }

    let threatNear = false;
    if (bot.wasOutside && bot.trail.length > 4) {
      for (const other of this.players.values()) {
        if (!other.alive || other.id === bot.id) continue;
        if (distSq(other.x, other.y, bot.x, bot.y) < 300 * 300) {
          threatNear = true;
          break;
        }
      }
    }

    if (bot.wasOutside) {
      bot.aiStepsOutside += dt;
    } else {
      bot.aiStepsOutside = 0;
    }

    // Bots occasionally use their skin power tactically
    if (bot.powerCooldown <= 0 && this.config.botDifficulty !== 'casual') {
      if ((threatNear && bot.wasOutside) || (huntTarget && huntTarget.dSq < 150 * 150)) {
        this.activateSkinPower(bot);
      }
    }

    const maxOutsideTime = this.config.botDifficulty === 'casual' ? 2.1 : 3.0;

    if (bot.wasOutside && (threatNear || bot.aiStepsOutside > maxOutsideTime)) {
      const home = this.findNearestOwnedCell(bot);
      if (home) {
        bot.targetAngle = Math.atan2(home.y - bot.y, home.x - bot.x);
        if (threatNear && bot.boostEnergy > 30) {
          bot.boostInput = true;
        }
        return;
      }
    }

    if (huntTarget && (!bot.wasOutside || bot.aiStepsOutside < 1.5)) {
      bot.targetAngle = Math.atan2(huntTarget.y - bot.y, huntTarget.x - bot.x);
      if (huntTarget.dSq < 190 * 190 && bot.boostEnergy > 40 && this.config.botDifficulty !== 'casual') {
        bot.boostInput = true;
      }
      return;
    }

    if (bot.aiTimer <= 0) {
      bot.aiTimer = 0.45 + Math.random() * 0.7;
      if (Math.random() < 0.25) {
        bot.aiTurnDir *= -1;
      }
      const turnAmt = bot.wasOutside ? 0.6 + Math.random() * 0.55 : (Math.random() - 0.5) * 0.9;
      bot.targetAngle = normalizeAngle(bot.angle + bot.aiTurnDir * turnAmt);
    }
  }

  private findNearestOwnedCell(p: InternalPlayer): { x: number; y: number } | null {
    const gx = Math.floor(p.x / this.cellSize);
    const gy = Math.floor(p.y / this.cellSize);
    let bestDist = Infinity;
    let bestX = -1;
    let bestY = -1;
    const radius = 38;

    for (let dy = -radius; dy <= radius; dy += 2) {
      const cy = gy + dy;
      if (cy < 0 || cy >= this.gridH) continue;
      for (let dx = -radius; dx <= radius; dx += 2) {
        const cx = gx + dx;
        if (cx < 0 || cx >= this.gridW) continue;
        if (this.territory[cy * this.gridW + cx] === p.numId) {
          const d = dx * dx + dy * dy;
          if (d < bestDist) {
            bestDist = d;
            bestX = (cx + 0.5) * this.cellSize;
            bestY = (cy + 0.5) * this.cellSize;
          }
        }
      }
    }
    if (bestX === -1) return null;
    return { x: bestX, y: bestY };
  }

  public getFullStatePayload(): WorldTickPayload {
    this.pendingDeltas = [];
    this.pendingEvents = [];
    return {
      tick: this.tickCount,
      mapId: this.mapId,
      arenaShape: this.arenaShape,
      shapeSeed: this.shapeSeed,
      gridW: this.gridW,
      gridH: this.gridH,
      cellSize: this.cellSize,
      timeLeft: this.timeLeft,
      players: this.getSnapshots(true),
      blastZones: this.blastZones
        .filter((bz) => bz.active)
        .map((bz) => ({ id: bz.id, x: Math.round(bz.x), y: Math.round(bz.y), radius: bz.radius })),
      pickups: this.pickups
        .filter((pk) => pk.active)
        .map((pk) => ({ id: pk.id, kind: pk.kind, x: Math.round(pk.x), y: Math.round(pk.y) })),
      territoryRle: encodeRle(this.territory),
      events: [],
    };
  }

  public getSnapshots(forWire = false): PlayerSnapshot[] {
    const out: PlayerSnapshot[] = [];
    for (const p of this.players.values()) {
      out.push(this.toSnapshot(p, forWire));
    }
    return out;
  }

  private toSnapshot(p: InternalPlayer, forWire = false): PlayerSnapshot {
    return {
      id: p.id,
      numId: p.numId,
      name: p.name,
      countryCode: p.countryCode,
      skinId: p.skinId,
      isBot: p.isBot,
      x: Math.round(p.x * 10) / 10,
      y: Math.round(p.y * 10) / 10,
      angle: Math.round(p.angle * 1000) / 1000,
      alive: p.alive,
      spawnShield: Math.round(p.spawnShield * 10) / 10,
      score: p.score,
      kills: p.kills,
      capturedTrophies: [...p.capturedTrophies],
      territoryCells: p.territoryCells,
      territoryPct: Math.round(p.territoryPct * 100) / 100,
      peakPct: Math.round(p.peakPct * 100) / 100,
      boostEnergy: Math.round(p.boostEnergy),
      isBoosting: p.isBoosting,
      powerId: p.powerId,
      powerCooldown: Math.round(p.powerCooldown * 10) / 10,
      powerMaxCooldown: p.powerMaxCooldown,
      powerActive: Math.round(p.powerActive * 10) / 10,
      hasShield: p.shieldTimer > 0,
      slowedTimer: Math.round(p.slowedTimer * 10) / 10,
      trail: forWire ? simplifyTrailForWire(p.trail) : p.trail,
      deathReason: p.deathReason,
    };
  }
}
