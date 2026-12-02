import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  Play,
  Users,
  Palette,
  Trophy,
  Settings,
  ArrowRight,
  HelpCircle,
  Globe,
  Globe2,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Lock,
  Banknote,
  Crown,
  X,
  Wifi,
  WifiOff,
  Sparkles,
  Bot,
  User,
  Coins,
} from 'lucide-react';
import {
  AdminCommandPayload,
  ArenaShape,
  ArenaSize,
  ChatMessage,
  GameSettings,
  MapId,
  MatchMode,
  MatchSummary,
  MAX_ROOM_PLAYERS,
  PayoutSplit,
  PlayerAccountSummary,
  RoomInfo,
  RoomSettings,
  VoicePeerState,
  WagerWinRule,
  WorldTickPayload,
} from './shared/types';
import { getCountryByCode } from './shared/countries';
import { ARENA_SHAPES, getMapById, MAPS } from './shared/maps';
import { getSkinById, isSkinUnlockedInRanked, SKINS } from './shared/skins';
import { BadgeMeta } from './shared/badges';
import {
  loadProfile,
  loadSettings,
  saveProfile,
  saveSettings,
} from './game/settings';
import { soundEngine } from './game/audio';
import { SkinAvatarSvg } from './game/SkinAvatarSvg';
import { RoomVoiceClient, VoiceSignalPayload } from './game/voice';
import { saveOfflineScore, useOnlineStatus } from './game/usePwa';
import {
  claimGuestAdReward,
  claimServerAdReward,
  fetchCurrentAccount,
  getLevelProgress,
  GuestStats,
  loadGuestStats,
  recordGuestMatch,
  recordServerMatch,
  unlockGuestSkill,
  unlockServerSkill,
  updateServerProfile,
} from './game/account';
import { AdPlacementKind, ensureAdSenseLoaded } from './game/ads';
import { VoiceControlState } from './components/CommsWidget';
import { GameArena } from './components/GameArena';
import { LoadingScreen } from './components/LoadingScreen';
import { SkinsModal } from './components/SkinsModal';
import { MapsModal } from './components/MapsModal';
import { SettingsModal } from './components/SettingsModal';
import { LeaderboardModal } from './components/LeaderboardModal';
import { LobbyModal } from './components/LobbyModal';
import { HowToPlayModal } from './components/HowToPlayModal';
import { EndMatchModal, PauseModal } from './components/EndMatchModal';
import { PlanetWorld3D } from './components/PlanetWorld3D';
import { ProfileModal } from './components/ProfileModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { AdInterstitialModal } from './components/AdInterstitialModal';
import { AdBanner } from './components/AdBanner';

type ScreenState = 'LOADING' | 'TITLE' | 'LOBBY' | 'PLAYING_SOLO' | 'PLAYING_MP';

