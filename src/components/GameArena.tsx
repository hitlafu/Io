import React, { useEffect, useRef, useState } from 'react';
import {
  Volume2,
  VolumeX,
  Pause,
  Zap,
  RotateCcw,
  Sparkles,
  Shield,
  MessageSquare,
  Mic,
  MicOff,
  X,
  Banknote,
  Crown,
  PauseCircle,
} from 'lucide-react';
import { getCountryByCode } from '../shared/countries';
import { decodeRle, TerritoryEngine } from '../shared/engine';
import { getMapById, VOID_CELL } from '../shared/maps';
import { getSkinById } from '../shared/skins';
import {
  AdminCommandPayload,
  ArenaShape,
  ArenaSize,
  BlastZoneSnapshot,
  BotDifficulty,
  ChatMessage,
  GameEvent,
  GameSettings,
  MapId,
  MatchMode,
  MatchSummary,
  PickupSnapshot,
  PlayerSnapshot,
  RoomInfo,
  SkinPowerId,
  SpeedMode,
  WorldTickPayload,
} from '../shared/types';
import { ArenaRenderer } from '../game/renderer';
import { soundEngine } from '../game/audio';
import { CommsWidget, VoiceControlState } from './CommsWidget';
import { WagerPanel } from './WagerPanel';
import { AdminConsole } from './AdminConsole';

interface GameArenaProps {
  mode: 'solo' | 'multiplayer' | 'demo';
  playerName: string;
  countryCode?: string;
  skinId: string;
  settings: GameSettings;
  // Solo config
  mapId?: MapId;
  arenaShape?: ArenaShape;
  arenaSize?: ArenaSize;
  speedMode?: SpeedMode;
  matchMode?: MatchMode;
  botCount?: number;
  // Multiplayer props
  localPlayerId?: string;
  room?: RoomInfo | null;
  isAdmin?: boolean;
  mpesaFeedback?: { type: 'error' | 'info'; text: string } | null;
  initialWorld?: WorldTickPayload | null;
  latestWorldTickRef?: React.MutableRefObject<WorldTickPayload | null>;
  pendingWorldTicksRef?: React.MutableRefObject<WorldTickPayload[]>;
  onSendInput?: (angle: number | null, boost: boolean, power?: boolean) => void;
  onRequestRespawn?: () => void;
  onAdminCommand?: (cmd: AdminCommandPayload) => void;
  onSetSeatPayment?: (targetPlayerId: string, paid: boolean, amountKes?: number) => void;
  onReviewMpesaClaim?: (claimId: string, decision: 'approve' | 'reject') => void;
  onReviewSideBet?: (betId: string, decision: 'approve' | 'reject') => void;
  onHostSeedStake?: (amountKes?: number) => void;
  onSubmitMpesaClaim?: (phoneNumber: string, txCode: string) => void;
  onTriggerStkPush?: (
    phoneNumber: string,
    purpose: 'seat' | 'side_bet',
    amountKes?: number,
    targetPlayerId?: string
  ) => void;
  onSubmitSideBet?: (
    targetPlayerId: string,
    amountKes: number,
    phoneNumber: string,
    txCode: string
  ) => void;
  pingMs?: number | null;
  chatMessages?: ChatMessage[];
  voice?: VoiceControlState;
  onSendChat?: (text: string) => void;
  onJoinVoice?: () => void;
  onLeaveVoice?: () => void;
  onToggleVoiceMute?: () => void;
  onToggleVoiceDeafen?: () => void;
  onRetryVoicePlayback?: () => void;
  // Callbacks
  paused: boolean;
  onTogglePause: () => void;
  onToggleMute: () => void;
  onMatchEnd: (summary: MatchSummary) => void;
  onExitToMenu?: () => void;
}

interface HudState {
  territoryPct: number;
  peakPct: number;
  score: number;
  kills: number;
  capturedTrophies: string[];
  boostEnergy: number;
  isBoosting: boolean;
  powerId: SkinPowerId;
  powerCooldown: number;
  powerMaxCooldown: number;
  powerActive: number;
  hasShield: boolean;
  slowedTimer: number;
  alive: boolean;
  isSpectating: boolean;
  pausedByAdmin: boolean;
  deathReason?: string;
  timeLeft: number;
  leaderboard: Array<{
    id: string;
    name: string;
    countryCode?: string;
    skinId: string;
    pct: number;
    isLocal: boolean;
  }>;
  toasts: Array<{ id: string; text: string; color: string }>;
}

interface NetSample {
  recvMs: number;
  x: number;
  y: number;
  angle: number;
}

