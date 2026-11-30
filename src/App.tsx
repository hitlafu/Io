import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Play,
  Users,
  Palette,
  Trophy,
  Settings,
  ArrowRight,
  HelpCircle,
  Map as MapIcon,
  Globe,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  ArenaShape,
  ArenaSize,
  GameSettings,
  MapId,
  MatchMode,
  MatchSummary,
  MAX_ROOM_PLAYERS,
  RoomInfo,
  RoomSettings,
  WorldTickPayload,
} from './shared/types';
import { COUNTRIES, getCountryByCode } from './shared/countries';
import { ARENA_SHAPES, getMapById, MAPS } from './shared/maps';
import { getSkinById, SKINS } from './shared/skins';
import {
  loadProfile,
  loadSettings,
  saveProfile,
  saveSettings,
} from './game/settings';
import { soundEngine } from './game/audio';
import { SkinAvatarSvg } from './game/SkinAvatarSvg';
import { GameArena } from './components/GameArena';
import { LoadingScreen } from './components/LoadingScreen';
import { SkinsModal } from './components/SkinsModal';
import { MapsModal } from './components/MapsModal';
import { SettingsModal } from './components/SettingsModal';
import { LeaderboardModal } from './components/LeaderboardModal';
import { LobbyModal } from './components/LobbyModal';
import { EndMatchModal, PauseModal } from './components/EndMatchModal';

type ScreenState = 'LOADING' | 'TITLE' | 'LOBBY' | 'PLAYING_SOLO' | 'PLAYING_MP';