export default function App() {
  const [screen, setScreen] = useState<ScreenState>('LOADING');
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [profile, setProfile] = useState(() => loadProfile());

  const isOnline = useOnlineStatus();

  // Saved Player Account & Guest Stats
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [account, setAccount] = useState<PlayerAccountSummary | null>(null);
  const [guestStats, setGuestStats] = useState<GuestStats>(() => loadGuestStats());
  const [lastMatchRewards, setLastMatchRewards] = useState<{
    xpEarned: number;
    coinsEarned: number;
    newBadges?: BadgeMeta[];
  } | null>(null);
  const authTokenRef = useRef<string | null>(null);
  const accountRef = useRef<PlayerAccountSummary | null>(null);
  authTokenRef.current = authToken;
  accountRef.current = account;

  const [guideInitialTab, setGuideInitialTab] = useState<'rules' | 'skills'>('rules');
  const [skinsModalMode, setSkinsModalMode] = useState<'ranked' | 'private'>('ranked');
  const [privateSkinId, setPrivateSkinId] = useState<string>(() => loadProfile().skinId);
  const [activeAd, setActiveAd] = useState<{
    kind: AdPlacementKind;
    matchWon?: boolean;
    onAfter?: () => void;
  } | null>(null);
  const [adBoostClaimed, setAdBoostClaimed] = useState(false);

  // Solo match options
  const [soloMapId, setSoloMapId] = useState<MapId>('ocean');
  const [soloShape, setSoloShape] = useState<ArenaShape>('circle');
  const [soloSize, setSoloSize] = useState<ArenaSize>('standard');
  const [soloMode, setSoloMode] = useState<MatchMode>('endless');
  const [soloMatchKey, setSoloMatchKey] = useState(1);

  // Modals
  const [openModal, setOpenModal] = useState<
    | 'none'
    | 'skins'
    | 'maps'
    | 'settings'
    | 'leaderboard'
    | 'rules'
    | 'wager_create'
    | 'profile'
    | 'multiplayer_hub'
    | 'friends_hub'
  >('none');
  const [paused, setPaused] = useState(false);
  const [matchSummary, setMatchSummary] = useState<MatchSummary | null>(null);

  // Public rooms browser
  const [publicRooms, setPublicRooms] = useState<RoomInfo[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(false);

  // Betting / M-Pesa Wager Room quick-setup state (0 KES = Free Friendly Betting)
  const [wagerEntryKes, setWagerEntryKes] = useState('0');
  const [wagerPhone, setWagerPhone] = useState('0712 345 678');
  const [wagerRecipient, setWagerRecipient] = useState(() => loadProfile().name || 'Room Admin');
  const [wagerWinRule, setWagerWinRule] = useState<WagerWinRule>('timed_highest');
  const [wagerSplit, setWagerSplit] = useState<PayoutSplit>('winner_all');
  const [wagerAdminPlays, setWagerAdminPlays] = useState(true);
  const [wagerListedPublic, setWagerListedPublic] = useState(false);

  // Multiplayer state
  const [joinCode, setJoinCode] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    const raw = (params.get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
    return /^[A-Z0-9]{4,8}$/.test(raw) ? raw : '';
  });
  const [mpError, setMpError] = useState<string | null>(null);
  const [mpesaFeedback, setMpesaFeedback] = useState<{ type: 'error' | 'info'; text: string } | null>(null);
  const [roomInfo, setRoomInfo] = useState<RoomInfo | null>(null);
  const [localMpId, setLocalMpId] = useState<string>('');
  const localMpIdRef = useRef<string>('');
  const adminTokenRef = useRef<string | null>(null);
  const [isRoomAdmin, setIsRoomAdmin] = useState(false);
  const [pingMs, setPingMs] = useState<number | null>(null);
  const [initialMpWorld, setInitialMpWorld] = useState<WorldTickPayload | null>(null);
  const latestWorldTickRef = useRef<WorldTickPayload | null>(null);
  const pendingMpTicksRef = useRef<WorldTickPayload[]>([]);
  const wsRef = useRef<WebSocket | null>(null);
  const pingIntervalRef = useRef<number | null>(null);

  // Room Chat & Voice Chat state
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [voiceJoined, setVoiceJoined] = useState(false);
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [voiceDeafened, setVoiceDeafened] = useState(false);
  const [voiceListenOnly, setVoiceListenOnly] = useState(false);
  const [voicePlaybackBlocked, setVoicePlaybackBlocked] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [voicePeers, setVoicePeers] = useState<VoicePeerState[]>([]);
  const [speakingIds, setSpeakingIds] = useState<Set<string>>(() => new Set());
  const voiceClientRef = useRef<RoomVoiceClient | null>(null);

  // Lazily instantiate RoomVoiceClient once & clean up on unmount
  useEffect(() => {
    const client = new RoomVoiceClient(
      (toId: string, signal: VoiceSignalPayload) => {
        if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'voice_signal', toId, signal }));
        }
      },
      (nextSpeaking: Set<string>) => {
        setSpeakingIds(nextSpeaking);
      },
      (blocked: boolean) => {
        setVoicePlaybackBlocked(blocked);
      }
    );
    voiceClientRef.current = client;
    return () => {
      client.stop();
      voiceClientRef.current = null;
    };
  }, []);

  const resetCommsState = useCallback(() => {
    voiceClientRef.current?.stop();
    setVoiceJoined(false);
    setVoiceMuted(false);
    setVoiceListenOnly(false);
    setVoicePlaybackBlocked(false);
    setVoiceError(null);
    setVoicePeers([]);
    setSpeakingIds(new Set());
    setChatMessages([]);
  }, []);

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

  useEffect(() => {
    ensureAdSenseLoaded();
    fetchCurrentAccount(null)
      .then((acc) => {
        if (acc) {
          setAccount(acc);
          const synced = {
            name: acc.nickname,
            countryCode: acc.countryCode,
            skinId: acc.skinId,
          };
          setProfile(synced);
          saveProfile(synced);
        }
      })
      .catch(() => undefined);
  }, []);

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
    if (accountRef.current && isOnline) {
      updateServerProfile(authTokenRef.current, {
        nickname: next.name || 'Player',
        countryCode: next.countryCode,
        skinId: next.skinId,
      })
        .then((updated) => {
          if (updated) setAccount(updated);
        })
        .catch(() => undefined);
    }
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

  const recordMatchOutcome = useCallback(
    async (summary: MatchSummary) => {
      if (summary.score > 0) {
        saveOfflineScore({
          name: summary.playerName,
          countryCode: summary.countryCode || 'GLOBAL',
          skinId: summary.skinId,
          score: summary.score,
          territoryPct: summary.peakPct,
          kills: summary.kills,
          mode: summary.mode,
          won: summary.won,
        });
      }

      if (accountRef.current) {
        try {
          const res = await recordServerMatch(authTokenRef.current, {
            mode: summary.mode,
            mapId: summary.mapId,
            score: summary.score,
            territoryPct: summary.peakPct,
            kills: summary.kills,
            won: summary.won,
          });
          if (res?.account) {
            setAccount(res.account);
            setLastMatchRewards({
              xpEarned: res.matchRecord.xpEarned,
              coinsEarned: res.matchRecord.coinsEarned,
              newBadges: res.newBadges,
            });
            return;
          }
        } catch {
          // fallback to local guest stats below if offline
        }
      }

      const guestRes = recordGuestMatch({
        mode: summary.mode,
        mapId: summary.mapId,
        score: summary.score,
        territoryPct: summary.peakPct,
        kills: summary.kills,
        won: summary.won,
      });
      setGuestStats(guestRes.stats);
      setLastMatchRewards({
        xpEarned: guestRes.xpEarned,
        coinsEarned: guestRes.coinsEarned,
        newBadges: guestRes.newBadges,
      });

      if (summary.score > 0 && navigator.onLine) {
        submitLeaderboardScore(summary);
      }
    },
    [submitLeaderboardScore]
  );

  const handleUnlockRankedSkill = useCallback(async (skinId: string) => {
    if (accountRef.current) {
      const res = await unlockServerSkill(authTokenRef.current, skinId);
      setAccount(res.account);
      setProfile((prev) => {
        const next = { ...prev, skinId: res.account.skinId };
        saveProfile(next);
        return next;
      });
      return;
    }
    const guestRes = unlockGuestSkill(skinId);
    if (guestRes.error) {
      throw new Error(guestRes.error);
    }
    setGuestStats(guestRes.stats);
    setProfile((prev) => {
      const next = { ...prev, skinId };
      saveProfile(next);
      return next;
    });
  }, []);

  const handleClaimRewardedAd = useCallback(async () => {
    if (accountRef.current) {
      try {
        const res = await claimServerAdReward(authTokenRef.current);
        setAccount(res.account);
        setAdBoostClaimed(true);
        return;
      } catch {
        // fallback or cooldown ignored cleanly
        return;
      }
    }
    const res = claimGuestAdReward();
    setGuestStats(res.stats);
    setAdBoostClaimed(true);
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
        }, 2000);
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
            case 'admin_promoted':
              if (typeof msg.adminToken === 'string') {
                adminTokenRef.current = msg.adminToken;
                setIsRoomAdmin(true);
              }
              break;
            case 'room_joined': {
              setMpError(null);
              setMpesaFeedback(null);
              if (msg.playerId) {
                localMpIdRef.current = msg.playerId;
                setLocalMpId(msg.playerId);
              }
              if (typeof msg.adminToken === 'string') {
                adminTokenRef.current = msg.adminToken;
                setIsRoomAdmin(true);
              } else {
                adminTokenRef.current = null;
                setIsRoomAdmin(false);
              }
              setRoomInfo(msg.room);
              setChatMessages(Array.isArray(msg.chatHistory) ? msg.chatHistory : []);
              const peers: VoicePeerState[] = Array.isArray(msg.voicePeers) ? msg.voicePeers : [];
              setVoicePeers(peers);
              voiceClientRef.current?.syncPeers(peers, localMpIdRef.current);
              setScreen('LOBBY');
              break;
            }
            case 'room_updated':
              setRoomInfo(msg.room);
              break;
            case 'room_error':
              setMpError(msg.message || 'Room error');
              if (typeof msg.message === 'string' && msg.message.includes('removed from the room')) {
                adminTokenRef.current = null;
                setIsRoomAdmin(false);
                setRoomInfo(null);
                setScreen('TITLE');
              }
              break;
            case 'mpesa_error':
              setMpesaFeedback({ type: 'error', text: msg.message || 'M-Pesa request failed.' });
              break;
            case 'mpesa_stk_sent':
              setMpesaFeedback({
                type: 'info',
                text: msg.message || 'M-Pesa STK Push sent! Enter your PIN on your phone.',
              });
              break;
            case 'match_started': {
              setMpError(null);
              setMatchSummary(null);
              setPaused(false);
              if (typeof msg.adminToken === 'string') {
                adminTokenRef.current = msg.adminToken;
                setIsRoomAdmin(true);
              }
              setRoomInfo(msg.room);
              if (Array.isArray(msg.chatHistory)) {
                setChatMessages(msg.chatHistory);
              }
              if (Array.isArray(msg.voicePeers)) {
                setVoicePeers(msg.voicePeers);
                voiceClientRef.current?.syncPeers(msg.voicePeers, localMpIdRef.current);
              }
              setInitialMpWorld(msg.world);
              latestWorldTickRef.current = msg.world;
              pendingMpTicksRef.current = [];
              setAdBoostClaimed(false);
              setScreen('PLAYING_MP');
              setActiveAd({ kind: 'match_start' });
              break;
            }
            case 'world_tick':
              latestWorldTickRef.current = msg.world;
              pendingMpTicksRef.current.push(msg.world);
              if (pendingMpTicksRef.current.length > 60) {
                pendingMpTicksRef.current.shift();
              }
              break;
            case 'chat_message':
              if (msg.message && typeof msg.message.id === 'string') {
                const incoming = msg.message as ChatMessage;
                setChatMessages((prev) => {
                  if (prev.some((m) => m.id === incoming.id)) return prev;
                  return [...prev, incoming].slice(-60);
                });
              }
              break;
            case 'voice_peers':
              if (Array.isArray(msg.peers)) {
                setVoicePeers(msg.peers);
                voiceClientRef.current?.syncPeers(msg.peers, localMpIdRef.current);
              }
              break;
            case 'voice_signal':
              if (typeof msg.fromId === 'string' && msg.signal) {
                voiceClientRef.current?.handleSignal(msg.fromId, msg.signal);
              }
              break;
            case 'match_ended': {
              const players = msg.players || [];
              const local = players.find((p: { id: string }) => p.id === localMpIdRef.current);
              const winner = msg.winner;
              const won = Boolean(winner && local && winner.id === local.id);
              if (won) soundEngine.playVictory();
              setRoomInfo((prev) =>
                prev
                  ? {
                      ...prev,
                      status: 'ended',
                      pausedByAdmin: false,
                      wagerState: msg.payoutSummary
                        ? { ...prev.wagerState, payoutSummary: msg.payoutSummary }
                        : prev.wagerState,
                    }
                  : prev
              );
              const summary: MatchSummary = {
                mode: 'multiplayer',
                won,
                reason: won
                  ? '1st Place Victory!'
                  : winner
                  ? `Winner: ${winner.name}`
                  : 'Match Complete',
                score: local?.score || 0,
                peakPct: local?.peakPct || 0,
                finalPct: local?.territoryPct || 0,
                kills: local?.kills || 0,
                survivalSeconds: 180,
                playerName: local?.name || profile.name.trim() || 'Spectator',
                countryCode: local?.countryCode || profile.countryCode,
                skinId: local?.skinId || profile.skinId,
                winnerName: winner?.name,
                winnerSkinId: winner?.skinId,
                winnerCountryCode: winner?.countryCode,
                payoutSummary: msg.payoutSummary,
                entryFeeKes: msg.entryFeeKes,
              };
              if (local) {
                recordMatchOutcome(summary);
              }
              setAdBoostClaimed(false);
              setActiveAd({
                kind: 'match_end',
                matchWon: summary.won,
                onAfter: () => setMatchSummary(summary),
              });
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
        adminTokenRef.current = null;
        setIsRoomAdmin(false);
        setMpesaFeedback(null);
        setPingMs(null);
        resetCommsState();
        if (wsRef.current === ws) {
          wsRef.current = null;
        }
      };
    });
  }, [profile.countryCode, profile.name, profile.skinId, recordMatchOutcome, resetCommsState]);

  const handleJoinRoom = useCallback(
    async (codeOverride?: string) => {
      const code = (codeOverride ?? joinCode).toUpperCase().replace(/[^A-Z0-9]/g, '').trim();
      if (!/^[A-Z0-9]{4,8}$/.test(code)) {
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
            skinId: privateSkinId,
          })
        );
      } catch (err) {
        setMpError((err as Error).message);
      }
    },
    [ensureSocket, joinCode, privateSkinId, profile.countryCode, profile.name]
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
    setAdBoostClaimed(false);
    setSoloMatchKey((k) => k + 1);
    setScreen('PLAYING_SOLO');
    setActiveAd({ kind: 'match_start' });
  }, []);

  // Enter / Space shortcut on Title Screen
  useEffect(() => {
    if (screen !== 'TITLE' || openModal !== 'none' || activeAd !== null) return;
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
  }, [screen, openModal, activeAd, handleStartSolo]);

  const activeStatsSnapshot = account || guestStats;
  const activeLevelSnapshot = getLevelProgress(activeStatsSnapshot.xp).level;
  const rankedSkinId = isSkinUnlockedInRanked(
    getSkinById(profile.skinId),
    activeStatsSnapshot.unlockedSkins,
    activeLevelSnapshot
  )
    ? profile.skinId
    : SKINS[0].id;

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
          skinId: rankedSkinId,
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
    adminTokenRef.current = null;
    setIsRoomAdmin(false);
    try {
      const ws = await ensureSocket();
      ws.send(
        JSON.stringify({
          type: 'create_room',
          name: profile.name.trim() || 'Player',
          countryCode: profile.countryCode,
          skinId: privateSkinId,
          mapId: soloMapId,
          arenaShape: soloShape,
          roomKind: 'private',
          isPublic: false,
          botCount: 0,
        })
      );
    } catch (err) {
      setMpError((err as Error).message);
    }
  };

  const handleCreateWagerRoom = async () => {
    soundEngine.playUiClick();
    setMpError(null);
    adminTokenRef.current = null;
    setIsRoomAdmin(false);
    try {
      const ws = await ensureSocket();
      ws.send(
        JSON.stringify({
          type: 'create_room',
          name: profile.name.trim() || 'Player',
          countryCode: profile.countryCode,
          skinId: privateSkinId,
          mapId: soloMapId,
          arenaShape: soloShape,
          roomKind: 'wager',
          isPublic: wagerListedPublic,
          botCount: 0,
          wager: {
            enabled: true,
            entryFeeKes: Math.max(0, Math.min(100000, Math.round(Number(wagerEntryKes) || 0))),
            mpesaSendNumber: wagerPhone.trim() || '0712 345 678',
            mpesaRecipientName: wagerRecipient.trim() || profile.name.trim() || 'Room Admin',
            winRule: wagerWinRule,
            targetPct: 40,
            payoutSplit: wagerSplit,
            bettingOpen: true,
            adminPlays: wagerAdminPlays,
          },
        })
      );
      setOpenModal('none');
    } catch (err) {
      setMpError((err as Error).message);
    }
  };

  const handleLeaveRoom = () => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      if (voiceJoined) {
        wsRef.current.send(JSON.stringify({ type: 'voice_leave' }));
      }
      wsRef.current.send(JSON.stringify({ type: 'leave_room' }));
    }
    adminTokenRef.current = null;
    setIsRoomAdmin(false);
    setMpesaFeedback(null);
    resetCommsState();
    setRoomInfo(null);
    setInitialMpWorld(null);
    latestWorldTickRef.current = null;
    pendingMpTicksRef.current = [];
    setMatchSummary(null);
    setPaused(false);
    setScreen('TITLE');
  };

  const handleSubmitMpesaClaim = useCallback((phoneNumber: string, txCode: string) => {
    setMpesaFeedback(null);
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'submit_mpesa_claim',
          phoneNumber,
          txCode,
        })
      );
    }
  }, []);

  const handleTriggerStkPush = useCallback(
    (
      phoneNumber: string,
      purpose: 'seat' | 'side_bet',
      amountKes?: number,
      targetPlayerId?: string
    ) => {
      setMpesaFeedback(null);
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: 'trigger_mpesa_stk',
            phoneNumber,
            purpose,
            amountKes,
            targetPlayerId,
          })
        );
      }
    },
    []
  );

  const handleSubmitSideBet = useCallback(
    (targetPlayerId: string, amountKes: number, phoneNumber: string, txCode: string) => {
      setMpesaFeedback(null);
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: 'submit_side_bet',
            targetPlayerId,
            amountKes,
            phoneNumber,
            txCode,
          })
        );
      }
    },
    []
  );

  const handleAdminCommand = useCallback((cmd: AdminCommandPayload) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN && adminTokenRef.current) {
      wsRef.current.send(
        JSON.stringify({
          type: 'admin_command',
          adminToken: adminTokenRef.current,
          ...cmd,
        })
      );
    }
  }, []);

  const handleSetSeatPayment = useCallback(
    (targetPlayerId: string, paid: boolean, amountKes?: number) => {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN && adminTokenRef.current) {
        wsRef.current.send(
          JSON.stringify({
            type: 'admin_set_seat_payment',
            adminToken: adminTokenRef.current,
            targetPlayerId,
            paid,
            amountKes,
          })
        );
      }
    },
    []
  );

  const handleReviewMpesaClaim = useCallback((claimId: string, decision: 'approve' | 'reject') => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN && adminTokenRef.current) {
      wsRef.current.send(
        JSON.stringify({
          type: 'review_mpesa_claim',
          adminToken: adminTokenRef.current,
          claimId,
          decision,
        })
      );
    }
  }, []);

  const handleReviewSideBet = useCallback((betId: string, decision: 'approve' | 'reject') => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN && adminTokenRef.current) {
      wsRef.current.send(
        JSON.stringify({
          type: 'review_side_bet',
          adminToken: adminTokenRef.current,
          betId,
          decision,
        })
      );
    }
  }, []);

  const handleHostSeedStake = useCallback((amountKes?: number) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN && adminTokenRef.current) {
      wsRef.current.send(
        JSON.stringify({
          type: 'host_seed_stake',
          adminToken: adminTokenRef.current,
          amountKes,
        })
      );
    }
  }, []);

  const handleSendChat = useCallback((text: string) => {
    const trimmed = text.trim().slice(0, 160);
    if (!trimmed) return;
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'chat_message', text: trimmed }));
    }
  }, []);

  const handleJoinVoice = useCallback(async () => {
    if (!voiceClientRef.current) return;
    setVoiceError(null);
    try {
      const res = await voiceClientRef.current.start(localMpIdRef.current);
      setVoiceJoined(true);
      setVoiceListenOnly(res.listenOnly);
      setVoiceMuted(res.listenOnly);
      if (res.listenOnly) {
        setVoiceError('Joined in Listen-Only mode (microphone blocked or unavailable).');
      }
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'voice_join', muted: res.listenOnly }));
      }
      voiceClientRef.current.retryPlayback().catch(() => {});
    } catch (err) {
      setVoiceError((err as Error)?.message || 'Unable to connect live voice channel.');
    }
  }, []);

  const handleLeaveVoice = useCallback(() => {
    voiceClientRef.current?.stop();
    setVoiceJoined(false);
    setVoiceMuted(false);
    setVoiceListenOnly(false);
    setVoicePlaybackBlocked(false);
    setSpeakingIds(new Set());
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'voice_leave' }));
    }
  }, []);

  const handleToggleVoiceMute = useCallback(() => {
    if (voiceListenOnly) return;
    const nextMuted = !voiceMuted;
    voiceClientRef.current?.setMuted(nextMuted);
    setVoiceMuted(nextMuted);
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'voice_mute', muted: nextMuted }));
    }
  }, [voiceMuted, voiceListenOnly]);

  const handleToggleVoiceDeafen = useCallback(() => {
    const nextDeafened = !voiceDeafened;
    voiceClientRef.current?.setDeafened(nextDeafened);
    setVoiceDeafened(nextDeafened);
  }, [voiceDeafened]);

  const handleRetryVoicePlayback = useCallback(() => {
    voiceClientRef.current?.retryPlayback().catch(() => {});
  }, []);

  const voiceState = useMemo<VoiceControlState>(
    () => ({
      joined: voiceJoined,
      muted: voiceMuted,
      deafened: voiceDeafened,
      listenOnly: voiceListenOnly,
      playbackBlocked: voicePlaybackBlocked,
      error: voiceError,
      peers: voicePeers,
      speakingIds,
    }),
    [
      voiceJoined,
      voiceMuted,
      voiceDeafened,
      voiceListenOnly,
      voicePlaybackBlocked,
      voiceError,
      voicePeers,
      speakingIds,
    ]
  );

  const handleSoloMatchEnd = (summary: MatchSummary) => {
    setLastMatchRewards(null);
    setAdBoostClaimed(false);
    recordMatchOutcome(summary);
    setActiveAd({
      kind: 'match_end',
      matchWon: summary.won,
      onAfter: () => setMatchSummary(summary),
    });
  };

  const handleToggleMute = () => {
    const next = { ...settings, soundEnabled: !settings.soundEnabled };
    updateSettings(next);
  };

  const activeStats = account || guestStats;
  const xpProgress = getLevelProgress(activeStats.xp);
  const activeSkin = getSkinById(rankedSkinId);
  const selectedCountry = getCountryByCode(profile.countryCode);
  const activeMap = getMapById(soloMapId);
  const reducedMotion = useReducedMotion();

  const stepSoloPlanet = (delta: number) => {
    soundEngine.playUiClick();
    const idx = Math.max(0, MAPS.findIndex((m) => m.id === soloMapId));
    const next = MAPS[(idx + delta + MAPS.length) % MAPS.length];
    setSoloMapId(next.id);
    setSoloShape(next.defaultShape);
  };

  return (
    <div className="relative h-dvh w-full overflow-hidden">
      {/* Loading Screen */}
      {screen === 'LOADING' && (
        <LoadingScreen
          arenaTheme={settings.arenaTheme}
          isOnline={isOnline}
          soundEnabled={settings.soundEnabled}
          onToggleSound={handleToggleMute}
          onReady={() => setScreen('TITLE')}
          onQuickSoloOffline={() => {
            setScreen('TITLE');
            handleStartSolo();
          }}
          onOpenGuide={(tab = 'rules') => {
            setGuideInitialTab(tab);
            setOpenModal('rules');
          }}
          onOpenSettings={() => setOpenModal('settings')}
        />
      )}

      {/* Interactive 3D Planetary Background on Title & Lobby */}
      {(screen === 'TITLE' || screen === 'LOBBY') && (
        <div className="pointer-events-none absolute inset-0">
          <PlanetWorld3D
            mode="backdrop"
            selectedMapId={screen === 'LOBBY' && roomInfo ? roomInfo.settings.mapId : soloMapId}
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 55% 32%, rgba(88, 28, 135, 0.38) 0%, rgba(23, 11, 61, 0.72) 55%, rgba(10, 4, 30, 0.92) 100%)',
            }}
          />
        </div>
      )}

      {/* Title / Home Screen (Color.io Cosmic Arcade Layout) */}
      {screen === 'TITLE' && (
        <div className="scroll-touch pt-safe pb-safe relative z-10 flex h-dvh w-full flex-col overflow-x-hidden overflow-y-auto">
          <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-start gap-3 px-3 py-2.5 sm:px-6 sm:py-4 lg:justify-between lg:gap-4">
            {/* Top Bar: Player Level/XP Pill + Coins/Best + Chrome Install App + Settings */}
            <div className="flex w-full min-w-0 items-center justify-between gap-2">
              {/* Clickable Profile Pill */}
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  setOpenModal('profile');
                }}
                className="flex min-w-0 items-center gap-2 rounded-2xl border border-violet-300/25 bg-[#190B3D]/90 px-2.5 py-1.5 text-left text-white shadow-lg backdrop-blur-md transition-colors hover:border-amber-300/45 hover:bg-[#231052] sm:gap-2.5 sm:px-3"
              >
                <div className="relative shrink-0">
                  <div className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-amber-400 bg-[#2C1469] sm:h-10 sm:w-10">
                    <SkinAvatarSvg skinId={profile.skinId} size={24} />
                  </div>
                  <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-amber-400 text-slate-950">
                    <Crown className="h-2.5 w-2.5 fill-current" />
                  </span>
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1">
                    <span className="text-xs leading-none">{selectedCountry.flag}</span>
                    <span className="max-w-[84px] truncate font-display text-xs font-extrabold text-white sm:max-w-[120px] sm:text-sm">
                      {profile.name || 'Player'}
                    </span>
                    <span className="shrink-0 rounded-md bg-amber-400/20 px-1.5 py-0.5 font-mono-num text-[10px] font-extrabold text-amber-300">
                      Lv.{xpProgress.level}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center gap-1.5">
                    <div className="h-1.5 w-14 overflow-hidden rounded-full bg-[#09031C] sm:w-20">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-400"
                        style={{ width: `${xpProgress.pct}%` }}
                      />
                    </div>
                    <span className="text-[10px] font-semibold text-violet-200/80">
                      {account ? 'Saved' : 'Sign In'}
                    </span>
                  </div>
                </div>
              </button>

              {/* Right Utility Cluster: Coins + Best % + Install App + Online + Settings */}
              <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setOpenModal('profile');
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-violet-300/25 bg-[#190B3D]/90 px-2.5 text-[11px] font-extrabold text-white shadow-md backdrop-blur-md sm:h-10 sm:gap-2 sm:px-3 sm:text-xs"
                >
                  <Coins className="h-3.5 w-3.5 shrink-0 text-amber-400 sm:h-4 sm:w-4" />
                  <span className="font-mono-num text-amber-300">
                    {activeStats.coins.toLocaleString()}
                  </span>
                  <span className="hidden text-violet-400/60 sm:inline">|</span>
                  <span className="hidden font-mono-num text-cyan-300 sm:inline">
                    Best {activeStats.bestPct.toFixed(1)}%
                  </span>
                </button>

                <PWAInstallButton />

                <span
                  title={isOnline ? 'Online' : 'Offline Solo Ready'}
                  className="hidden h-10 items-center gap-1.5 rounded-xl border border-violet-300/20 bg-[#190B3D]/90 px-2.5 text-[11px] font-bold text-white sm:inline-flex"
                >
                  {isOnline ? (
                    <Wifi className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <WifiOff className="h-3.5 w-3.5 text-amber-400" />
                  )}
                  <span className="hidden md:inline">
                    {isOnline ? 'Online' : 'Offline'}
                  </span>
                </span>

                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setOpenModal('settings');
                  }}
                  aria-label="Settings"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-violet-300/25 bg-[#190B3D]/90 text-white shadow-md transition-colors hover:bg-[#2A1365] sm:h-10 sm:w-10"
                >
                  <Settings className="h-4 w-4 text-violet-200" />
                </button>
              </div>
            </div>

            {/* Center Focal Hero Grid */}
            <div className="grid w-full min-w-0 grid-cols-1 items-center gap-3.5 lg:my-auto lg:grid-cols-12 lg:gap-8">
              {/* Planet Showcase & Fighter Skin Card (Second on Mobile so Play Actions stay front-and-center) */}
              <motion.div
                initial={reducedMotion ? undefined : { opacity: 0, x: -12 }}
                animate={reducedMotion ? undefined : { opacity: 1, x: 0 }}
                transition={{ duration: 0.3 }}
                className="order-2 flex w-full min-w-0 flex-col justify-between gap-3 rounded-3xl border border-violet-300/25 bg-[#16093A]/85 p-3.5 text-white shadow-2xl backdrop-blur-md sm:gap-4 sm:p-5 lg:order-1 lg:col-span-6"
              >
                {/* Active Planet Row */}
                <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-3 w-3 shrink-0 rounded-full shadow-[0_0_10px_currentColor]"
                      style={{
                        backgroundColor: activeMap.planetVisual.atmosphere,
                        color: activeMap.planetVisual.atmosphere,
                      }}
                    />
                    <span className="truncate font-display text-sm font-extrabold text-white">
                      {activeMap.planetName}
                    </span>
                    <span className="hidden truncate text-xs font-semibold text-violet-200/75 sm:inline">
                      · {activeMap.planetType}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => stepSoloPlanet(-1)}
                      aria-label="Previous planet"
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/8 text-white hover:bg-white/15"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => stepSoloPlanet(1)}
                      aria-label="Next planet"
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/8 text-white hover:bg-white/15"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        setOpenModal('maps');
                      }}
                      className="inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-lg bg-sky-400 px-2.5 text-xs font-extrabold text-slate-950 transition-colors hover:bg-sky-300"
                    >
                      <Globe2 className="h-3.5 w-3.5" />
                      <span>3D Worlds</span>
                    </button>
                  </div>
                </div>

                <p className="line-clamp-2 text-xs leading-relaxed text-violet-100/85">
                  {activeMap.planetDescription}{' '}
                  <span className="font-mono-num text-cyan-300">
                    ({activeMap.planetGravity} · {activeMap.planetTemp})
                  </span>
                </p>

                {/* Active Fighter Skin & Power Card */}
                <div className="flex min-w-0 items-center justify-between gap-2.5 rounded-2xl border border-white/12 bg-[#0E052A]/85 p-2.5 sm:gap-3 sm:p-3">
                  <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
                    <div
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/20 sm:h-12 sm:w-12"
                      style={{ backgroundColor: `${activeSkin.fill}28` }}
                    >
                      <SkinAvatarSvg skinId={rankedSkinId} size={30} />
                    </div>
                    <div className="min-w-0">
                      <div className="truncate font-display text-xs font-extrabold text-white sm:text-sm">
                        {activeSkin.name} · Tier {activeSkin.powerTier}
                      </div>
                      <div className="flex items-center gap-1 text-[11px] font-semibold text-amber-300">
                        <Sparkles className="h-3 w-3 shrink-0" />
                        <span className="truncate">{activeSkin.powerName}</span>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setSkinsModalMode('ranked');
                      setOpenModal('skins');
                    }}
                    className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-violet-300/30 bg-violet-600/40 px-2.5 text-xs font-bold text-white transition-colors hover:bg-violet-500/60 sm:h-10 sm:px-3"
                  >
                    <Palette className="h-3.5 w-3.5 text-amber-300" />
                    <span>Skills Shop</span>
                  </button>
                </div>

                {/* Compact Solo Arena Options Strip */}
                <div className="grid min-w-0 grid-cols-2 gap-2">
                  <div className="flex h-9 min-w-0 rounded-xl border border-white/12 bg-[#0E052A]/85 p-1 sm:h-10">
                    {(['compact', 'standard', 'grand'] as ArenaSize[]).map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          setSoloSize(sz);
                        }}
                        className={`flex-1 truncate rounded-lg px-1 text-[11px] font-bold transition-colors ${
                          soloSize === sz
                            ? 'bg-violet-500 text-white'
                            : 'text-violet-200/70 hover:text-white'
                        }`}
                      >
                        {sz === 'compact' ? 'Small' : sz === 'standard' ? 'Med' : 'Large'}
                      </button>
                    ))}
                  </div>
                  <div className="flex h-9 min-w-0 rounded-xl border border-white/12 bg-[#0E052A]/85 p-1 sm:h-10">
                    {(['endless', 'timed'] as MatchMode[]).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          setSoloMode(m);
                        }}
                        className={`flex-1 truncate rounded-lg px-1 text-[11px] font-bold transition-colors ${
                          soloMode === m
                            ? 'bg-sky-500 text-slate-950'
                            : 'text-violet-200/70 hover:text-white'
                        }`}
                      >
                        {m === 'endless' ? 'Endless' : '3-Min'}
                      </button>
                    ))}
                  </div>
                </div>
              </motion.div>

              {/* Crown Logo + Primary Action Buttons (First on Mobile, Right Column on Desktop) */}
              <motion.div
                initial={reducedMotion ? undefined : { opacity: 0, x: 12 }}
                animate={reducedMotion ? undefined : { opacity: 1, x: 0 }}
                transition={{ duration: 0.3 }}
                className="order-1 flex w-full min-w-0 flex-col items-center text-center lg:order-2 lg:col-span-6"
              >
                <div className="mb-3 flex flex-col items-center sm:mb-5">
                  <Crown className="mb-1 h-8 w-8 fill-amber-400 text-amber-200 drop-shadow-[0_4px_12px_rgba(251,191,36,0.75)] sm:h-9 sm:w-9" />
                  <h1 className="font-display text-3xl font-extrabold tracking-tight text-white drop-shadow-[0_4px_0_rgba(12,5,38,0.9)] sm:text-5xl">
                    ChromaLoop
                  </h1>
                  <p className="mt-0.5 text-xs font-bold tracking-wide text-cyan-300 sm:mt-1 sm:text-sm">
                    Capture · Grow · Dominate
                  </p>
                </div>

                <div className="w-full max-w-sm space-y-2.5 sm:space-y-3">
                  {/* 1. Gold-Orange Primary Play Now (Solo AI — Works Offline!) */}
                  <button
                    type="button"
                    onClick={handleStartSolo}
                    className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-amber-200/50 bg-gradient-to-b from-amber-300 via-amber-400 to-orange-500 px-4 font-display text-base font-extrabold text-slate-950 shadow-[0_4px_0_#B45309] transition-all hover:brightness-105 active:translate-y-0.5 sm:h-14 sm:gap-2.5 sm:px-6 sm:text-lg"
                  >
                    <Play className="h-5 w-5 shrink-0 fill-current" />
                    <span className="truncate">Play Now {!isOnline && '(Offline AI)'}</span>
                  </button>

                  {/* 2. Sky-Blue Multiplayer */}
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setMpError(null);
                      fetchPublicRooms();
                      setOpenModal('multiplayer_hub');
                    }}
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-2xl border border-sky-200/40 bg-gradient-to-b from-sky-400 to-blue-600 px-4 font-display text-sm font-extrabold text-white shadow-[0_4px_0_#1D4ED8] transition-all hover:brightness-105 active:translate-y-0.5 sm:h-13 sm:gap-2.5 sm:px-6 sm:text-base"
                  >
                    <Globe className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" />
                    <span className="truncate">Multiplayer Arenas</span>
                  </button>

                  {/* 3. Emerald-Green Play With Friends + Bet Arena */}
                  <div className="grid w-full min-w-0 grid-cols-2 gap-2 sm:grid-cols-5 sm:gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        setMpError(null);
                        setOpenModal('friends_hub');
                      }}
                      className="flex h-11 min-w-0 items-center justify-center gap-1.5 rounded-2xl border border-emerald-200/40 bg-gradient-to-b from-emerald-400 to-emerald-600 px-3 font-display text-xs font-extrabold text-white shadow-[0_4px_0_#047857] transition-all hover:brightness-105 active:translate-y-0.5 sm:col-span-3 sm:h-13 sm:text-sm"
                    >
                      <Users className="h-4 w-4 shrink-0" />
                      <span className="truncate">Play With Friends</span>
                    </button>

                    <button
                      type="button"
                      disabled={!isOnline}
                      onClick={() => {
                        soundEngine.playUiClick();
                        setOpenModal('wager_create');
                      }}
                      className="flex h-11 min-w-0 items-center justify-center gap-1.5 rounded-2xl border border-amber-200/40 bg-[#261160]/95 px-3 font-display text-xs font-extrabold text-amber-300 shadow-[0_4px_0_#130638] transition-all hover:bg-[#32177D] active:translate-y-0.5 disabled:opacity-50 sm:col-span-2 sm:h-13"
                    >
                      <Banknote className="h-4 w-4 shrink-0 text-emerald-400" />
                      <span className="truncate">Bet Arena</span>
                    </button>
                  </div>
                </div>
              </motion.div>
            </div>

            {/* Sponsor Banner + Rewarded Points Ad */}
            <div className="mx-auto w-full max-w-3xl min-w-0">
              <AdBanner
                onWatchRewardedAd={() =>
                  setActiveAd({
                    kind: 'rewarded_boost',
                  })
                }
              />
            </div>

            {/* Bottom 4-Tile Arcade Navigation Dock */}
            <div className="mx-auto grid w-full max-w-3xl min-w-0 grid-cols-4 gap-2 sm:gap-3">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  setOpenModal('leaderboard');
                }}
                className="flex min-w-0 flex-col items-center justify-center gap-1 rounded-2xl border border-violet-300/25 bg-[#1B0C45]/92 px-1.5 py-2 text-white shadow-lg transition-transform hover:-translate-y-0.5 hover:border-amber-300/45 sm:px-2 sm:py-2.5"
              >
                <Trophy className="h-5 w-5 text-amber-400" />
                <span className="w-full truncate text-center text-[10px] font-bold sm:text-xs">
                  Leaderboard
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  setOpenModal('profile');
                }}
                className="flex min-w-0 flex-col items-center justify-center gap-1 rounded-2xl border border-violet-300/25 bg-[#1B0C45]/92 px-1.5 py-2 text-white shadow-lg transition-transform hover:-translate-y-0.5 hover:border-sky-300/45 sm:px-2 sm:py-2.5"
              >
                <User className="h-5 w-5 text-sky-300" />
                <span className="w-full truncate text-center text-[10px] font-bold sm:text-xs">
                  Profile
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  setOpenModal('settings');
                }}
                className="flex min-w-0 flex-col items-center justify-center gap-1 rounded-2xl border border-violet-300/25 bg-[#1B0C45]/92 px-1.5 py-2 text-white shadow-lg transition-transform hover:-translate-y-0.5 hover:border-violet-300/45 sm:px-2 sm:py-2.5"
              >
                <Settings className="h-5 w-5 text-violet-300" />
                <span className="w-full truncate text-center text-[10px] font-bold sm:text-xs">
                  Settings
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  setGuideInitialTab('rules');
                  setOpenModal('rules');
                }}
                className="flex min-w-0 flex-col items-center justify-center gap-1 rounded-2xl border border-violet-300/25 bg-[#1B0C45]/92 px-1.5 py-2 text-white shadow-lg transition-transform hover:-translate-y-0.5 hover:border-pink-300/45 sm:px-2 sm:py-2.5"
              >
                <HelpCircle className="h-5 w-5 text-pink-300" />
                <span className="w-full truncate text-center text-[10px] font-bold sm:text-xs">
                  How To Play
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Multiplayer Lobby */}
      {screen === 'LOBBY' && roomInfo && (
        <LobbyModal
          room={roomInfo}
          localPlayerId={localMpId}
          isAdmin={isRoomAdmin}
          mpesaFeedback={mpesaFeedback}
          chatMessages={chatMessages}
          voice={voiceState}
          onSendChat={handleSendChat}
          onJoinVoice={handleJoinVoice}
          onLeaveVoice={handleLeaveVoice}
          onToggleVoiceMute={handleToggleVoiceMute}
          onToggleVoiceDeafen={handleToggleVoiceDeafen}
          onRetryVoicePlayback={handleRetryVoicePlayback}
          onUpdateSettings={(nextSettings: Partial<RoomSettings>) => {
            if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN && adminTokenRef.current) {
              wsRef.current.send(
                JSON.stringify({
                  type: 'update_room_settings',
                  adminToken: adminTokenRef.current,
                  settings: nextSettings,
                })
              );
            }
          }}
          onSubmitMpesaClaim={handleSubmitMpesaClaim}
          onTriggerStkPush={handleTriggerStkPush}
          onSubmitSideBet={handleSubmitSideBet}
          onAdminCommand={handleAdminCommand}
          onSetSeatPayment={handleSetSeatPayment}
          onReviewMpesaClaim={handleReviewMpesaClaim}
          onReviewSideBet={handleReviewSideBet}
          onHostSeedStake={handleHostSeedStake}
          onOpenPrivateSkins={() => {
            setSkinsModalMode('private');
            setOpenModal('skins');
          }}
          onStartMatch={() => {
            if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN && adminTokenRef.current) {
              wsRef.current.send(
                JSON.stringify({
                  type: 'start_match',
                  adminToken: adminTokenRef.current,
                })
              );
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
          skinId={rankedSkinId}
          settings={settings}
          arenaSize={soloSize}
          speedMode="normal"
          matchMode={soloMode}
          botCount={soloSize === 'compact' ? 5 : soloSize === 'grand' ? 10 : 7}
          paused={paused || openModal !== 'none' || activeAd !== null}
          onTogglePause={() => {
            if (!matchSummary && !activeAd) setPaused((p) => !p);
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
          skinId={roomInfo?.settings.roomKind !== 'public' ? privateSkinId : rankedSkinId}
          settings={settings}
          localPlayerId={localMpId}
          room={roomInfo}
          isAdmin={isRoomAdmin}
          mpesaFeedback={mpesaFeedback}
          initialWorld={initialMpWorld}
          latestWorldTickRef={latestWorldTickRef}
          pendingWorldTicksRef={pendingMpTicksRef}
          pingMs={pingMs}
          chatMessages={chatMessages}
          voice={voiceState}
          onSendChat={handleSendChat}
          onJoinVoice={handleJoinVoice}
          onLeaveVoice={handleLeaveVoice}
          onToggleVoiceMute={handleToggleVoiceMute}
          onToggleVoiceDeafen={handleToggleVoiceDeafen}
          onRetryVoicePlayback={handleRetryVoicePlayback}
          onAdminCommand={handleAdminCommand}
          onSetSeatPayment={handleSetSeatPayment}
          onReviewMpesaClaim={handleReviewMpesaClaim}
          onReviewSideBet={handleReviewSideBet}
          onHostSeedStake={handleHostSeedStake}
          onSubmitMpesaClaim={handleSubmitMpesaClaim}
          onTriggerStkPush={handleTriggerStkPush}
          onSubmitSideBet={handleSubmitSideBet}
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
          paused={paused || openModal !== 'none' || activeAd !== null}
          onTogglePause={() => {
            if (!matchSummary && !activeAd) setPaused((p) => !p);
          }}
          onToggleMute={handleToggleMute}
          onMatchEnd={() => {}}
        />
      )}

      {/* Pause Modal */}
      {paused && (screen === 'PLAYING_SOLO' || screen === 'PLAYING_MP') && !matchSummary && openModal === 'none' && !activeAd && (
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
          lastRewards={lastMatchRewards}
          adBoostClaimed={adBoostClaimed}
          onWatchRewardedAd={() => setActiveAd({ kind: 'rewarded_boost' })}
          onPlayAgain={() => {
            setMatchSummary(null);
            if (matchSummary.mode === 'multiplayer') {
              if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
                if (isRoomAdmin && adminTokenRef.current) {
                  wsRef.current.send(
                    JSON.stringify({
                      type: 'return_to_lobby',
                      adminToken: adminTokenRef.current,
                    })
                  );
                }
                setScreen('LOBBY');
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
      {openModal === 'profile' && (
        <ProfileModal
          profile={profile}
          account={account}
          guestStats={guestStats}
          authToken={authToken}
          isOnline={isOnline}
          onUpdateLocalProfile={updateProfile}
          onAuthSuccess={(token, acc) => {
            setAuthToken(token);
            setAccount(acc);
            const synced = {
              name: acc.nickname,
              countryCode: acc.countryCode,
              skinId: acc.skinId,
            };
            setProfile(synced);
            saveProfile(synced);
          }}
          onSignedOut={() => {
            setAuthToken(null);
            setAccount(null);
          }}
          onOpenSkins={() => {
            setSkinsModalMode('ranked');
            setOpenModal('skins');
          }}
          onWatchRewardedAd={() => setActiveAd({ kind: 'rewarded_boost' })}
          onClose={() => setOpenModal('none')}
        />
      )}

      {openModal === 'multiplayer_hub' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#09041A]/80 p-3 backdrop-blur-xs sm:p-4">
          <div className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-violet-300/25 bg-gradient-to-b from-[#231156] via-[#170B3D] to-[#11072F] text-white shadow-2xl">
            <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <Globe className="h-5 w-5 text-sky-400" />
                <div>
                  <h2 className="font-display text-lg font-extrabold text-white">
                    Multiplayer Arenas
                  </h2>
                  <p className="text-[11px] text-violet-200/80">
                    Join an open public arena or enter a private room code
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpenModal('none')}
                aria-label="Close multiplayer modal"
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/8 text-white hover:bg-white/15"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="scroll-touch min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
              {!isOnline && (
                <div className="rounded-2xl border border-amber-400/35 bg-amber-500/15 p-3 text-xs font-semibold text-amber-200">
                  You are currently offline. Connect to internet to join online rooms, or click Play Now for Offline Solo AI.
                </div>
              )}

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={!isOnline}
                  onClick={() => {
                    setOpenModal('none');
                    handleQuickMatch();
                  }}
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl border border-sky-200/35 bg-gradient-to-b from-sky-400 to-blue-600 px-4 font-display text-sm font-extrabold text-white shadow-[0_3px_0_#1D4ED8] disabled:opacity-50"
                >
                  <Globe className="h-4 w-4" />
                  <span>Quick Join Public Room</span>
                </button>
                <button
                  type="button"
                  disabled={!isOnline}
                  onClick={() => {
                    setOpenModal('none');
                    handleCreateRoom();
                  }}
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl border border-emerald-200/35 bg-gradient-to-b from-emerald-400 to-emerald-600 px-4 font-display text-sm font-extrabold text-white shadow-[0_3px_0_#047857] disabled:opacity-50"
                >
                  <Lock className="h-4 w-4" />
                  <span>Create Private (0 Bots)</span>
                </button>
              </div>

              <div className="flex h-11 overflow-hidden rounded-2xl border border-white/15 bg-[#11062E]">
                <input
                  type="text"
                  maxLength={8}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                  placeholder="ENTER ROOM CODE"
                  className="w-full min-w-0 bg-transparent px-4 font-mono-num text-xs font-extrabold tracking-widest text-white uppercase outline-none placeholder:font-sans placeholder:font-medium placeholder:tracking-normal placeholder:text-violet-300/50"
                />
                <button
                  type="button"
                  disabled={!isOnline}
                  onClick={() => {
                    setOpenModal('none');
                    handleJoinRoom();
                  }}
                  className="flex items-center gap-1.5 bg-amber-400 px-5 font-display text-xs font-extrabold text-slate-950 hover:bg-amber-300 disabled:opacity-50"
                >
                  <span>Join</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>

              {mpError && (
                <p className="text-xs font-semibold text-red-300">{mpError}</p>
              )}

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-violet-200">
                    Open Arenas ({MAX_ROOM_PLAYERS} Max Players)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      fetchPublicRooms();
                    }}
                    className="inline-flex h-8 items-center gap-1 rounded-lg bg-white/8 px-2.5 text-xs font-semibold text-violet-200 hover:bg-white/15"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${loadingRooms ? 'animate-spin' : ''}`} />
                    <span>Refresh</span>
                  </button>
                </div>

                <div className="divide-y divide-white/10 rounded-2xl border border-white/12 bg-[#11062E]">
                  {publicRooms.length === 0 ? (
                    <div className="px-4 py-6 text-center text-xs text-violet-200/75">
                      No public lobbies open right now — click Quick Join Public Room above to start one.
                    </div>
                  ) : (
                    publicRooms.map((r) => (
                      <div key={r.code} className="flex items-center justify-between gap-2 px-4 py-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 text-xs font-bold text-white">
                            <span className="font-mono-num text-cyan-300">{r.code}</span>
                            <span className="text-violet-400">·</span>
                            <span className="truncate">{getMapById(r.settings.mapId).name}</span>
                            {r.settings.wager.enabled && (
                              <span className="rounded bg-amber-400/20 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-amber-300">
                                KES {r.settings.wager.entryFeeKes}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] capitalize text-violet-200/75">
                            {r.settings.arenaShape} · {r.players.length}/{r.maxPlayers || MAX_ROOM_PLAYERS} players
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setOpenModal('none');
                            handleJoinRoom(r.code);
                          }}
                          className="inline-flex h-9 shrink-0 items-center rounded-xl bg-emerald-500 px-3.5 text-xs font-extrabold text-slate-950 hover:bg-emerald-400"
                        >
                          Join
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {openModal === 'friends_hub' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#09041A]/80 p-3 backdrop-blur-xs sm:p-4">
          <div className="w-full max-w-md overflow-hidden rounded-3xl border border-violet-300/25 bg-gradient-to-b from-[#231156] via-[#170B3D] to-[#11072F] text-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <Users className="h-5 w-5 text-emerald-400" />
                <div>
                  <h2 className="font-display text-lg font-extrabold text-white">
                    Play With Friends
                  </h2>
                  <p className="text-[11px] text-violet-200/80">
                    100% Real Players Only · Zero AI Bots
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpenModal('none')}
                aria-label="Close friends modal"
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/8 text-white hover:bg-white/15"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 p-5">
              <button
                type="button"
                disabled={!isOnline}
                onClick={() => {
                  setOpenModal('none');
                  handleCreateRoom();
                }}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-emerald-200/40 bg-gradient-to-b from-emerald-400 to-emerald-600 px-4 font-display text-sm font-extrabold text-white shadow-[0_4px_0_#047857] transition-all hover:brightness-105 disabled:opacity-50"
              >
                <Lock className="h-4 w-4" />
                <span>Create Private Room (0 Bots)</span>
              </button>

              <button
                type="button"
                disabled={!isOnline}
                onClick={() => setOpenModal('wager_create')}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-amber-200/40 bg-gradient-to-b from-amber-300 to-orange-500 px-4 font-display text-sm font-extrabold text-slate-950 shadow-[0_4px_0_#B45309] transition-all hover:brightness-105 disabled:opacity-50"
              >
                <Banknote className="h-4 w-4" />
                <span>Host M-Pesa Wager Room</span>
              </button>

              <div className="space-y-2 border-t border-white/10 pt-4">
                <div className="text-xs font-bold text-violet-200">
                  Have a friend&apos;s room code?
                </div>
                <div className="flex h-11 overflow-hidden rounded-2xl border border-white/15 bg-[#11062E]">
                  <input
                    type="text"
                    maxLength={8}
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                    placeholder="ENTER CODE (E.G. 7F3KQ)"
                    className="w-full min-w-0 bg-transparent px-4 font-mono-num text-xs font-extrabold tracking-widest text-white uppercase outline-none placeholder:font-sans placeholder:font-medium placeholder:tracking-normal placeholder:text-violet-300/50"
                  />
                  <button
                    type="button"
                    disabled={!isOnline}
                    onClick={() => {
                      setOpenModal('none');
                      handleJoinRoom();
                    }}
                    className="flex items-center gap-1.5 bg-sky-400 px-5 font-display text-xs font-extrabold text-slate-950 hover:bg-sky-300 disabled:opacity-50"
                  >
                    <span>Join</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
                {mpError && (
                  <p className="text-xs font-semibold text-red-300">{mpError}</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {openModal === 'skins' && (
        <SkinsModal
          mode={skinsModalMode}
          selectedSkinId={skinsModalMode === 'private' ? privateSkinId : rankedSkinId}
          coins={activeStats.coins}
          playerLevel={xpProgress.level}
          unlockedSkins={activeStats.unlockedSkins}
          onSelectSkin={(skinId) => {
            if (skinsModalMode === 'private') {
              setPrivateSkinId(skinId);
              if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
                wsRef.current.send(
                  JSON.stringify({
                    type: 'update_player',
                    name: profile.name.trim() || 'Player',
                    countryCode: profile.countryCode,
                    skinId,
                  })
                );
              }
            } else {
              updateProfile(profile.name, profile.countryCode, skinId);
            }
          }}
          onUnlockSkill={handleUnlockRankedSkill}
          onWatchAdForCoins={() => setActiveAd({ kind: 'rewarded_boost' })}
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
        <LeaderboardModal
          playerName={profile.name}
          playerSkinId={profile.skinId}
          playerCountryCode={profile.countryCode}
          account={account}
          guestStats={guestStats}
          onClose={() => setOpenModal('none')}
        />
      )}

      {openModal === 'wager_create' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#09041A]/80 p-3 backdrop-blur-xs sm:p-4">
          <div className="scroll-touch flex max-h-[92dvh] w-full max-w-md flex-col overflow-y-auto rounded-3xl border border-violet-300/25 bg-gradient-to-b from-[#231156] via-[#170B3D] to-[#11072F] p-5 text-white shadow-2xl sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/20 text-amber-300">
                  <Banknote className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="font-display text-lg font-extrabold text-white">
                    Create Betting Arena
                  </h2>
                  <p className="text-[11px] text-violet-200/80">
                    Free friendly betting (0 KES) or optional M-Pesa stakes
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpenModal('none')}
                aria-label="Close wager setup"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/8 text-violet-200 hover:bg-white/15"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              {/* Quick Mode Presets: Free Betting vs M-Pesa Stakes */}
              <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#0D0526] p-1">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setWagerEntryKes('0');
                  }}
                  className={`h-9 rounded-lg text-xs font-extrabold transition-colors ${
                    Number(wagerEntryKes) === 0
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-violet-200/80 hover:text-white'
                  }`}
                >
                  Free Betting (0 KES)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    if (Number(wagerEntryKes) === 0) setWagerEntryKes('100');
                  }}
                  className={`h-9 rounded-lg text-xs font-extrabold transition-colors ${
                    Number(wagerEntryKes) > 0
                      ? 'bg-amber-400 text-slate-950'
                      : 'text-violet-200/80 hover:text-white'
                  }`}
                >
                  M-Pesa Stakes
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-violet-200">
                    Entry Fee (0 = Free)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100000}
                    value={wagerEntryKes}
                    onChange={(e) => setWagerEntryKes(e.target.value)}
                    className="h-10 w-full rounded-xl border border-white/15 bg-[#120732] px-3 font-mono-num text-sm font-bold text-white outline-none focus:border-amber-400"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-violet-200">
                    Admin M-Pesa Number
                  </label>
                  <input
                    type="tel"
                    maxLength={20}
                    value={wagerPhone}
                    onChange={(e) => setWagerPhone(e.target.value)}
                    placeholder="0712 345 678"
                    className="h-10 w-full rounded-xl border border-white/15 bg-[#120732] px-3 font-mono-num text-sm font-bold text-white outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-violet-200">
                  M-Pesa Recipient / Till Name
                </label>
                <input
                  type="text"
                  maxLength={20}
                  value={wagerRecipient}
                  onChange={(e) => setWagerRecipient(e.target.value)}
                  className="h-10 w-full rounded-xl border border-white/15 bg-[#120732] px-3 text-sm font-semibold text-white outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <div className="mb-1 text-xs font-semibold text-violet-200">
                  Win Condition
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'timed_highest', label: '3-Min Area' },
                      { id: 'target_pct', label: 'First 40%' },
                      { id: 'last_standing', label: 'Last Standing' },
                    ] as Array<{ id: WagerWinRule; label: string }>
                  ).map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        setWagerWinRule(r.id);
                      }}
                      className={`h-9 rounded-xl border text-xs font-bold transition-colors ${
                        wagerWinRule === r.id
                          ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                          : 'border-white/15 bg-[#120732] text-violet-200 hover:bg-white/10'
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-1 text-xs font-semibold text-violet-200">
                  Prize Pot Split
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'winner_all', label: '100% Winner' },
                      { id: 'top_two', label: '80/20 Top 2' },
                      { id: 'host_cut_10', label: '90/10 Host' },
                    ] as Array<{ id: PayoutSplit; label: string }>
                  ).map((sp) => (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        setWagerSplit(sp.id);
                      }}
                      className={`h-9 rounded-xl border text-xs font-bold transition-colors ${
                        wagerSplit === sp.id
                          ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                          : 'border-white/15 bg-[#120732] text-violet-200 hover:bg-white/10'
                      }`}
                    >
                      {sp.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setWagerAdminPlays((v) => !v);
                  }}
                  className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-[#120732] px-2.5 text-xs font-bold text-white hover:bg-white/10"
                >
                  <Crown className="h-3.5 w-3.5 text-amber-400" />
                  <span>{wagerAdminPlays ? 'Play + Admin' : 'Referee Only'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setWagerListedPublic((v) => !v);
                  }}
                  className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-[#120732] px-2.5 text-xs font-bold text-white hover:bg-white/10"
                >
                  {wagerListedPublic ? (
                    <>
                      <Globe className="h-3.5 w-3.5 text-emerald-400" /> Listed Publicly
                    </>
                  ) : (
                    <>
                      <Lock className="h-3.5 w-3.5 text-amber-400" /> Code-Only
                    </>
                  )}
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={handleCreateWagerRoom}
              className="mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-amber-200/40 bg-gradient-to-b from-amber-300 to-orange-500 font-display text-sm font-extrabold text-slate-950 shadow-[0_4px_0_#B45309] transition-all hover:brightness-105"
            >
              <Banknote className="h-4 w-4" />
              <span>Open Betting Arena</span>
            </button>
          </div>
        </div>
      )}

      {openModal === 'rules' && (
        <HowToPlayModal
          initialTab={guideInitialTab}
          onClose={() => setOpenModal('none')}
        />
      )}

      {/* Launch / Win / Loss / Rewarded Ad Interstitial Overlay */}
      {activeAd && (
        <AdInterstitialModal
          kind={activeAd.kind}
          matchWon={activeAd.matchWon}
          onComplete={(rewarded) => {
            const after = activeAd.onAfter;
            const kind = activeAd.kind;
            setActiveAd(null);
            if (kind === 'rewarded_boost' && rewarded) {
              handleClaimRewardedAd();
            }
            if (after) after();
          }}
        />
      )}
    </div>
  );
}