interface InterpPlayer {
  snapshot: PlayerSnapshot;
  samples: NetSample[];
  renderX: number;
  renderY: number;
  renderAngle: number;
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = b - a;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

function normalizeAng(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

export const GameArena: React.FC<GameArenaProps> = ({
  mode,
  playerName,
  countryCode = 'GLOBAL',
  skinId,
  settings,
  mapId = 'ocean',
  arenaShape = 'circle',
  arenaSize = 'standard',
  speedMode = 'normal',
  matchMode = 'endless',
  botCount = 7,
  localPlayerId = 'local_player',
  room = null,
  isAdmin = false,
  mpesaFeedback = null,
  initialWorld,
  latestWorldTickRef,
  pendingWorldTicksRef,
  onSendInput,
  onRequestRespawn,
  onAdminCommand,
  onSetSeatPayment,
  onReviewMpesaClaim,
  onReviewSideBet,
  onHostSeedStake,
  onSubmitMpesaClaim,
  onTriggerStkPush,
  onSubmitSideBet,
  pingMs,
  chatMessages = [],
  voice,
  onSendChat,
  onJoinVoice,
  onLeaveVoice,
  onToggleVoiceMute,
  onToggleVoiceDeafen,
  onRetryVoicePlayback,
  paused,
  onTogglePause,
  onToggleMute,
  onMatchEnd,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const settingsRef = useRef(settings);
  const pausedRef = useRef(paused);
  const pingMsRef = useRef(pingMs ?? 60);

  settingsRef.current = settings;
  pausedRef.current = paused;
  if (typeof pingMs === 'number' && Number.isFinite(pingMs)) {
    pingMsRef.current = pingMs;
  }

  const activeSkin = getSkinById(skinId);

  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [activeDrawer, setActiveDrawer] = useState<'none' | 'comms' | 'wager' | 'admin'>('none');
  const [lastSeenChatCount, setLastSeenChatCount] = useState(chatMessages.length);
  const chatOpen = activeDrawer === 'comms';

  useEffect(() => {
    if (chatOpen) {
      setLastSeenChatCount(chatMessages.length);
    }
  }, [chatOpen, chatMessages.length]);

  const unreadChatCount = chatOpen ? 0 : Math.max(0, chatMessages.length - lastSeenChatCount);
  const [joystickUi, setJoystickUi] = useState<{
    active: boolean;
    engaged: boolean;
    ox: number;
    oy: number;
    tx: number;
    ty: number;
  }>({ active: false, engaged: false, ox: 0, oy: 0, tx: 0, ty: 0 });

  const [hud, setHud] = useState<HudState>({
    territoryPct: 0,
    peakPct: 0,
    score: 0,
    kills: 0,
    capturedTrophies: [],
    boostEnergy: 100,
    isBoosting: false,
    powerId: activeSkin.powerId,
    powerCooldown: 0,
    powerMaxCooldown: activeSkin.powerCooldown,
    powerActive: 0,
    hasShield: false,
    slowedTimer: 0,
    alive: true,
    isSpectating: false,
    pausedByAdmin: false,
    timeLeft: -1,
    leaderboard: [],
    toasts: [],
  });

  const inputRef = useRef({
    keys: new Set<string>(),
    pointerActive: false,
    pointerAngle: 0,
    lastSource: 'none' as 'none' | 'keyboard' | 'pointer' | 'joystick',
    boostHeld: false,
    touchBoost: false,
    powerTriggerPending: false,
    lastTapEndMs: 0,
    tapStartMs: 0,
    tapStartX: 0,
    tapStartY: 0,
    lastClickMs: 0,
    lastTouchMs: 0,
    lastKeyMs: 0,
    joystickId: null as number | null,
    joystickOx: 0,
    joystickOy: 0,
    joystickAngle: 0,
    joystickActive: false,
    joystickEngaged: false,
    lastMouseX: 0,
    lastMouseY: 0,
  });

  useEffect(() => {
    const coarse = window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window;
    setIsTouchDevice(Boolean(coarse));
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const renderer = new ArenaRenderer();
    let soloEngine: TerritoryEngine | null = null;
    let soloBlastZones: BlastZoneSnapshot[] = [];
    let soloPickups: PickupSnapshot[] = [];

    let mpTerritory: Int16Array | null = null;
    let mpMapId: MapId = mapId;
    let mpGridW = 160;
    let mpGridH = 160;
    let mpCellSize = 14;
    let mpTimeLeft = -1;
    let mpBlastZones: BlastZoneSnapshot[] = [];
    let mpPickups: PickupSnapshot[] = [];
    let mpPausedByAdmin = false;
    const mpInterp = new Map<string, InterpPlayer>();

    let mpSpeedMode: SpeedMode = speedMode;
    let lastProcessedMpTick = -1;
    let lastTickPerfMs = performance.now();
    let avgTickIntervalMs = 33;
    let tickJitterMs = 8;
    const localPred = {
      initialized: false,
      x: 0,
      y: 0,
      angle: 0,
      wasAlive: false,
    };
    let matchStartMs = performance.now();
    let matchEndedEmitted = false;
    let lastHudSyncMs = 0;
    let lastMinimapMs = 0;
    let lastNetSendMs = 0;
    let lastSentAngle: number | null = null;
    let lastSentBoost = false;
    let wasBoostingLocal = false;
    const seenEventIds = new Set<string>();
    const activeToasts: Array<{ id: string; text: string; color: string; expiresAt: number }> = [];

    if (mode === 'solo' || mode === 'demo') {
      soloEngine = new TerritoryEngine({
        mapId,
        arenaShape,
        arenaSize: mode === 'demo' ? 'compact' : arenaSize,
        speedMode,
        matchMode: mode === 'demo' ? 'endless' : matchMode,
        botDifficulty: settingsRef.current.botDifficulty as BotDifficulty,
        autoRespawnBots: true,
      });

      if (mode === 'solo') {
        soloEngine.addPlayer(localPlayerId, playerName, skinId, false, countryCode);
        soloEngine.addBots(botCount, skinId);
      } else {
        soloEngine.addBots(8);
      }

      const fullInit = soloEngine.getFullStatePayload();
      soloBlastZones = fullInit.blastZones;
      soloPickups = fullInit.pickups;
      const initSnaps = fullInit.players;
      const initSnap = initSnaps.find((p) => p.id === localPlayerId) || initSnaps[0];
      if (initSnap) {
        renderer.camX = initSnap.x;
        renderer.camY = initSnap.y;
      }
      renderer.invalidateTerritoryLayer();
      renderer.updateTerritoryRegion(
        soloEngine.territory,
        soloEngine.gridW,
        soloEngine.gridH,
        soloEngine.cellSize,
        initSnaps,
        soloEngine.mapId,
        settingsRef.current.graphicsQuality
      );
    } else if (mode === 'multiplayer' && initialWorld) {
      mpMapId = initialWorld.mapId || 'ocean';
      mpGridW = initialWorld.gridW;
      mpGridH = initialWorld.gridH;
      mpCellSize = initialWorld.cellSize;
      mpTimeLeft = initialWorld.timeLeft;
      mpBlastZones = initialWorld.blastZones || [];
      mpPickups = initialWorld.pickups || [];
      mpTerritory = new Int16Array(mpGridW * mpGridH);
      if (initialWorld.territoryRle) {
        decodeRle(initialWorld.territoryRle, mpTerritory);
      }
      const initNow = performance.now();
      for (const p of initialWorld.players) {
        mpInterp.set(p.id, {
          snapshot: p,
          samples: [{ recvMs: initNow, x: p.x, y: p.y, angle: p.angle }],
          renderX: p.x,
          renderY: p.y,
          renderAngle: p.angle,
        });
        if (p.id === localPlayerId) {
          renderer.camX = p.x;
          renderer.camY = p.y;
          localPred.initialized = true;
          localPred.x = p.x;
          localPred.y = p.y;
          localPred.angle = p.angle;
          localPred.wasAlive = p.alive;
        }
      }
      lastProcessedMpTick = initialWorld.tick;
      renderer.invalidateTerritoryLayer();
      renderer.updateTerritoryRegion(
        mpTerritory,
        mpGridW,
        mpGridH,
        mpCellSize,
        initialWorld.players,
        mpMapId,
        settingsRef.current.graphicsQuality
      );
    }

    const resizeCanvas = () => {
      const coarsePointer = window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window;
      const maxDpr = settingsRef.current.graphicsQuality === 'high' ? (coarsePointer ? 1.5 : 2) : 1.2;
      const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
      const w = window.innerWidth;
      const h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);
    window.addEventListener('orientationchange', resizeCanvas);

    let prevGpPower = false;
    let prevGpPause = false;

    const onKeyDown = (e: KeyboardEvent) => {
      if (mode === 'demo') return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const key = e.key.toLowerCase();
      if (key === 'escape' || key === 'p') {
        e.preventDefault();
        onTogglePause();
        return;
      }
      if (key === ' ' || key === 'shift') {
        inputRef.current.boostHeld = true;
      }
      if (key === 'e') {
        inputRef.current.powerTriggerPending = true;
      }
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) {
        inputRef.current.keys.add(key);
        inputRef.current.lastSource = 'keyboard';
        inputRef.current.lastKeyMs = performance.now();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      inputRef.current.keys.delete(key);
      if (key === ' ' || key === 'shift') {
        inputRef.current.boostHeld = false;
      }
    };

    const onBlur = () => {
      inputRef.current.keys.clear();
      inputRef.current.boostHeld = false;
      inputRef.current.touchBoost = false;
      inputRef.current.joystickActive = false;
      inputRef.current.joystickEngaged = false;
      inputRef.current.joystickId = null;
      setJoystickUi((prev) => (prev.active ? { ...prev, active: false, engaged: false } : prev));
    };

    const onMouseMove = (e: MouseEvent) => {
      if (mode === 'demo' || pausedRef.current) return;
      if (settingsRef.current.controlScheme === 'keyboard') return;
      const now = performance.now();
      // Prevent synthetic mouse events from touchscreens or trackpad jitter during WASD
      if (now - inputRef.current.lastTouchMs < 900) return;
      if (now - inputRef.current.lastKeyMs < 500) return;
      if ((e.target as HTMLElement)?.closest('button')) return;

      const dx = e.clientX - inputRef.current.lastMouseX;
      const dy = e.clientY - inputRef.current.lastMouseY;
      if (dx * dx + dy * dy > 49) {
        inputRef.current.lastMouseX = e.clientX;
        inputRef.current.lastMouseY = e.clientY;
        const cx = window.innerWidth / 2;
        const cy = window.innerHeight / 2;
        inputRef.current.pointerAngle = Math.atan2(e.clientY - cy, e.clientX - cx);
        inputRef.current.pointerActive = true;
        inputRef.current.lastSource = 'pointer';
      }
    };

    const onMouseDown = (e: MouseEvent) => {
      if (mode === 'demo' || pausedRef.current) return;
      const now = performance.now();
      if (now - inputRef.current.lastTouchMs < 900) return;
      if ((e.target as HTMLElement)?.tagName === 'CANVAS') {
        if (e.button === 0) {
          inputRef.current.boostHeld = true;
          if (now - inputRef.current.lastClickMs < 300) {
            inputRef.current.powerTriggerPending = true;
            inputRef.current.lastClickMs = 0;
          } else {
            inputRef.current.lastClickMs = now;
          }
        } else if (e.button === 2) {
          inputRef.current.powerTriggerPending = true;
        }
      }
    };

    const onMouseUp = () => {
      inputRef.current.boostHeld = false;
    };

    const onContextMenu = (e: MouseEvent) => {
      if (mode !== 'demo' && (e.target as HTMLElement)?.tagName === 'CANVAS') {
        e.preventDefault();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('contextmenu', onContextMenu);

    const handleEvents = (events: GameEvent[], isDemo: boolean) => {
      for (const ev of events) {
        if (seenEventIds.has(ev.id)) continue;
        seenEventIds.add(ev.id);
        if (seenEventIds.size > 200) {
          const first = seenEventIds.values().next().value;
          if (first) seenEventIds.delete(first);
        }

        const skin = getSkinById(ev.actorSkinId);

        if (ev.type === 'explosion') {
          if (ev.x !== undefined && ev.y !== undefined) {
            const rad = ev.radius || 165;
            renderer.spawnBurst(ev.x, ev.y, '#F97316', 44, 380);
            renderer.spawnBurst(ev.x, ev.y, skin.fill, 24, 300);
            renderer.spawnShockwave(ev.x, ev.y, '#F97316', rad);
            renderer.spawnShockwave(ev.x, ev.y, skin.accent, rad * 0.65);
          }
          if (!isDemo) {
            soundEngine.playExplosion();
            renderer.triggerShake(13, 0.36);
            renderer.triggerHitstop(0.045);
            if (ev.x !== undefined && ev.y !== undefined) {
              const pctText = ev.pctGained && ev.pctGained > 0 ? ` +${ev.pctGained.toFixed(1)}%` : '';
              renderer.spawnPopup(ev.x, ev.y - 24, `BLAST!${pctText}`, '#F97316');
            }
            activeToasts.push({
              id: ev.id,
              text: `${ev.actorName} triggered a Blast Explosion!`,
              color: '#F97316',
              expiresAt: performance.now() + 2600,
            });
          }
        } else if (ev.type === 'power') {
          if (ev.x !== undefined && ev.y !== undefined) {
            renderer.spawnShockwave(ev.x, ev.y, skin.fill, 105);
            renderer.spawnBurst(ev.x, ev.y, skin.accent, 18, 220);
          }
          if (!isDemo && ev.actorName === playerName && ev.powerId) {
            soundEngine.playPower(ev.powerId);
            if (ev.x !== undefined && ev.y !== undefined) {
              renderer.spawnPopup(ev.x, ev.y - 24, skin.powerName, skin.accent);
            }
          }
        } else if (ev.type === 'pickup') {
          if (ev.x !== undefined && ev.y !== undefined) {
            renderer.spawnBurst(ev.x, ev.y, '#38BDF8', 18, 200);
          }
          if (!isDemo && ev.actorName === playerName) {
            soundEngine.playBoost();
            if (ev.x !== undefined && ev.y !== undefined) {
              renderer.spawnPopup(
                ev.x,
                ev.y - 22,
                ev.powerId === 'phase_shield' ? 'SHIELD!' : 'OVERDRIVE!',
                '#38BDF8'
              );
            }
          }
        } else if (ev.type === 'kill') {
          if (ev.x !== undefined && ev.y !== undefined) {
            renderer.spawnBurst(ev.x, ev.y, skin.fill, 28, 320);
            renderer.spawnShockwave(ev.x, ev.y, skin.fill, 95);
          }
          if (!isDemo) {
            const isLocalKill = ev.actorName === playerName && ev.targetName;
            const isLocalDeath =
              ev.targetName === playerName || (!ev.targetName && ev.actorName === playerName);
            if (isLocalKill) {
              soundEngine.playKill();
              renderer.triggerHitstop(0.045);
              renderer.triggerShake(7, 0.22);
              const claimedLabel =
                ev.pctGained && ev.pctGained >= 0.1
                  ? ` +${ev.pctGained.toFixed(1)}% CLAIMED`
                  : ' +300';
              if (ev.x !== undefined && ev.y !== undefined) {
                renderer.spawnPopup(ev.x, ev.y - 18, `CUT ${ev.targetName}!${claimedLabel}`, skin.fill);
              }
              activeToasts.push({
                id: ev.id,
                text: `Cut ${ev.targetName} & claimed${
                  ev.pctGained ? ` +${ev.pctGained.toFixed(1)}%` : ' territory'
                }`,
                color: skin.fill,
                expiresAt: performance.now() + 2800,
              });
            } else if (isLocalDeath) {
              soundEngine.playDeath();
              renderer.triggerHitstop(0.055);
              renderer.triggerShake(12, 0.35);
            } else if (ev.targetName) {
              activeToasts.push({
                id: ev.id,
                text: `${ev.actorName} absorbed ${ev.targetName}`,
                color: skin.fill,
                expiresAt: performance.now() + 2200,
              });
            }
          }
        } else if (ev.type === 'claim') {
          if (ev.x !== undefined && ev.y !== undefined) {
            renderer.spawnShockwave(ev.x, ev.y, skin.fill, 115);
            renderer.spawnBurst(ev.x, ev.y, skin.accent, 14, 180);
          }
          if (!isDemo && ev.actorName === playerName) {
            soundEngine.playClaim(ev.cellsClaimed || 20);
            if (ev.x !== undefined && ev.y !== undefined && ev.pctGained) {
              renderer.spawnPopup(ev.x, ev.y - 20, `+${ev.pctGained.toFixed(1)}%`, skin.fill);
            }
          }
        }
      }
    };

    const drawMinimap = (
      territory: Int16Array,
      gridW: number,
      gridH: number,
      cellSize: number,
      players: PlayerSnapshot[],
      blastZones: BlastZoneSnapshot[],
      activeMapId: MapId
    ) => {
      const mm = minimapRef.current;
      if (!mm) return;
      const mctx = mm.getContext('2d');
      if (!mctx) return;
      const size = mm.width;
      const mapDef = getMapById(activeMapId);
      const isDark = settingsRef.current.arenaTheme === 'dark' || Boolean(mapDef.isDarkDefault);

      mctx.clearRect(0, 0, size, size);
      mctx.fillStyle = isDark ? 'rgba(15, 23, 42, 0.9)' : 'rgba(255, 255, 255, 0.92)';
      mctx.fillRect(0, 0, size, size);

      const tc = renderer.getTerritoryCanvas();
      if (tc) {
        mctx.drawImage(tc, 0, 0, size, size);
      } else {
        const skinMap = new Map<number, string>();
        for (const p of players) {
          skinMap.set(p.numId, getSkinById(p.skinId).fill);
        }
        const step = Math.max(3, Math.floor(gridW / 40));
        const scale = size / gridW;
        for (let gy = 0; gy < gridH; gy += step) {
          for (let gx = 0; gx < gridW; gx += step) {
            const owner = territory[gy * gridW + gx];
            if (owner === VOID_CELL) {
              mctx.fillStyle = isDark ? 'rgba(2, 6, 23, 0.65)' : 'rgba(148, 163, 184, 0.35)';
              mctx.fillRect(gx * scale, gy * scale, step * scale + 0.5, step * scale + 0.5);
            } else if (owner > 0) {
              const col = skinMap.get(owner);
              if (col) {
                mctx.fillStyle = col;
                mctx.fillRect(gx * scale, gy * scale, step * scale + 0.5, step * scale + 0.5);
              }
            }
          }
        }
      }

      const worldW = gridW * cellSize;
      for (const bz of blastZones) {
        const bx = (bz.x / worldW) * size;
        const by = (bz.y / worldW) * size;
        mctx.fillStyle = '#F97316';
        mctx.beginPath();
        mctx.arc(bx, by, 2.4, 0, Math.PI * 2);
        mctx.fill();
      }

      for (const p of players) {
        if (!p.alive) continue;
        const px = (p.x / worldW) * size;
        const py = (p.y / worldW) * size;
        const isLocal = p.id === localPlayerId;
        mctx.fillStyle = isLocal ? '#FFFFFF' : getSkinById(p.skinId).fill;
        mctx.beginPath();
        mctx.arc(px, py, isLocal ? 4 : 2.5, 0, Math.PI * 2);
        mctx.fill();
        if (isLocal) {
          mctx.strokeStyle = '#0F172A';
          mctx.lineWidth = 1.5;
          mctx.stroke();
        }
      }
    };

    let rafId = 0;
    let prevMs = performance.now();

    const applyMpTickBatch = (ticks: WorldTickPayload[], frameNowMs: number) => {
      if (!mpTerritory || ticks.length === 0) return;
      const mergedDeltas: number[] = [];
      let fullInvalidated = false;
      let latestApplied: WorldTickPayload | null = null;

      for (const netTick of ticks) {
        if (netTick.tick < lastProcessedMpTick) continue;
        if (netTick.tick === lastProcessedMpTick && !netTick.pausedByAdmin) continue;
        const deltaMs = frameNowMs - lastTickPerfMs;
        if (deltaMs > 5 && deltaMs < 180) {
          avgTickIntervalMs = avgTickIntervalMs * 0.85 + deltaMs * 0.15;
          const jitter = Math.abs(deltaMs - avgTickIntervalMs);
          tickJitterMs = tickJitterMs * 0.85 + jitter * 0.15;
        }
        lastProcessedMpTick = netTick.tick;
        lastTickPerfMs = frameNowMs;
        latestApplied = netTick;

        mpTimeLeft = netTick.timeLeft;
        mpMapId = netTick.mapId || mpMapId;
        if (netTick.speedMode) mpSpeedMode = netTick.speedMode;
        mpBlastZones = netTick.blastZones || [];
        mpPickups = netTick.pickups || [];
        mpPausedByAdmin = Boolean(netTick.pausedByAdmin);

        if (netTick.territoryRle) {
          decodeRle(netTick.territoryRle, mpTerritory);
          renderer.invalidateTerritoryLayer();
          fullInvalidated = true;
          mergedDeltas.length = 0;
        }
        if (netTick.territoryDeltas && netTick.territoryDeltas.length > 0) {
          for (let i = 0; i < netTick.territoryDeltas.length; i += 2) {
            const idx = netTick.territoryDeltas[i];
            const val = netTick.territoryDeltas[i + 1];
            if (idx >= 0 && idx < mpTerritory.length) {
              mpTerritory[idx] = val;
              if (!fullInvalidated) {
                mergedDeltas.push(idx, val);
              }
            }
          }
        }
        handleEvents(netTick.events, false);
      }

      if (!latestApplied) return;

      if (fullInvalidated) {
        renderer.updateTerritoryRegion(
          mpTerritory,
          mpGridW,
          mpGridH,
          mpCellSize,
          latestApplied.players,
          mpMapId,
          settingsRef.current.graphicsQuality
        );
      } else if (mergedDeltas.length > 0) {
        renderer.updateTerritoryRegion(
          mpTerritory,
          mpGridW,
          mpGridH,
          mpCellSize,
          latestApplied.players,
          mpMapId,
          settingsRef.current.graphicsQuality,
          mergedDeltas
        );
      }

      const seenIds = new Set<string>();
      for (const p of latestApplied.players) {
        seenIds.add(p.id);
        const sample: NetSample = { recvMs: frameNowMs, x: p.x, y: p.y, angle: p.angle };
        const existing = mpInterp.get(p.id);
        if (existing) {
          existing.snapshot = p;
          const prevSample = existing.samples[existing.samples.length - 1];
          if (
            !prevSample ||
            Math.hypot(p.x - prevSample.x, p.y - prevSample.y) > 150
          ) {
            existing.samples = [sample];
            existing.renderX = p.x;
            existing.renderY = p.y;
            existing.renderAngle = p.angle;
          } else {
            existing.samples.push(sample);
            if (existing.samples.length > 8) {
              existing.samples.shift();
            }
          }
        } else {
          mpInterp.set(p.id, {
            snapshot: p,
            samples: [sample],
            renderX: p.x,
            renderY: p.y,
            renderAngle: p.angle,
          });
        }
      }
      for (const key of mpInterp.keys()) {
        if (!seenIds.has(key)) mpInterp.delete(key);
      }
    };

    const frame = (nowMs: number) => {
      rafId = requestAnimationFrame(frame);
      const rawDt = (nowMs - prevMs) / 1000;
      prevMs = nowMs;
      const dt = Math.min(rawDt, 0.05);

      if (mode === 'multiplayer' && mpTerritory) {
        if (pendingWorldTicksRef && pendingWorldTicksRef.current.length > 0) {
          const queued = pendingWorldTicksRef.current.splice(0);
          applyMpTickBatch(queued, nowMs);
        } else if (latestWorldTickRef?.current) {
          applyMpTickBatch([latestWorldTickRef.current], nowMs);
        }
      }

      if (renderer.hitstopTimer > 0) {
        renderer.hitstopTimer = Math.max(0, renderer.hitstopTimer - dt);
        renderer.updateEffects(dt * 0.25);
        return;
      }

      let desiredAngle: number | null = null;
      let gamepadBoost = false;
      const inp = inputRef.current;

      // Poll connected gamepads / controllers (Xbox, PlayStation, handhelds)
      if (mode !== 'demo' && typeof navigator !== 'undefined' && navigator.getGamepads) {
        const pads = navigator.getGamepads();
        const gp = pads?.[0];
        if (gp && gp.connected) {
          const axX = gp.axes[0] || 0;
          const axY = gp.axes[1] || 0;
          const dpadX = (gp.buttons[15]?.pressed ? 1 : 0) - (gp.buttons[14]?.pressed ? 1 : 0);
          const dpadY = (gp.buttons[13]?.pressed ? 1 : 0) - (gp.buttons[12]?.pressed ? 1 : 0);
          if (Math.hypot(axX, axY) > 0.25) {
            desiredAngle = Math.atan2(axY, axX);
          } else if (dpadX !== 0 || dpadY !== 0) {
            desiredAngle = Math.atan2(dpadY, dpadX);
          }
          if (gp.buttons[0]?.pressed || gp.buttons[7]?.pressed) {
            gamepadBoost = true;
          }
          const gpPow = Boolean(gp.buttons[2]?.pressed || gp.buttons[1]?.pressed || gp.buttons[4]?.pressed);
          if (gpPow && !prevGpPower) {
            inp.powerTriggerPending = true;
          }
          prevGpPower = gpPow;
          const gpPause = Boolean(gp.buttons[9]?.pressed);
          if (gpPause && !prevGpPause) {
            onTogglePause();
          }
          prevGpPause = gpPause;
        }
      }

      if (desiredAngle === null) {
        if (inp.joystickActive && inp.joystickEngaged) {
          desiredAngle = inp.joystickAngle;
        } else if (inp.lastSource === 'keyboard' && settingsRef.current.controlScheme !== 'pointer') {
          let kx = 0;
          let ky = 0;
          if (inp.keys.has('w') || inp.keys.has('arrowup')) ky -= 1;
          if (inp.keys.has('s') || inp.keys.has('arrowdown')) ky += 1;
          if (inp.keys.has('a') || inp.keys.has('arrowleft')) kx -= 1;
          if (inp.keys.has('d') || inp.keys.has('arrowright')) kx += 1;
          if (kx !== 0 || ky !== 0) {
            desiredAngle = Math.atan2(ky, kx);
          }
        } else if (
          inp.lastSource === 'pointer' &&
          inp.pointerActive &&
          settingsRef.current.controlScheme !== 'keyboard'
        ) {
          desiredAngle = inp.pointerAngle;
        }
      }

      const boostActive = inp.boostHeld || inp.touchBoost || gamepadBoost;

      let renderPlayers: PlayerSnapshot[] = [];
      let activeTerritory: Int16Array | null = null;
      let activeBlastZones: BlastZoneSnapshot[] = [];
      let activePickups: PickupSnapshot[] = [];
      let activeMapId: MapId = mapId;
      let activeGridW = mpGridW;
      let activeGridH = mpGridH;
      let activeCellSize = mpCellSize;
      let activeTimeLeft = -1;
      let camTargetX = renderer.camX;
      let camTargetY = renderer.camY;

      if ((mode === 'solo' || mode === 'demo') && soloEngine) {
        activeMapId = soloEngine.mapId;
        if (!pausedRef.current) {
          const triggerPower = inp.powerTriggerPending;
          inp.powerTriggerPending = false;

          if (mode === 'solo') {
            soloEngine.setPlayerInput(localPlayerId, desiredAngle, boostActive, triggerPower);
          }

          const tickData = soloEngine.step(dt);
          handleEvents(tickData.events, mode === 'demo');
          activeTimeLeft = tickData.timeLeft;
          renderPlayers = tickData.players;
          soloBlastZones = tickData.blastZones;
          soloPickups = tickData.pickups;
          if (tickData.territoryDeltas && tickData.territoryDeltas.length > 0) {
            renderer.updateTerritoryRegion(
              soloEngine.territory,
              soloEngine.gridW,
              soloEngine.gridH,
              soloEngine.cellSize,
              renderPlayers,
              soloEngine.mapId,
              settingsRef.current.graphicsQuality,
              tickData.territoryDeltas
            );
          }
        } else {
          renderPlayers = soloEngine.getSnapshots();
          activeTimeLeft = soloEngine.getTimeLeft();
        }

        activeTerritory = soloEngine.territory;
        activeBlastZones = soloBlastZones;
        activePickups = soloPickups;
        activeGridW = soloEngine.gridW;
        activeGridH = soloEngine.gridH;
        activeCellSize = soloEngine.cellSize;

        if (mode === 'demo') {
          const leader = renderPlayers.find((p) => p.alive);
          if (leader) {
            camTargetX = leader.x;
            camTargetY = leader.y;
          }
        } else {
          const local = renderPlayers.find((p) => p.id === localPlayerId);
          if (local) {
            camTargetX = local.x;
            camTargetY = local.y;

            if (local.isBoosting && !wasBoostingLocal) {
              soundEngine.playBoost();
            }
            wasBoostingLocal = local.isBoosting;

            if (!matchEndedEmitted) {
              const timedDone = matchMode === 'timed' && activeTimeLeft <= 0;
              const conqueredAll = local.territoryPct >= 98.5;
              if (!local.alive || timedDone || conqueredAll) {
                matchEndedEmitted = true;
                const sorted = [...renderPlayers].sort((a, b) => b.territoryPct - a.territoryPct);
                const topWinner = sorted[0];
                const won = conqueredAll || (timedDone && topWinner?.id === localPlayerId);
                if (won) {
                  soundEngine.playVictory();
                  renderer.spawnBurst(local.x, local.y, '#F59E0B', 42, 340);
                  renderer.spawnShockwave(local.x, local.y, '#F59E0B', 160);
                }
                setTimeout(() => {
                  onMatchEnd({
                    mode: 'solo',
                    won,
                    reason: conqueredAll
                      ? 'Total Arena Domination!'
                      : timedDone
                      ? won
                        ? 'Time Up — 1st Place Victory!'
                        : 'Time Up — Match Complete'
                      : local.deathReason || 'Eliminated',
                    score: local.score,
                    peakPct: local.peakPct,
                    finalPct: local.territoryPct,
                    kills: local.kills,
                    survivalSeconds: Math.round((performance.now() - matchStartMs) / 1000),
                    playerName,
                    countryCode,
                    skinId,
                    winnerName: topWinner?.name,
                    winnerSkinId: topWinner?.skinId,
                    winnerCountryCode: topWinner?.countryCode,
                    mapId,
                  });
                }, 480);
              }
            }
          }
        }
      } else if (mode === 'multiplayer' && mpTerritory) {
        activeMapId = mpMapId;

        if (onSendInput && !pausedRef.current) {
          const powerPending = inp.powerTriggerPending;
          const canSendNormal = nowMs - lastNetSendMs >= 32;
          if (powerPending || canSendNormal) {
            const angleChanged =
              desiredAngle !== null &&
              (lastSentAngle === null || Math.abs(desiredAngle - lastSentAngle) > 0.02);
            if (
              powerPending ||
              angleChanged ||
              boostActive !== lastSentBoost ||
              nowMs - lastNetSendMs >= 110
            ) {
              lastNetSendMs = nowMs;
              if (desiredAngle !== null) {
                lastSentAngle = desiredAngle;
              }
              lastSentBoost = boostActive;
              inp.powerTriggerPending = false;
              onSendInput(desiredAngle, boostActive, powerPending);
            }
          }
        }

        const baseSpeed = mpSpeedMode === 'turbo' ? 275 : 220;
        const turnSpeed = 9.2;
        const interpDelayMs = Math.max(42, Math.min(110, avgTickIntervalMs + tickJitterMs * 1.5 + 12));
        const renderTimeMs = nowMs - interpDelayMs;
        const halfRttSec = Math.min(0.11, Math.max(0.015, (pingMsRef.current || 60) / 2000));
        const isPlayableWorld = (wx: number, wy: number) => {
          const gx = Math.floor(wx / mpCellSize);
          const gy = Math.floor(wy / mpCellSize);
          if (gx < 1 || gx >= mpGridW - 1 || gy < 1 || gy >= mpGridH - 1) return false;
          return mpTerritory![gy * mpGridW + gx] !== VOID_CELL;
        };

        const computeSpeedMult = (s: PlayerSnapshot, boosting: boolean) => {
          let speedMult = 1;
          if (s.kills >= 2) speedMult *= 1.08;
          if (boosting) speedMult *= 1.45;
          if (s.powerActive > 0) {
            if (s.powerId === 'turbo_dash') speedMult = Math.max(speedMult, 1.88);
            else if (
              s.powerId === 'phase_shield' ||
              s.powerId === 'magnet_claim' ||
              s.powerId === 'frost_freeze'
            ) {
              speedMult = Math.max(speedMult, 1.38);
            }
          }
          if (s.slowedTimer > 0) speedMult *= 0.56;
          return speedMult;
        };

        renderPlayers = [];
        for (const entry of mpInterp.values()) {
          const s = entry.snapshot;

          // Local Player: 0ms Client-Side Prediction + Smooth Authoritative Reconciliation
          if (s.id === localPlayerId) {
            const speedMult = computeSpeedMult(s, s.isBoosting || (boostActive && s.boostEnergy > 4));
            const speed = baseSpeed * speedMult;
            const packetAgeSec = Math.min(0.12, Math.max(0, (nowMs - lastTickPerfMs) / 1000));
            const authLead = s.alive && !mpPausedByAdmin ? speed * Math.min(0.14, packetAgeSec + halfRttSec) : 0;
            const authX = s.x + Math.cos(s.angle) * authLead;
            const authY = s.y + Math.sin(s.angle) * authLead;

            if (!localPred.initialized || (s.alive && !localPred.wasAlive)) {
              localPred.initialized = true;
              localPred.x = authX;
              localPred.y = authY;
              localPred.angle = s.angle;
            }
            localPred.wasAlive = s.alive;

            if (s.alive && !mpPausedByAdmin && !pausedRef.current) {
              if (desiredAngle !== null) {
                const diff = normalizeAng(desiredAngle - localPred.angle);
                const maxTurn = turnSpeed * dt;
                localPred.angle =
                  Math.abs(diff) <= maxTurn
                    ? desiredAngle
                    : normalizeAng(localPred.angle + Math.sign(diff) * maxTurn);
              }
              const stepDist = speed * dt;
              const nx = localPred.x + Math.cos(localPred.angle) * stepDist;
              const ny = localPred.y + Math.sin(localPred.angle) * stepDist;
              if (isPlayableWorld(nx, ny)) {
                localPred.x = nx;
                localPred.y = ny;
              } else if (isPlayableWorld(nx, localPred.y)) {
                localPred.x = nx;
              } else if (isPlayableWorld(localPred.x, ny)) {
                localPred.y = ny;
              }

              const drift = Math.hypot(authX - localPred.x, authY - localPred.y);
              if (drift > 135) {
                localPred.x = authX;
                localPred.y = authY;
                localPred.angle = s.angle;
              } else if (drift > 5) {
                const blend = 1 - Math.exp(-(drift > 45 ? 11 : 5.5) * dt);
                localPred.x += (authX - localPred.x) * blend;
                localPred.y += (authY - localPred.y) * blend;
              }
              if (desiredAngle === null) {
                localPred.angle = lerpAngle(localPred.angle, s.angle, 1 - Math.exp(-8 * dt));
              }
            } else {
              localPred.x = s.x;
              localPred.y = s.y;
              localPred.angle = s.angle;
            }

            entry.renderX = localPred.x;
            entry.renderY = localPred.y;
            entry.renderAngle = localPred.angle;
            const predTrail =
              s.alive && s.trail.length > 0
                ? [...s.trail, { x: localPred.x, y: localPred.y }]
                : s.trail;
            renderPlayers.push({
              ...s,
              x: localPred.x,
              y: localPred.y,
              angle: localPred.angle,
              trail: predTrail,
            });
            continue;
          }

          // Remote Players: Smooth Timestamped Snapshot Interpolation Buffer
          const samples = entry.samples;
          let targetX = s.x;
          let targetY = s.y;
          let targetAng = s.angle;

          if (samples.length >= 2) {
            if (renderTimeMs <= samples[0].recvMs) {
              targetX = samples[0].x;
              targetY = samples[0].y;
              targetAng = samples[0].angle;
            } else if (renderTimeMs >= samples[samples.length - 1].recvMs) {
              const last = samples[samples.length - 1];
              const extrapSec = s.alive && !mpPausedByAdmin
                ? Math.min(0.045, (renderTimeMs - last.recvMs) / 1000)
                : 0;
              const speed = baseSpeed * computeSpeedMult(s, s.isBoosting);
              targetX = last.x + Math.cos(last.angle) * speed * extrapSec;
              targetY = last.y + Math.sin(last.angle) * speed * extrapSec;
              targetAng = last.angle;
            } else {
              for (let i = 0; i < samples.length - 1; i++) {
                const a = samples[i];
                const b = samples[i + 1];
                if (renderTimeMs >= a.recvMs && renderTimeMs <= b.recvMs) {
                  const span = Math.max(1, b.recvMs - a.recvMs);
                  const t = (renderTimeMs - a.recvMs) / span;
                  targetX = a.x + (b.x - a.x) * t;
                  targetY = a.y + (b.y - a.y) * t;
                  targetAng = lerpAngle(a.angle, b.angle, t);
                  break;
                }
              }
            }
          }

          if (Math.hypot(targetX - entry.renderX, targetY - entry.renderY) > 150) {
            entry.renderX = targetX;
            entry.renderY = targetY;
            entry.renderAngle = targetAng;
          } else {
            const smooth = 1 - Math.exp(-26 * dt);
            entry.renderX += (targetX - entry.renderX) * smooth;
            entry.renderY += (targetY - entry.renderY) * smooth;
            entry.renderAngle = lerpAngle(entry.renderAngle, targetAng, smooth);
          }
          renderPlayers.push({
            ...s,
            x: entry.renderX,
            y: entry.renderY,
            angle: entry.renderAngle,
          });
        }

        activeTerritory = mpTerritory;
        activeBlastZones = mpBlastZones;
        activePickups = mpPickups;
        activeTimeLeft = mpTimeLeft;
        const local = renderPlayers.find((p) => p.id === localPlayerId);
        if (local) {
          camTargetX = local.x;
          camTargetY = local.y;
          if (local.isBoosting && !wasBoostingLocal) {
            soundEngine.playBoost();
          }
          wasBoostingLocal = local.isBoosting;
        } else {
          const follow = renderPlayers.find((p) => p.alive) || renderPlayers[0];
          if (follow) {
            camTargetX = follow.x;
            camTargetY = follow.y;
          } else {
            camTargetX = (activeGridW * activeCellSize) / 2;
            camTargetY = (activeGridH * activeCellSize) / 2;
          }
        }
      }

      renderer.updateEffects(dt);
      if (activeTerritory) {
        renderer.render(
          ctx,
          window.innerWidth,
          window.innerHeight,
          activeTerritory,
          activeGridW,
          activeGridH,
          activeCellSize,
          renderPlayers,
          activeBlastZones,
          activePickups,
          camTargetX,
          camTargetY,
          settingsRef.current.arenaTheme,
          activeMapId,
          settingsRef.current.graphicsQuality,
          settingsRef.current.cameraShake,
          dt,
          mode === 'demo' ? undefined : localPlayerId
        );
      }

      if (mode !== 'demo' && nowMs - lastHudSyncMs >= 100 && activeTerritory) {
        lastHudSyncMs = nowMs;
        if (nowMs - lastMinimapMs >= 160) {
          lastMinimapMs = nowMs;
          drawMinimap(
            activeTerritory,
            activeGridW,
            activeGridH,
            activeCellSize,
            renderPlayers,
            activeBlastZones,
            activeMapId
          );
        }

        const local = renderPlayers.find((p) => p.id === localPlayerId);
        const sortedLb = [...renderPlayers]
          .filter((p) => p.alive || p.territoryCells > 0)
          .sort((a, b) => b.territoryPct - a.territoryPct)
          .slice(0, 5)
          .map((p) => ({
            id: p.id,
            name: p.name,
            countryCode: p.countryCode,
            skinId: p.skinId,
            pct: p.territoryPct,
            isLocal: p.id === localPlayerId,
          }));

        const validToasts = activeToasts.filter((t) => t.expiresAt > nowMs).slice(-3);

        if (local) {
          setHud({
            territoryPct: local.territoryPct,
            peakPct: local.peakPct,
            score: local.score,
            kills: local.kills,
            capturedTrophies: local.capturedTrophies || [],
            boostEnergy: local.boostEnergy,
            isBoosting: local.isBoosting,
            powerId: local.powerId,
            powerCooldown: local.powerCooldown,
            powerMaxCooldown: local.powerMaxCooldown,
            powerActive: local.powerActive,
            hasShield: local.hasShield,
            slowedTimer: local.slowedTimer,
            alive: local.alive,
            isSpectating: false,
            pausedByAdmin: mpPausedByAdmin,
            deathReason: local.deathReason,
            timeLeft: activeTimeLeft,
            leaderboard: sortedLb,
            toasts: validToasts.map((t) => ({ id: t.id, text: t.text, color: t.color })),
          });
        } else if (mode === 'multiplayer') {
          setHud((prev) => ({
            ...prev,
            alive: false,
            isSpectating: true,
            pausedByAdmin: mpPausedByAdmin,
            timeLeft: activeTimeLeft,
            leaderboard: sortedLb,
            toasts: validToasts.map((t) => ({ id: t.id, text: t.text, color: t.color })),
          }));
        }
      }
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resizeCanvas);
      window.removeEventListener('orientationchange', resizeCanvas);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('contextmenu', onContextMenu);
    };
  }, [
    mode,
    mapId,
    arenaShape,
    arenaSize,
    speedMode,
    matchMode,
    botCount,
    localPlayerId,
    playerName,
    countryCode,
    skinId,
    initialWorld,
  ]);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (mode === 'demo' || paused) return;
    if ((e.target as HTMLElement).closest('button')) return;

    const now = performance.now();
    inputRef.current.lastTouchMs = now;

    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (inputRef.current.joystickId === null) {
        inputRef.current.joystickId = t.identifier;
        inputRef.current.joystickOx = t.clientX;
        inputRef.current.joystickOy = t.clientY;
        inputRef.current.joystickActive = true;
        inputRef.current.joystickEngaged = false;
        inputRef.current.tapStartMs = now;
        inputRef.current.tapStartX = t.clientX;
        inputRef.current.tapStartY = t.clientY;
        inputRef.current.lastSource = 'joystick';
        setJoystickUi({
          active: true,
          engaged: false,
          ox: t.clientX,
          oy: t.clientY,
          tx: t.clientX,
          ty: t.clientY,
        });
      }
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (inputRef.current.joystickId === null) return;
    inputRef.current.lastTouchMs = performance.now();

    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === inputRef.current.joystickId) {
        const dx = t.clientX - inputRef.current.joystickOx;
        const dy = t.clientY - inputRef.current.joystickOy;
        const dist = Math.hypot(dx, dy);

        // Only alter heading once finger intentionally drags past 10px deadzone
        if (dist > 10) {
          inputRef.current.joystickEngaged = true;
          inputRef.current.joystickAngle = Math.atan2(dy, dx);
        }

        const maxR = 44;
        const clamped = Math.min(dist, maxR);
        const ang = Math.atan2(dy, dx);
        setJoystickUi({
          active: true,
          engaged: inputRef.current.joystickEngaged,
          ox: inputRef.current.joystickOx,
          oy: inputRef.current.joystickOy,
          tx: inputRef.current.joystickOx + Math.cos(ang) * clamped,
          ty: inputRef.current.joystickOy + Math.sin(ang) * clamped,
        });
      }
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const now = performance.now();
    inputRef.current.lastTouchMs = now;

    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === inputRef.current.joystickId) {
        const dragDist = Math.hypot(
          t.clientX - inputRef.current.tapStartX,
          t.clientY - inputRef.current.tapStartY
        );
        const tapDur = now - inputRef.current.tapStartMs;
        if (dragDist < 12 && tapDur < 220) {
          if (now - inputRef.current.lastTapEndMs < 290) {
            inputRef.current.powerTriggerPending = true;
            inputRef.current.lastTapEndMs = 0;
          } else {
            inputRef.current.lastTapEndMs = now;
          }
        }

        inputRef.current.joystickId = null;
        inputRef.current.joystickActive = false;
        inputRef.current.joystickEngaged = false;
        setJoystickUi((prev) => ({ ...prev, active: false, engaged: false }));
      }
    }
  };