export default function App() {
  const [screen, setScreen] = useState<ScreenState>('LOADING');
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [profile, setProfile] = useState(() => loadProfile());

  // Solo match options
  const [soloMapId, setSoloMapId] = useState<MapId>('ocean');
  const [soloShape, setSoloShape] = useState<ArenaShape>('circle');
  const [soloSize, setSoloSize] = useState<ArenaSize>('standard');
  const [soloMode, setSoloMode] = useState<MatchMode>('endless');
  const [soloMatchKey, setSoloMatchKey] = useState(1);

  // Modals
  const [openModal, setOpenModal] = useState<
    'none' | 'skins' | 'maps' | 'settings' | 'leaderboard' | 'rules'
  >('none');
  const [paused, setPaused] = useState(false);
  const [matchSummary, setMatchSummary] = useState<MatchSummary | null>(null);

  // Public rooms browser
  const [publicRooms, setPublicRooms] = useState<RoomInfo[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(false);

  // Multiplayer state
  const [joinCode, setJoinCode] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return (params.get('room') || '').toUpperCase().slice(0, 6);
  });
  const [mpError, setMpError] = useState<string | null>(null);
  const [roomInfo, setRoomInfo] = useState<RoomInfo | null>(null);
  const [localMpId, setLocalMpId] = useState<string>('');
  const localMpIdRef = useRef<string>('');
  const [pingMs, setPingMs] = useState<number | null>(null);
  const [initialMpWorld, setInitialMpWorld] = useState<WorldTickPayload | null>(null);
  const latestWorldTickRef = useRef<WorldTickPayload | null>(null);
  const pendingMpTicksRef = useRef<WorldTickPayload[]>([]);
  const wsRef = useRef<WebSocket | null>(null);
  const pingIntervalRef = useRef<number | null>(null);

  // Sync audio & theme
  useEffect(() => {
    soundEngine.configure(settings.soundEnabled, settings.volume);
    document.documentElement.classList.toggle('dark', settings.arenaTheme === 'dark');
  }, [settings]);

  const fetchPublicRooms = useCallback(async () => {
    setLoadingRooms(true);
    try {
      const res = await fetch('/api/rooms');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.rooms)) {
          setPublicRooms(data.rooms);
        }
      }
    } catch {
      // ignore transient network errors
    } finally {
      setLoadingRooms(false);
    }
  }, []);

  useEffect(() => {
    if (screen !== 'TITLE') return;
    fetchPublicRooms();
    const timer = window.setInterval(fetchPublicRooms, 8000);
    return () => window.clearInterval(timer);
  }, [screen, fetchPublicRooms]);

  const updateSettings = (next: GameSettings) => {
    setSettings(next);
    saveSettings(next);
  };

  const updateProfile = (name: string, countryCode: string, skinId: string) => {
    const next = {
      name: name.slice(0, 16),
      countryCode: countryCode || 'GLOBAL',
      skinId,
    };
    setProfile(next);
    saveProfile(next);
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'update_player',
          name: next.name || 'Player',
          countryCode: next.countryCode,
          skinId: next.skinId,
        })
      );
    }
  };

  const submitLeaderboardScore = useCallback(async (summary: MatchSummary) => {
    if (summary.score <= 0) return;
    try {
      await fetch('/api/leaderboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: summary.playerName,
          countryCode: summary.countryCode || 'GLOBAL',
          skinId: summary.skinId,
          score: summary.score,
          territoryPct: summary.peakPct,
          kills: summary.kills,
          mode: summary.mode,
          won: summary.won,
        }),
      });
    } catch {
      // ignore network error on score submit
    }
  }, []);

  // WebSocket connection manager
  const ensureSocket = useCallback((): Promise<WebSocket> => {
    return new Promise((resolve, reject) => {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        resolve(wsRef.current);
        return;
      }

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
      wsRef.current = ws;

      const timeout = setTimeout(() => {
        reject(new Error('Connection timed out'));
      }, 5000);

      ws.onopen = () => {
        clearTimeout(timeout);
        if (pingIntervalRef.current !== null) {
          window.clearInterval(pingIntervalRef.current);
        }
        ws.send(JSON.stringify({ type: 'ping', ts: Date.now() }));
        pingIntervalRef.current = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping', ts: Date.now() }));
          }
        }, 12000);
        resolve(ws);
      };

      ws.onerror = () => {
        clearTimeout(timeout);
        reject(new Error('Unable to connect to multiplayer server'));
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          switch (msg.type) {
            case 'pong':
              if (typeof msg.ts === 'number') {
                setPingMs(Math.max(1, Date.now() - msg.ts));
              }
              break;
            case 'connected':
              localMpIdRef.current = msg.playerId;
              setLocalMpId(msg.playerId);
              break;
            case 'room_joined':
              setMpError(null);
              if (msg.playerId) {
                localMpIdRef.current = msg.playerId;
                setLocalMpId(msg.playerId);
              }
              setRoomInfo(msg.room);
              setScreen('LOBBY');
              break;
            case 'room_updated':
              setRoomInfo(msg.room);
              break;
            case 'room_error':
              setMpError(msg.message || 'Room error');
              break;
            case 'match_started':
              setMpError(null);
              setMatchSummary(null);
              setPaused(false);
              setRoomInfo(msg.room);
              setInitialMpWorld(msg.world);
              latestWorldTickRef.current = msg.world;
              pendingMpTicksRef.current = [];
              setScreen('PLAYING_MP');
              break;
            case 'world_tick':
              latestWorldTickRef.current = msg.world;
              pendingMpTicksRef.current.push(msg.world);
              if (pendingMpTicksRef.current.length > 60) {
                pendingMpTicksRef.current.shift();
              }
              break;
            case 'match_ended': {
              const players = msg.players || [];
              const local =
                players.find((p: { id: string }) => p.id === localMpIdRef.current) || players[0];
              if (local) {
                const won = Boolean(msg.winner && msg.winner.id === local.id);
                if (won) soundEngine.playVictory();
                const summary: MatchSummary = {
                  mode: 'multiplayer',
                  won,
                  reason: won ? '1st Place Victory!' : `Winner: ${msg.winner?.name || 'Opponent'}`,
                  score: local.score,
                  peakPct: local.peakPct,
                  finalPct: local.territoryPct,
                  kills: local.kills,
                  survivalSeconds: 180,
                  playerName: local.name,
                  countryCode: local.countryCode,
                  skinId: local.skinId,
                  winnerName: msg.winner?.name,
                  winnerSkinId: msg.winner?.skinId,
                  winnerCountryCode: msg.winner?.countryCode,
                };
                setMatchSummary(summary);
                submitLeaderboardScore(summary);
              }
              break;
            }
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onclose = () => {
        if (pingIntervalRef.current !== null) {
          window.clearInterval(pingIntervalRef.current);
          pingIntervalRef.current = null;
        }
        setPingMs(null);
        if (wsRef.current === ws) {
          wsRef.current = null;
        }
      };
    });
  }, [submitLeaderboardScore]);

  const handleJoinRoom = useCallback(
    async (codeOverride?: string) => {
      const code = (codeOverride ?? joinCode).toUpperCase().trim();
      if (code.length < 4) {
        setMpError('Enter a valid 6-character room code.');
        return;
      }
      soundEngine.playUiClick();
      setMpError(null);
      try {
        const ws = await ensureSocket();
        ws.send(
          JSON.stringify({
            type: 'join_room',
            code,
            name: profile.name.trim() || 'Player',
            countryCode: profile.countryCode,
            skinId: profile.skinId,
          })
        );
      } catch (err) {
        setMpError((err as Error).message);
      }
    },
    [ensureSocket, joinCode, profile.countryCode, profile.name, profile.skinId]
  );

  // Auto-join if ?room=CODE in URL after loading
  useEffect(() => {
    if (screen === 'TITLE' && joinCode.length >= 4) {
      const params = new URLSearchParams(window.location.search);
      if (params.get('room')) {
        handleJoinRoom(joinCode);
        // Clean query param so refreshing later doesn't force rejoin
        window.history.replaceState({}, '', window.location.pathname);
      }
    }
  }, [screen, joinCode, handleJoinRoom]);

  const handleStartSolo = useCallback(() => {
    soundEngine.playUiClick();
    setMatchSummary(null);
    setPaused(false);
    setSoloMatchKey((k) => k + 1);
    setScreen('PLAYING_SOLO');
  }, []);

  // Enter / Space shortcut on Title Screen
  useEffect(() => {
    if (screen !== 'TITLE' || openModal !== 'none') return;
    const onKey = (e: KeyboardEvent) => {
      const activeTag = document.activeElement?.tagName;
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT') return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleStartSolo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen, openModal, handleStartSolo]);

  const handleQuickMatch = async () => {
    soundEngine.playUiClick();
    setMpError(null);
    try {
      const ws = await ensureSocket();
      ws.send(
        JSON.stringify({
          type: 'quick_match',
          name: profile.name.trim() || 'Player',
          countryCode: profile.countryCode,
          skinId: profile.skinId,
          mapId: soloMapId,
          arenaShape: soloShape,
        })
      );
    } catch (err) {
      setMpError((err as Error).message);
    }
  };

  const handleCreateRoom = async () => {
    soundEngine.playUiClick();
    setMpError(null);
    try {
      const ws = await ensureSocket();
      ws.send(
        JSON.stringify({
          type: 'create_room',
          name: profile.name.trim() || 'Player',
          countryCode: profile.countryCode,
          skinId: profile.skinId,
          mapId: soloMapId,
          arenaShape: soloShape,
          isPublic: false,
        })
      );
    } catch (err) {
      setMpError((err as Error).message);
    }
  };

  const handleLeaveRoom = () => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'leave_room' }));
    }
    setRoomInfo(null);
    setInitialMpWorld(null);
    latestWorldTickRef.current = null;
    pendingMpTicksRef.current = [];
    setMatchSummary(null);
    setPaused(false);
    setScreen('TITLE');
  };

  const handleSoloMatchEnd = (summary: MatchSummary) => {
    setMatchSummary(summary);
    submitLeaderboardScore(summary);
  };

  const handleToggleMute = () => {
    const next = { ...settings, soundEnabled: !settings.soundEnabled };
    updateSettings(next);
  };

  const activeSkin = getSkinById(profile.skinId);
  const selectedCountry = getCountryByCode(profile.countryCode);
  const isDark = settings.arenaTheme === 'dark';

  return (
    <div className="relative h-dvh w-screen overflow-hidden">
      {/* Loading Screen */}
      {screen === 'LOADING' && (
        <LoadingScreen
          arenaTheme={settings.arenaTheme}
          onReady={() => setScreen('TITLE')}
        />
      )}

      {/* Live Background Demo Canvas on Title / Lobby */}
      {(screen === 'TITLE' || screen === 'LOBBY') && (
        <div className="absolute inset-0">
          <GameArena
            mode="demo"
            mapId={soloMapId}
            arenaShape={soloShape}
            playerName={profile.name}
            countryCode={profile.countryCode}
            skinId={profile.skinId}
            settings={settings}
            paused={false}
            onTogglePause={() => {}}
            onToggleMute={handleToggleMute}
            onMatchEnd={() => {}}
          />
          <div
            className={`absolute inset-0 ${
              isDark ? 'bg-slate-950/65' : 'bg-slate-100/60'
            }`}
          />
        </div>
      )}

      {/* Title Screen */}
      {screen === 'TITLE' && (
        <div className="relative z-10 flex h-dvh w-full flex-col overflow-y-auto">
          <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-between gap-4 p-4 sm:p-6 lg:p-8">
            {/* Top Utility Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
                <span>{SKINS.length} Skins</span>
                <span aria-hidden="true">·</span>
                <span>{MAPS.length} Maps</span>
                <span aria-hidden="true">·</span>
                <span>{MAX_ROOM_PLAYERS}-Player Rooms</span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setOpenModal('rules');
                  }}
                  className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 bg-white/95 px-3 text-xs font-semibold text-slate-700 shadow-sm transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <HelpCircle className="h-4 w-4" />
                  <span className="hidden sm:inline">How to Play</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setOpenModal('leaderboard');
                  }}
                  className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 bg-white/95 px-3.5 text-xs font-semibold text-slate-700 shadow-sm transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Trophy className="h-4 w-4 text-amber-500" />
                  <span>Leaderboard</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setOpenModal('settings');
                  }}
                  className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 bg-white/95 px-3.5 text-xs font-semibold text-slate-700 shadow-sm transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Settings className="h-4 w-4" />
                  <span>Settings</span>
                </button>
              </div>
            </div>

            {/* Center Brand Lockup + Balanced 2-Column Play Panel */}
            <div className="my-auto flex w-full flex-col items-center">
              <div className="mb-4 flex flex-col items-center text-center sm:mb-5">
                <div className="mb-2 flex items-center gap-3">
                  <svg width="42" height="42" viewBox="0 0 88 88" fill="none" aria-hidden="true">
                    <rect x="8" y="14" width="32" height="32" rx="8" fill="#B91C1C" />
                    <rect x="8" y="8" width="32" height="32" rx="8" fill="#EF4444" />
                    <rect x="48" y="14" width="32" height="32" rx="8" fill="#1D4ED8" />
                    <rect x="48" y="8" width="32" height="32" rx="8" fill="#2563EB" />
                    <rect x="8" y="54" width="32" height="28" rx="8" fill="#047857" />
                    <rect x="8" y="48" width="32" height="28" rx="8" fill="#10B981" />
                    <rect x="48" y="54" width="32" height="28" rx="8" fill="#B45309" />
                    <rect x="48" y="48" width="32" height="28" rx="8" fill="#F59E0B" />
                  </svg>
                  <h1 className="font-display text-3xl font-extrabold tracking-tight text-balance text-slate-900 sm:text-5xl dark:text-white">
                    ChromaLoop
                  </h1>
                </div>
                <p className="max-w-lg text-xs text-balance text-slate-600 sm:text-sm dark:text-slate-300">
                  Draw smooth territory loops, cut exposed opponent lines, and glide safely along every arena edge.
                </p>
              </div>

              <div className="w-full overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900">
                <div className="grid grid-cols-1 divide-y divide-slate-200 lg:grid-cols-12 lg:divide-x lg:divide-y-0 dark:divide-slate-800">
                  {/* Left Column: Player Identity, Arena Config & Primary Launch */}
                  <div className="flex flex-col justify-between p-4 sm:p-5 lg:col-span-7">
                    <div className="space-y-3">
                      {/* Identity Row: Skin Avatar + Nickname + Skins Button */}
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            setOpenModal('skins');
                          }}
                          title="Choose Skin"
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 transition-colors hover:border-blue-500 dark:border-slate-700 dark:bg-slate-800"
                        >
                          <SkinAvatarSvg skinId={profile.skinId} size={30} />
                        </button>
                        <div className="min-w-0 flex-1">
                          <label htmlFor="player-name" className="sr-only">
                            Nickname
                          </label>
                          <input
                            id="player-name"
                            type="text"
                            maxLength={16}
                            value={profile.name}
                            onChange={(e) =>
                              updateProfile(e.target.value, profile.countryCode, profile.skinId)
                            }
                            placeholder="Your Nickname"
                            className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            setOpenModal('skins');
                          }}
                          className="inline-flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          <Palette className="h-4 w-4" style={{ color: activeSkin.fill }} />
                          <span>Skins</span>
                        </button>
                      </div>

                      {/* Country Selector + Map Selector */}
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                        <div className="sm:col-span-5">
                          <label htmlFor="player-country" className="sr-only">
                            Country
                          </label>
                          <div className="relative flex h-11 items-center rounded-xl border border-slate-200 bg-slate-50 px-3 dark:border-slate-700 dark:bg-slate-800">
                            <span className="mr-2 text-base leading-none" aria-hidden="true">
                              {selectedCountry.flag}
                            </span>
                            <select
                              id="player-country"
                              value={profile.countryCode}
                              onChange={(e) =>
                                updateProfile(profile.name, e.target.value, profile.skinId)
                              }
                              className="w-full min-w-0 cursor-pointer bg-transparent text-xs font-semibold text-slate-900 outline-none dark:text-white"
                            >
                              {COUNTRIES.map((c) => (
                                <option
                                  key={c.code}
                                  value={c.code}
                                  className="bg-white text-slate-900 dark:bg-slate-900 dark:text-white"
                                >
                                  {c.flag} {c.name}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            setOpenModal('maps');
                          }}
                          className="flex h-11 items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 text-left transition-colors hover:border-blue-500 sm:col-span-7 dark:border-slate-700 dark:bg-slate-800"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <MapIcon className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
                            <div className="min-w-0">
                              <div className="truncate text-xs font-bold text-slate-900 dark:text-white">
                                {getMapById(soloMapId).name} ·{' '}
                                {ARENA_SHAPES.find((s) => s.id === soloShape)?.label || soloShape}
                              </div>
                              <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                                {activeSkin.powerName} ({activeSkin.name})
                              </div>
                            </div>
                          </div>
                          <span className="shrink-0 text-xs font-semibold text-blue-600 dark:text-blue-400">
                            Map
                          </span>
                        </button>
                      </div>

                      {/* Solo Size & Match Mode Toggles */}
                      <div className="grid grid-cols-2 gap-2">
                        <div className="flex h-10 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
                          {(['compact', 'standard', 'grand'] as ArenaSize[]).map((sz) => (
                            <button
                              key={sz}
                              type="button"
                              onClick={() => {
                                soundEngine.playUiClick();
                                setSoloSize(sz);
                              }}
                              className={`flex-1 rounded-lg text-[11px] font-semibold transition-colors ${
                                soloSize === sz
                                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                              }`}
                            >
                              {sz === 'compact' ? 'Small' : sz === 'standard' ? 'Med' : 'Large'}
                            </button>
                          ))}
                        </div>
                        <div className="flex h-10 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
                          {(['endless', 'timed'] as MatchMode[]).map((m) => (
                            <button
                              key={m}
                              type="button"
                              onClick={() => {
                                soundEngine.playUiClick();
                                setSoloMode(m);
                              }}
                              className={`flex-1 rounded-lg text-[11px] font-semibold transition-colors ${
                                soloMode === m
                                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                              }`}
                            >
                              {m === 'endless' ? 'Endless' : '3-Min'}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Primary Launch CTAs */}
                    <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={handleStartSolo}
                        className="inline-flex h-12 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-blue-600 px-4 font-display text-sm font-bold text-white shadow-sm transition-colors hover:bg-blue-700 active:scale-[0.99]"
                      >
                        <Play className="h-4 w-4 fill-current" />
                        Play Solo
                      </button>
                      <button
                        type="button"
                        onClick={handleQuickMatch}
                        className="inline-flex h-12 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-emerald-600 px-4 font-display text-sm font-bold text-white shadow-sm transition-colors hover:bg-emerald-700 active:scale-[0.99]"
                      >
                        <Globe className="h-4 w-4" />
                        Auto-Join Public
                      </button>
                    </div>
                  </div>

                  {/* Right Column: Open Public Rooms (8 Max) & Friend Room Codes */}
                  <div className="flex flex-col justify-between p-4 sm:p-5 lg:col-span-5">
                    <div>
                      <div className="mb-2.5 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                          <Globe className="h-3.5 w-3.5 text-emerald-500" />
                          <span>Public Rooms ({MAX_ROOM_PLAYERS} Max)</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            fetchPublicRooms();
                          }}
                          aria-label="Refresh public rooms"
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                        >
                          <RefreshCw className={`h-3.5 w-3.5 ${loadingRooms ? 'animate-spin' : ''}`} />
                        </button>
                      </div>

                      <div className="max-h-40 space-y-2 overflow-y-auto pr-0.5">
                        {publicRooms.length === 0 ? (
                          <div className="rounded-xl border border-dashed border-slate-200 px-3 py-4 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                            Click Auto-Join Public to launch an open {MAX_ROOM_PLAYERS}-player arena.
                          </div>
                        ) : (
                          publicRooms.map((r) => (
                            <div
                              key={r.code}
                              className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/70"
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                                  <span className="font-mono-num">{r.code}</span>
                                  <span className="text-slate-400">·</span>
                                  <span className="truncate font-medium">
                                    {getMapById(r.settings.mapId).name}
                                  </span>
                                </div>
                                <div className="text-[11px] capitalize text-slate-500 dark:text-slate-400">
                                  {r.settings.arenaShape} · {r.players.length}/{r.maxPlayers || MAX_ROOM_PLAYERS} players
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleJoinRoom(r.code)}
                                className="inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-emerald-700"
                              >
                                Join
                              </button>
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    <div className="mt-4 border-t border-slate-200 pt-3.5 dark:border-slate-800">
                      <div className="mb-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                        Private Room with Friends
                      </div>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                        <button
                          type="button"
                          onClick={handleCreateRoom}
                          className="inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                        >
                          <Users className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                          Create Code
                        </button>

                        <div className="flex h-10 overflow-hidden rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800">
                          <input
                            type="text"
                            maxLength={6}
                            value={joinCode}
                            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                            placeholder="ROOM CODE"
                            className="w-full min-w-0 bg-transparent px-3 font-mono-num text-xs font-bold tracking-wider text-slate-900 uppercase outline-none placeholder:font-sans placeholder:font-medium placeholder:tracking-normal placeholder:text-slate-400 dark:text-white"
                          />
                          <button
                            type="button"
                            onClick={() => handleJoinRoom()}
                            aria-label="Join Room"
                            className="flex shrink-0 items-center justify-center bg-slate-900 px-3 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700"
                          >
                            <ArrowRight className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      {mpError && (
                        <p className="mt-2 text-center text-xs font-medium text-red-600 dark:text-red-400">
                          {mpError}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Flat Control Hint Footer */}
            <div className="text-center text-[11px] font-medium text-slate-600 sm:text-xs dark:text-slate-400">
              Mouse / WASD / Drag Joystick Move · Space / Click Dash · E / 2xTap Skin Skill · Esc Pause
            </div>
          </div>
        </div>
      )}

      {/* Multiplayer Lobby */}
      {screen === 'LOBBY' && roomInfo && (
        <LobbyModal
          room={roomInfo}
          localPlayerId={localMpId}
          onUpdateSettings={(nextSettings: Partial<RoomSettings>) => {
            if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
              wsRef.current.send(
                JSON.stringify({
                  type: 'update_room_settings',
                  settings: nextSettings,
                })
              );
            }
          }}
          onStartMatch={() => {
            if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
              wsRef.current.send(JSON.stringify({ type: 'start_match' }));
            }
          }}
          onLeaveRoom={handleLeaveRoom}
        />
      )}

      {/* Active Solo Arena */}
      {screen === 'PLAYING_SOLO' && (
        <GameArena
          key={`solo_${soloMatchKey}`}
          mode="solo"
          mapId={soloMapId}
          arenaShape={soloShape}
          playerName={profile.name.trim() || 'Player'}
          countryCode={profile.countryCode}
          skinId={profile.skinId}
          settings={settings}
          arenaSize={soloSize}
          speedMode="normal"
          matchMode={soloMode}
          botCount={soloSize === 'compact' ? 5 : soloSize === 'grand' ? 10 : 7}
          paused={paused || openModal !== 'none'}
          onTogglePause={() => {
            if (!matchSummary) setPaused((p) => !p);
          }}
          onToggleMute={handleToggleMute}
          onMatchEnd={handleSoloMatchEnd}
        />
      )}

      {/* Active Multiplayer Arena */}
      {screen === 'PLAYING_MP' && (
        <GameArena
          mode="multiplayer"
          playerName={profile.name.trim() || 'Player'}
          countryCode={profile.countryCode}
          skinId={profile.skinId}
          settings={settings}
          localPlayerId={localMpId}
          initialWorld={initialMpWorld}
          latestWorldTickRef={latestWorldTickRef}
          pendingWorldTicksRef={pendingMpTicksRef}
          pingMs={pingMs}
          onSendInput={(angle, boost, power) => {
            if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
              wsRef.current.send(JSON.stringify({ type: 'input', angle, boost, power: Boolean(power) }));
            }
          }}
          onRequestRespawn={() => {
            if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
              wsRef.current.send(JSON.stringify({ type: 'respawn' }));
            }
          }}
          paused={paused || openModal !== 'none'}
          onTogglePause={() => {
            if (!matchSummary) setPaused((p) => !p);
          }}
          onToggleMute={handleToggleMute}
          onMatchEnd={() => {}}
        />
      )}

      {/* Pause Modal */}
      {paused && (screen === 'PLAYING_SOLO' || screen === 'PLAYING_MP') && !matchSummary && openModal === 'none' && (
        <PauseModal
          onResume={() => setPaused(false)}
          onOpenSettings={() => setOpenModal('settings')}
          onExitToMenu={() => {
            if (screen === 'PLAYING_MP') {
              handleLeaveRoom();
            } else {
              setPaused(false);
              setScreen('TITLE');
            }
          }}
        />
      )}

      {/* Match Over / Victory Modal */}
      {matchSummary && (
        <EndMatchModal
          summary={matchSummary}
          onPlayAgain={() => {
            setMatchSummary(null);
            if (matchSummary.mode === 'multiplayer') {
              if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
                const isHost = roomInfo?.players.some((p) => p.id === localMpId && p.isHost);
                if (isHost) {
                  wsRef.current.send(JSON.stringify({ type: 'start_match' }));
                } else {
                  setScreen('LOBBY');
                }
              } else {
                setScreen('TITLE');
              }
            } else {
              handleStartSolo();
            }
          }}
          onOpenLeaderboard={() => setOpenModal('leaderboard')}
          onExitToMenu={() => {
            setMatchSummary(null);
            if (matchSummary.mode === 'multiplayer') {
              handleLeaveRoom();
            } else {
              setScreen('TITLE');
            }
          }}
        />
      )}

      {/* Global Modals */}
      {openModal === 'skins' && (
        <SkinsModal
          selectedSkinId={profile.skinId}
          onSelectSkin={(skinId) => updateProfile(profile.name, profile.countryCode, skinId)}
          onClose={() => setOpenModal('none')}
        />
      )}

      {openModal === 'maps' && (
        <MapsModal
          selectedMapId={soloMapId}
          selectedShape={soloShape}
          onSelectMap={(mapId, defaultShape) => {
            setSoloMapId(mapId);
            setSoloShape(defaultShape);
          }}
          onSelectShape={(shape) => setSoloShape(shape)}
          onClose={() => setOpenModal('none')}
        />
      )}

      {openModal === 'settings' && (
        <SettingsModal
          settings={settings}
          onUpdate={updateSettings}
          onClose={() => setOpenModal('none')}
        />
      )}

      {openModal === 'leaderboard' && (
        <LeaderboardModal onClose={() => setOpenModal('none')} />
      )}

      {openModal === 'rules' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-700 dark:bg-slate-900">
            <div className="flex shrink-0 items-center justify-between">
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                How to Play
              </h2>
              <button
                type="button"
                onClick={() => setOpenModal('none')}
                aria-label="Close instructions"
                className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <ul className="mt-4 min-h-0 flex-1 space-y-3 overflow-y-auto text-sm text-slate-600 dark:text-slate-300">
              <li>
                <strong className="text-slate-900 dark:text-white">1. Claim Territory:</strong> Leave your colored zone to draw a smooth trail, then return inside your zone to capture the enclosed area.
              </li>
              <li>
                <strong className="text-slate-900 dark:text-white">2. Safe Arena Edges & Blast Zones:</strong> Arena edges safely glide you along the wall without eliminating you. Capture orange Blast Zones to detonate an explosion and claim nearby territory.
              </li>
              <li>
                <strong className="text-slate-900 dark:text-white">3. Cut & Absorb Opponents:</strong> Cross an opponent&apos;s exposed trail to claim all their territory and add their color trophy to your tail.
              </li>
              <li>
                <strong className="text-slate-900 dark:text-white">4. Skin Skills, Flags & 8-Player Public Rooms:</strong> Pick your country flag, join open 8-player public rooms automatically, and trigger your skin&apos;s unique power with <strong className="text-slate-900 dark:text-white">E</strong>, <strong className="text-slate-900 dark:text-white">Double-Tap</strong>, or the Skill button.
              </li>
            </ul>
            <button
              type="button"
              onClick={() => setOpenModal('none')}
              className="mt-5 w-full shrink-0 rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