  const isDark = settings.arenaTheme === 'dark';

  const formatTime = (sec: number) => {
    if (sec < 0) return '';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const powerReady = hud.powerCooldown <= 0;

  return (
    <div
      className="touch-arena relative h-dvh w-full overflow-hidden select-none"
      onTouchStart={(e) => {
        if ((e.target as HTMLElement).closest('[data-comms-panel="true"]')) return;
        handleTouchStart(e);
      }}
      onTouchMove={(e) => {
        if ((e.target as HTMLElement).closest('[data-comms-panel="true"]')) return;
        handleTouchMove(e);
      }}
      onTouchEnd={(e) => {
        if ((e.target as HTMLElement).closest('[data-comms-panel="true"]')) return;
        handleTouchEnd(e);
      }}
      onTouchCancel={handleTouchEnd}
    >
      <canvas ref={canvasRef} className="block h-full w-full" />

      {mode !== 'demo' && (
        <div className="pt-safe pb-safe pointer-events-none absolute inset-0 flex flex-col justify-between px-2.5 sm:px-5">
          <div className="flex items-start justify-between gap-1.5 sm:gap-3">
            {/* Top-Left: Top Players Card & Boost Bar */}
            <div className="flex min-w-0 flex-col gap-1.5">
              <div className="w-36 rounded-2xl border border-violet-300/25 bg-[#150838]/88 px-2.5 py-2 text-white shadow-lg backdrop-blur-sm sm:w-56 sm:px-3 sm:py-2.5">
                <div className="mb-1 flex items-center justify-between text-[10px] font-bold text-violet-200/80 sm:mb-1.5 sm:text-[11px]">
                  <span>Top Players</span>
                  {mode === 'multiplayer' && typeof pingMs === 'number' && (
                    <span className="font-mono-num text-emerald-400">{pingMs}ms</span>
                  )}
                </div>
                <div className="space-y-1">
                  {hud.leaderboard.slice(0, 5).map((row, idx) => {
                    const skin = getSkinById(row.skinId);
                    const flag = row.countryCode ? getCountryByCode(row.countryCode).flag : '';
                    return (
                      <div
                        key={row.id}
                        className={`flex items-center justify-between gap-1.5 rounded-lg px-1.5 py-0.5 text-[11px] sm:text-xs ${
                          row.isLocal
                            ? 'bg-violet-500/45 font-extrabold text-white'
                            : 'font-semibold text-violet-100/90'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span className="w-3 font-mono-num text-[10px] text-violet-300/80">
                            {idx + 1}
                          </span>
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-xs"
                            style={{ backgroundColor: skin.fill }}
                          />
                          {flag && <span className="shrink-0 text-[11px] leading-none">{flag}</span>}
                          <span className="truncate">{row.isLocal ? 'You' : row.name}</span>
                        </div>
                        <span className="shrink-0 font-mono-num text-cyan-300">
                          {row.pct.toFixed(1)}%
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* Boost Energy + Trophies */}
                <div className="mt-2 flex items-center gap-2 border-t border-white/10 pt-1.5">
                  <Zap
                    className={`h-3.5 w-3.5 shrink-0 ${
                      hud.isBoosting ? 'text-amber-400' : 'text-violet-300'
                    }`}
                  />
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#09031C]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-amber-400 to-yellow-300 transition-[width] duration-75"
                      style={{ width: `${hud.boostEnergy}%` }}
                    />
                  </div>
                  {hud.hasShield && (
                    <Shield className="h-3.5 w-3.5 shrink-0 text-sky-400" aria-label="Shield active" />
                  )}
                </div>

                {hud.capturedTrophies.length > 0 && (
                  <div className="mt-1.5 flex items-center gap-1">
                    {hud.capturedTrophies.slice(-7).map((tSkinId, idx) => (
                      <span
                        key={`${tSkinId}_${idx}`}
                        title={`Claimed ${getSkinById(tSkinId).name}`}
                        className="inline-block h-2.5 w-2.5 rounded-full border border-white/80"
                        style={{ backgroundColor: getSkinById(tSkinId).fill }}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Top-Center: Timer, Prize Pot, Paused Banner & Toasts */}
            <div className="flex flex-col items-center gap-1.5">
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                {hud.timeLeft >= 0 && (
                  <div
                    className={`rounded-xl border px-3 py-1 font-mono-num text-xs font-extrabold shadow-md sm:text-sm ${
                      hud.timeLeft <= 20
                        ? 'border-red-400/50 bg-red-600 text-white'
                        : 'border-violet-300/25 bg-[#150838]/90 text-white'
                    }`}
                  >
                    {formatTime(hud.timeLeft)}
                  </div>
                )}
                {mode === 'multiplayer' && room?.settings.wager.enabled && (
                  <div className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300/50 bg-gradient-to-b from-amber-300 to-amber-500 px-3 py-1 font-mono-num text-xs font-extrabold text-slate-950 shadow-md sm:text-sm">
                    <Banknote className="h-3.5 w-3.5 shrink-0" />
                    <span>Pot KES {room.wagerState.totalPotKes.toLocaleString()}</span>
                    {room.wagerState.sideBetPotKes > 0 && (
                      <span className="text-[11px] font-bold opacity-80">
                        · Bets {room.wagerState.sideBetPotKes}
                      </span>
                    )}
                  </div>
                )}
              </div>
              {mode === 'multiplayer' && (hud.pausedByAdmin || room?.pausedByAdmin) && (
                <div className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400 bg-[#150838]/95 px-3 py-1 text-xs font-bold text-amber-300 shadow-md">
                  <PauseCircle className="h-3.5 w-3.5" />
                  <span>Match Paused by Room Admin</span>
                </div>
              )}
              {hud.toasts.map((t) => (
                <div
                  key={t.id}
                  className="max-w-[200px] truncate rounded-xl border border-violet-300/25 bg-[#150838]/92 px-3 py-1 text-[11px] font-bold text-white shadow-md sm:max-w-xs sm:text-xs"
                >
                  <span
                    className="mr-1.5 inline-block h-2 w-2 rounded-xs"
                    style={{ backgroundColor: t.color }}
                  />
                  {t.text}
                </div>
              ))}
            </div>

            {/* Top-Right: Crown Your Territory % Card + Sound/Pause */}
            <div className="flex shrink-0 flex-col items-end gap-1.5 sm:gap-2">
              <div className="rounded-2xl border border-amber-300/30 bg-[#150838]/88 px-2.5 py-1.5 text-right text-white shadow-lg backdrop-blur-sm sm:px-3.5 sm:py-2">
                <div className="flex items-center justify-end gap-1 text-[10px] font-bold text-amber-300 sm:gap-1.5 sm:text-[11px]">
                  <Crown className="h-3 w-3 fill-amber-400 sm:h-3.5 sm:w-3.5" />
                  <span>Your Territory</span>
                </div>
                <div className="font-display text-xl font-extrabold tracking-tight text-white font-mono-num sm:text-3xl">
                  {hud.territoryPct.toFixed(1)}%
                </div>
                <div className="flex items-center justify-end gap-1.5 text-[10px] font-semibold text-violet-200/80 font-mono-num sm:gap-2 sm:text-[11px]">
                  <span>{hud.score.toLocaleString()} pts</span>
                  <span>·</span>
                  <span>{hud.kills} cuts</span>
                </div>
              </div>

              <div className="pointer-events-auto flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onToggleMute}
                  aria-label={settings.soundEnabled ? 'Mute sound' : 'Unmute sound'}
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-violet-300/25 bg-[#150838]/90 text-white shadow-md transition-colors hover:bg-[#261160]"
                >
                  {settings.soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={onTogglePause}
                  aria-label="Pause game"
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-violet-300/25 bg-[#150838]/90 text-white shadow-md transition-colors hover:bg-[#261160]"
                >
                  <Pause className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          {mode === 'multiplayer' && !hud.alive && !hud.isSpectating && (
            <div className="pointer-events-auto mx-auto flex flex-col items-center gap-3 rounded-3xl border border-violet-300/30 bg-[#170B3D]/95 px-5 py-4 text-center text-white shadow-2xl sm:px-6 sm:py-5">
              <div className="font-display text-base font-extrabold sm:text-lg">
                {hud.deathReason || 'You were eliminated'}
              </div>
              <div className="text-xs text-violet-200/80">
                Peak Territory: <span className="font-mono-num font-bold text-cyan-300">{hud.peakPct.toFixed(1)}%</span> · Cuts: <span className="font-mono-num font-bold text-amber-300">{hud.kills}</span>
              </div>
              {room?.settings.wager.enabled && room.settings.wager.winRule === 'last_standing' ? (
                <div className="rounded-xl bg-amber-500/20 px-3 py-1.5 text-xs font-bold text-amber-200">
                  Last Standing mode — spectating until match concludes
                </div>
              ) : (
                <button
                  type="button"
                  onClick={onRequestRespawn}
                  className="inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-2xl bg-gradient-to-b from-amber-300 to-orange-500 px-5 font-display text-sm font-extrabold text-slate-950 shadow-[0_3px_0_#B45309] transition-all hover:brightness-105"
                >
                  <RotateCcw className="h-4 w-4" />
                  Respawn in Arena
                </button>
              )}
            </div>
          )}

          {mode === 'multiplayer' && hud.isSpectating && (
            <div className="pointer-events-auto mx-auto flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-violet-300/25 bg-[#150838]/95 px-4 py-2 text-xs font-semibold text-white shadow-lg">
              <span>
                {isAdmin && room?.settings.wager.enabled && !room.settings.wager.adminPlays
                  ? 'Admin Referee Mode · Use Admin Controls to manage match'
                  : 'Spectating Arena · Pay M-Pesa entry in Bets to drop into battle'}
              </span>
              {room?.settings.wager.enabled && !isAdmin && (
                <button
                  type="button"
                  onClick={() => setActiveDrawer('wager')}
                  className="rounded-xl bg-emerald-500 px-3 py-1 text-[11px] font-extrabold text-slate-950 hover:bg-emerald-400"
                >
                  Unlock Spot
                </button>
              )}
            </div>
          )}

          {/* Floating Multiplayer Chat & Voice Drawer */}
          {mode === 'multiplayer' && activeDrawer === 'comms' && voice && onSendChat && onJoinVoice && onLeaveVoice && onToggleVoiceMute && onToggleVoiceDeafen && (
            <div
              data-comms-panel="true"
              className={`pointer-events-auto mb-2 flex max-h-[55dvh] w-full max-w-xs flex-col overflow-hidden rounded-2xl border p-3 shadow-2xl sm:max-w-sm ${
                isDark
                  ? 'border-violet-400/25 bg-[#170B3D]/96 text-slate-100'
                  : 'border-slate-200 bg-white/95 text-slate-900'
              }`}
            >
              <div className="mb-2 flex items-center justify-between">
                <span className="font-display text-xs font-bold">Room Comms</span>
                <button
                  type="button"
                  onClick={() => setActiveDrawer('none')}
                  aria-label="Close room chat"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <CommsWidget
                compact
                isDark={isDark}
                localPlayerId={localPlayerId}
                messages={chatMessages}
                voice={voice}
                onSendMessage={onSendChat}
                onJoinVoice={onJoinVoice}
                onLeaveVoice={onLeaveVoice}
                onToggleMute={onToggleVoiceMute}
                onToggleDeafen={onToggleVoiceDeafen}
                onRetryPlayback={onRetryVoicePlayback}
              />
            </div>
          )}

          {/* Floating Multiplayer Wager / M-Pesa Drawer */}
          {mode === 'multiplayer' &&
            activeDrawer === 'wager' &&
            room &&
            room.settings.wager.enabled &&
            onSubmitMpesaClaim &&
            onTriggerStkPush &&
            onSubmitSideBet && (
              <div
                data-comms-panel="true"
                className={`scroll-touch pointer-events-auto mb-2 flex max-h-[60dvh] w-full max-w-sm flex-col overflow-y-auto rounded-2xl border p-3 shadow-2xl ${
                  isDark
                    ? 'border-violet-400/25 bg-[#170B3D]/96 text-slate-100'
                    : 'border-slate-200 bg-white/95 text-slate-900'
                }`}
              >
                <div className="mb-2 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 font-display text-xs font-bold">
                    <Banknote className="h-4 w-4 text-amber-500" />
                    M-Pesa Spots & Side Bets
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveDrawer('none')}
                    aria-label="Close bets drawer"
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <WagerPanel
                  room={room}
                  localPlayerId={localPlayerId}
                  mpesaFeedback={mpesaFeedback}
                  onSubmitMpesaClaim={onSubmitMpesaClaim}
                  onTriggerStkPush={onTriggerStkPush}
                  onSubmitSideBet={onSubmitSideBet}
                />
              </div>
            )}

          {/* Floating Multiplayer Admin Controls Drawer */}
          {mode === 'multiplayer' &&
            activeDrawer === 'admin' &&
            isAdmin &&
            room &&
            onAdminCommand &&
            onReviewMpesaClaim &&
            onReviewSideBet &&
            onHostSeedStake && (
              <div
                data-comms-panel="true"
                className={`scroll-touch pointer-events-auto mb-2 flex max-h-[62dvh] w-full max-w-sm flex-col overflow-y-auto rounded-2xl border p-3 shadow-2xl ${
                  isDark
                    ? 'border-violet-400/25 bg-[#170B3D]/96 text-slate-100'
                    : 'border-slate-200 bg-white/95 text-slate-900'
                }`}
              >
                <div className="mb-2 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 font-display text-xs font-bold text-amber-400">
                    <Crown className="h-4 w-4" />
                    Live Admin Controls
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveDrawer('none')}
                    aria-label="Close admin controls"
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <AdminConsole
                  compact
                  room={room}
                  onAdminCommand={onAdminCommand}
                  onSetSeatPayment={onSetSeatPayment}
                  onReviewMpesaClaim={onReviewMpesaClaim}
                  onReviewSideBet={onReviewSideBet}
                  onHostSeedStake={onHostSeedStake}
                />
              </div>
            )}

          {/* Bottom Row: Minimap + Comms/Bets/Admin Triggers + Glowing Skill & Dash Buttons */}
          <div className="flex w-full items-end justify-between gap-1.5 sm:gap-3">
            <div className="flex items-end gap-1.5 sm:gap-2">
              <div className="overflow-hidden rounded-2xl border-2 border-violet-300/30 bg-[#150838]/90 shadow-lg">
                <canvas ref={minimapRef} width={104} height={104} className="block h-[62px] w-[62px] sm:h-[96px] sm:w-[96px]" />
              </div>

              {mode === 'multiplayer' && voice && (
                <div className="pointer-events-auto grid grid-cols-2 gap-1 sm:flex sm:items-center sm:gap-1.5">
                  <button
                    type="button"
                    onClick={() => setActiveDrawer((d) => (d === 'comms' ? 'none' : 'comms'))}
                    aria-label="Toggle room chat and voice"
                    className={`relative flex h-9 w-9 items-center justify-center rounded-xl border shadow-md transition-colors sm:h-11 sm:w-11 sm:rounded-2xl ${
                      activeDrawer === 'comms'
                        ? 'border-sky-400 bg-sky-500 text-white'
                        : 'border-violet-300/25 bg-[#150838]/90 text-white hover:bg-[#261160]'
                    }`}
                  >
                    <MessageSquare className="h-4 w-4" />
                    {unreadChatCount > 0 && (
                      <span className="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 font-mono-num text-[10px] font-bold text-white">
                        {unreadChatCount > 9 ? '9+' : unreadChatCount}
                      </span>
                    )}
                  </button>

                  {onJoinVoice && onToggleVoiceMute && (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        if (!voice.joined) onJoinVoice();
                        else onToggleVoiceMute();
                      }}
                      aria-label={!voice.joined ? 'Join voice chat' : voice.muted ? 'Unmute mic' : 'Mute mic'}
                      className={`flex h-9 w-9 items-center justify-center rounded-xl border shadow-md transition-colors sm:h-11 sm:w-11 sm:rounded-2xl ${
                        voice.joined
                          ? voice.muted
                            ? 'border-red-400 bg-red-600 text-white'
                            : 'border-emerald-400 bg-emerald-600 text-white'
                          : 'border-violet-300/25 bg-[#150838]/90 text-white hover:bg-[#261160]'
                      }`}
                    >
                      {voice.joined && voice.muted ? (
                        <MicOff className="h-4 w-4" />
                      ) : (
                        <Mic className="h-4 w-4" />
                      )}
                    </button>
                  )}

                  {room?.settings.wager.enabled && (
                    <button
                      type="button"
                      onClick={() => setActiveDrawer((d) => (d === 'wager' ? 'none' : 'wager'))}
                      aria-label="Open M-Pesa and side bets"
                      className={`flex h-9 w-9 items-center justify-center rounded-xl border shadow-md transition-colors sm:h-11 sm:w-11 sm:rounded-2xl ${
                        activeDrawer === 'wager'
                          ? 'border-amber-400 bg-amber-400 text-slate-950'
                          : 'border-violet-300/25 bg-[#150838]/90 text-amber-300 hover:bg-[#261160]'
                      }`}
                    >
                      <Banknote className="h-4 w-4" />
                    </button>
                  )}

                  {isAdmin && room && (
                    <button
                      type="button"
                      onClick={() => setActiveDrawer((d) => (d === 'admin' ? 'none' : 'admin'))}
                      aria-label="Open Admin controls"
                      className={`relative flex h-9 w-9 items-center justify-center rounded-xl border shadow-md transition-colors sm:h-11 sm:w-11 sm:rounded-2xl ${
                        activeDrawer === 'admin'
                          ? 'border-amber-400 bg-amber-400 text-slate-950'
                          : 'border-violet-300/25 bg-[#150838]/90 text-amber-300 hover:bg-[#261160]'
                      }`}
                    >
                      <Crown className="h-4 w-4" />
                      {room.wagerState.claims.filter((c) => c.status === 'pending').length +
                        room.wagerState.sideBets.filter((b) => b.status === 'pending').length >
                        0 && (
                        <span className="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-emerald-600 px-1 font-mono-num text-[10px] font-bold text-white">
                          {room.wagerState.claims.filter((c) => c.status === 'pending').length +
                            room.wagerState.sideBets.filter((b) => b.status === 'pending').length}
                        </span>
                      )}
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="pointer-events-auto flex shrink-0 items-end gap-1.5 sm:gap-2.5">
              {/* Skin Active Power Button */}
              <button
                type="button"
                disabled={!powerReady || !hud.alive}
                onClick={(e) => {
                  e.stopPropagation();
                  inputRef.current.powerTriggerPending = true;
                }}
                onTouchStart={(e) => {
                  e.stopPropagation();
                  if (powerReady && hud.alive) {
                    inputRef.current.powerTriggerPending = true;
                  }
                }}
                className={`relative flex h-12 min-w-[66px] flex-col items-center justify-center rounded-2xl border-2 px-2 font-display text-[11px] font-extrabold shadow-lg transition-transform active:scale-95 disabled:opacity-60 sm:h-16 sm:min-w-[84px] sm:px-3 sm:text-xs ${
                  hud.powerActive > 0
                    ? 'border-white text-white'
                    : powerReady
                    ? 'bg-[#170B3D]/95 text-white'
                    : 'border-violet-400/20 bg-[#150838]/80 text-violet-300/60'
                }`}
                style={
                  hud.powerActive > 0 || powerReady
                    ? {
                        borderColor: activeSkin.fill,
                        backgroundColor: hud.powerActive > 0 ? activeSkin.fill : undefined,
                      }
                    : undefined
                }
              >
                <Sparkles className="h-3.5 w-3.5 sm:h-4 sm:w-4" style={!hud.powerActive && powerReady ? { color: activeSkin.fill } : undefined} />
                <span className="mt-0.5 max-w-[66px] truncate whitespace-nowrap text-[10px] sm:max-w-[82px] sm:text-[11px]">{activeSkin.powerName}</span>
                <span className="font-mono-num text-[9px] opacity-85 sm:text-[10px]">
                  {hud.powerActive > 0
                    ? `${hud.powerActive.toFixed(1)}s`
                    : powerReady
                    ? isTouchDevice
                      ? '2x Tap'
                      : 'E / 2xClick'
                    : `${hud.powerCooldown.toFixed(1)}s`}
                </span>
              </button>

              {/* Glowing Circular Dash Button */}
              <button
                type="button"
                onMouseDown={(e) => {
                  e.stopPropagation();
                  inputRef.current.boostHeld = true;
                }}
                onMouseUp={(e) => {
                  e.stopPropagation();
                  inputRef.current.boostHeld = false;
                }}
                onMouseLeave={() => {
                  inputRef.current.boostHeld = false;
                }}
                onTouchStart={(e) => {
                  e.stopPropagation();
                  inputRef.current.touchBoost = true;
                }}
                onTouchEnd={(e) => {
                  e.stopPropagation();
                  inputRef.current.touchBoost = false;
                }}
                onTouchCancel={() => {
                  inputRef.current.touchBoost = false;
                }}
                aria-label="Dash boost"
                className={`flex h-14 w-14 flex-col items-center justify-center rounded-full border-2 font-display text-[10px] font-extrabold text-white transition-transform active:scale-95 sm:h-18 sm:w-18 sm:text-[11px] ${
                  hud.isBoosting
                    ? 'border-amber-200 bg-gradient-to-b from-amber-300 to-orange-500 shadow-[0_0_24px_rgba(251,191,36,0.75)]'
                    : 'border-sky-200/70 bg-gradient-to-b from-cyan-400 to-blue-600 shadow-[0_0_20px_rgba(56,189,248,0.55)]'
                }`}
              >
                <Zap className="h-5 w-5 fill-current sm:h-6 sm:w-6" />
                <span>Dash</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {joystickUi.active && (
        <div
          className={`pointer-events-none fixed rounded-full border-2 transition-opacity ${
            joystickUi.engaged
              ? 'border-blue-400/75 bg-slate-900/20'
              : 'border-slate-400/45 bg-slate-900/10'
          }`}
          style={{
            width: 96,
            height: 96,
            left: joystickUi.ox - 48,
            top: joystickUi.oy - 48,
          }}
        >
          <div
            className="absolute h-10 w-10 rounded-full bg-white/92 shadow-md"
            style={{
              left: 48 + (joystickUi.tx - joystickUi.ox) - 20,
              top: 48 + (joystickUi.ty - joystickUi.oy) - 20,
            }}
          />
        </div>
      )}
    </div>
  );
};
