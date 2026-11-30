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
  RoomInfo,
  RoomSettings,
  VoicePeerState,
  WagerWinRule,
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
import { RoomVoiceClient, VoiceSignalPayload } from './game/voice';
import { VoiceControlState } from './components/CommsWidget';
import { GameArena } from './components/GameArena';
import { LoadingScreen } from './components/LoadingScreen';
import { SkinsModal } from './components/SkinsModal';
import { MapsModal } from './components/MapsModal';
import { SettingsModal } from './components/SettingsModal';
import { LeaderboardModal } from './components/LeaderboardModal';
import { LobbyModal } from './components/LobbyModal';
import { EndMatchModal, PauseModal } from './components/EndMatchModal';
import { PlanetWorld3D } from './components/PlanetWorld3D';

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
    'none' | 'skins' | 'maps' | 'settings' | 'leaderboard' | 'rules' | 'wager_create'
  >('none');
  const [paused, setPaused] = useState(false);
  const [matchSummary, setMatchSummary] = useState<MatchSummary | null>(null);

  // Public rooms browser
  const [publicRooms, setPublicRooms] = useState<RoomInfo[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(false);

  // M-Pesa Wager Room quick-setup state
  const [wagerEntryKes, setWagerEntryKes] = useState('100');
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
              setScreen('PLAYING_MP');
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
              setMatchSummary(summary);
              if (local && local.score > 0) {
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
  }, [profile.countryCode, profile.name, profile.skinId, resetCommsState, submitLeaderboardScore]);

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
    adminTokenRef.current = null;
    setIsRoomAdmin(false);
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
          skinId: profile.skinId,
          mapId: soloMapId,
          arenaShape: soloShape,
          roomKind: 'wager',
          isPublic: wagerListedPublic,
          botCount: 0,
          wager: {
            enabled: true,
            entryFeeKes: Math.max(10, Math.min(100000, Number(wagerEntryKes) || 100)),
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
      await voiceClientRef.current.start(localMpIdRef.current);
      setVoiceJoined(true);
      setVoiceMuted(false);
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'voice_join', muted: false }));
      }
    } catch {
      setVoiceError('Allow microphone access in your browser to talk live.');
    }
  }, []);

  const handleLeaveVoice = useCallback(() => {
    voiceClientRef.current?.stop();
    setVoiceJoined(false);
    setVoiceMuted(false);
    setSpeakingIds(new Set());
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'voice_leave' }));
    }
  }, []);

  const handleToggleVoiceMute = useCallback(() => {
    const nextMuted = !voiceMuted;
    voiceClientRef.current?.setMuted(nextMuted);
    setVoiceMuted(nextMuted);
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'voice_mute', muted: nextMuted }));
    }
  }, [voiceMuted]);

  const handleToggleVoiceDeafen = useCallback(() => {
    const nextDeafened = !voiceDeafened;
    voiceClientRef.current?.setDeafened(nextDeafened);
    setVoiceDeafened(nextDeafened);
  }, [voiceDeafened]);

  const voiceState = useMemo<VoiceControlState>(
    () => ({
      joined: voiceJoined,
      muted: voiceMuted,
      deafened: voiceDeafened,
      error: voiceError,
      peers: voicePeers,
      speakingIds,
    }),
    [voiceJoined, voiceMuted, voiceDeafened, voiceError, voicePeers, speakingIds]
  );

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
    <div className="relative h-dvh w-screen overflow-hidden">
      {/* Loading Screen */}
      {screen === 'LOADING' && (
        <LoadingScreen
          arenaTheme={settings.arenaTheme}
          onReady={() => setScreen('TITLE')}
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
                'linear-gradient(180deg, rgba(4,6,14,0.45) 0%, rgba(4,6,14,0.18) 42%, rgba(4,6,14,0.72) 100%)',
            }}
          />
        </div>
      )}

      {/* Title Screen */}
      {screen === 'TITLE' && (
        <div className="scroll-touch pt-safe pb-safe relative z-10 flex h-dvh w-full flex-col overflow-y-auto">
          <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-between gap-3.5 px-3.5 py-3 sm:gap-4 sm:p-6 lg:p-7">
            {/* Top Utility Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-300 sm:gap-2 sm:text-xs">
                <span>{SKINS.length} Skins</span>
                <span aria-hidden="true">·</span>
                <span>{MAPS.length} 3D Planets</span>
                <span aria-hidden="true">·</span>
                <span>{MAX_ROOM_PLAYERS}-Player Rooms</span>
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setOpenModal('rules');
                  }}
                  aria-label="How to Play"
                  className="inline-flex h-10 min-w-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-white/15 bg-slate-900/90 px-2.5 text-xs font-semibold text-slate-100 shadow-sm transition-colors hover:bg-slate-800 sm:px-3"
                >
                  <HelpCircle className="h-4 w-4 shrink-0 text-sky-400" />
                  <span className="hidden sm:inline">How to Play</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setOpenModal('leaderboard');
                  }}
                  className="inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-white/15 bg-slate-900/90 px-2.5 text-xs font-semibold text-slate-100 shadow-sm transition-colors hover:bg-slate-800 sm:px-3.5"
                >
                  <Trophy className="h-4 w-4 shrink-0 text-amber-400" />
                  <span>Ranks</span>
                  <span className="hidden sm:inline">· Board</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setOpenModal('settings');
                  }}
                  className="inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-white/15 bg-slate-900/90 px-2.5 text-xs font-semibold text-slate-100 shadow-sm transition-colors hover:bg-slate-800 sm:px-3.5"
                >
                  <Settings className="h-4 w-4 shrink-0 text-slate-300" />
                  <span>Settings</span>
                </button>
              </div>
            </div>

            {/* Center Brand Lockup + Active 3D Planet Lore Banner + Main Deck */}
            <div className="my-auto flex w-full flex-col items-center gap-3 sm:gap-4">
              <motion.div
                initial={reducedMotion ? undefined : { opacity: 0, y: -10 }}
                animate={reducedMotion ? undefined : { opacity: 1, y: 0 }}
                transition={{ duration: 0.35 }}
                className="flex flex-col items-center text-center"
              >
                <div className="mb-1.5 flex items-center gap-2.5 sm:gap-3">
                  <svg width="38" height="38" viewBox="0 0 88 88" fill="none" aria-hidden="true" className="shrink-0 sm:h-[42px] sm:w-[42px]">
                    <rect x="8" y="14" width="32" height="32" rx="8" fill="#B91C1C" />
                    <rect x="8" y="8" width="32" height="32" rx="8" fill="#EF4444" />
                    <rect x="48" y="14" width="32" height="32" rx="8" fill="#1D4ED8" />
                    <rect x="48" y="8" width="32" height="32" rx="8" fill="#2563EB" />
                    <rect x="8" y="54" width="32" height="28" rx="8" fill="#047857" />
                    <rect x="8" y="48" width="32" height="28" rx="8" fill="#10B981" />
                    <rect x="48" y="54" width="32" height="28" rx="8" fill="#B45309" />
                    <rect x="48" y="48" width="32" height="28" rx="8" fill="#F59E0B" />
                  </svg>
                  <h1 className="font-display text-3xl font-extrabold tracking-tight text-balance text-white sm:text-5xl">
                    ChromaLoop
                  </h1>
                </div>
                <p className="max-w-lg text-xs text-balance text-slate-300 sm:text-sm">
                  Draw smooth territory loops across planetary worlds, cut opponent lines, and chat or talk live.
                </p>
              </motion.div>

              {/* Active Background Planet Lore Card */}
              <motion.div
                initial={reducedMotion ? undefined : { opacity: 0, y: 8 }}
                animate={reducedMotion ? undefined : { opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: 0.05 }}
                className="flex w-full flex-col justify-between gap-2.5 rounded-2xl border border-white/15 bg-slate-950/90 px-4 py-3 text-white shadow-xl sm:flex-row sm:items-center"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: activeMap.planetVisual.atmosphere }}
                    />
                    <span className="font-display text-sm font-bold text-white">
                      {activeMap.planetName}
                    </span>
                    <span className="text-xs text-slate-400">
                      · {activeMap.planetType} · {activeMap.planetGravity} · {activeMap.planetTemp}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-300">
                    {activeMap.planetDescription}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => stepSoloPlanet(-1)}
                    aria-label="Previous planet"
                    className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-slate-900 text-slate-200 transition-colors hover:bg-slate-800"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => stepSoloPlanet(1)}
                    aria-label="Next planet"
                    className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-slate-900 text-slate-200 transition-colors hover:bg-slate-800"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setOpenModal('maps');
                    }}
                    className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-xl bg-sky-500 px-3.5 text-xs font-bold text-slate-950 transition-colors hover:bg-sky-400"
                  >
                    <Globe2 className="h-4 w-4 shrink-0" />
                    <span>3D Worlds</span>
                  </button>
                </div>
              </motion.div>

              <motion.div
                initial={reducedMotion ? undefined : { opacity: 0, y: 12 }}
                animate={reducedMotion ? undefined : { opacity: 1, y: 0 }}
                transition={{ type: 'spring', stiffness: 280, damping: 26, delay: 0.08 }}
                className="w-full overflow-hidden rounded-2xl border border-white/15 bg-white/95 shadow-2xl dark:bg-slate-900/95"
              >
                <div className="grid grid-cols-1 divide-y divide-slate-200 lg:grid-cols-12 lg:divide-x lg:divide-y-0 dark:divide-slate-800">
                  {/* Left Column: Player Identity, Arena Config & Primary Launch */}
                  <div className="flex flex-col justify-between p-3.5 sm:p-5 lg:col-span-7">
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
                          aria-label="Choose skin avatar"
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
                          <Palette className="h-4 w-4 shrink-0" style={{ color: activeSkin.fill }} />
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
                            <span className="mr-2 shrink-0 text-base leading-none" aria-hidden="true">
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
                          className="flex h-11 min-w-0 items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 text-left transition-colors hover:border-blue-500 sm:col-span-7 dark:border-slate-700 dark:bg-slate-800"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <span
                              className="h-3.5 w-3.5 shrink-0 rounded-full"
                              style={{
                                background: `radial-gradient(circle at 30% 30%, ${activeMap.planetVisual.accent}, ${activeMap.planetVisual.primary})`,
                              }}
                            />
                            <div className="min-w-0">
                              <div className="truncate text-xs font-bold text-slate-900 dark:text-white">
                                {activeMap.name} ·{' '}
                                {ARENA_SHAPES.find((s) => s.id === soloShape)?.label || soloShape}
                              </div>
                              <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                                {activeSkin.powerName} ({activeSkin.name})
                              </div>
                            </div>
                          </div>
                          <span className="shrink-0 whitespace-nowrap text-xs font-semibold text-blue-600 dark:text-blue-400">
                            3D Map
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
                              className={`flex-1 whitespace-nowrap rounded-lg text-[11px] font-semibold transition-colors ${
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
                              className={`flex-1 whitespace-nowrap rounded-lg text-[11px] font-semibold transition-colors ${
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
                        <Play className="h-4 w-4 shrink-0 fill-current" />
                        <span>Play Solo</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleQuickMatch}
                        className="inline-flex h-12 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-emerald-600 px-4 font-display text-sm font-bold text-white shadow-sm transition-colors hover:bg-emerald-700 active:scale-[0.99]"
                      >
                        <Globe className="h-4 w-4 shrink-0" />
                        <span>Join Public</span>
                      </button>
                    </div>
                  </div>

                  {/* Right Column: Open Public Rooms (8 Max) & Friend Room Codes */}
                  <div className="flex flex-col justify-between p-3.5 sm:p-5 lg:col-span-5">
                    <div>
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                          <Globe className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                          <span className="truncate">Public Rooms ({MAX_ROOM_PLAYERS} Max)</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            fetchPublicRooms();
                          }}
                          aria-label="Refresh public rooms"
                          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                        >
                          <RefreshCw className={`h-3.5 w-3.5 ${loadingRooms ? 'animate-spin' : ''}`} />
                        </button>
                      </div>

                      <div className="scroll-touch max-h-36 space-y-2 overflow-y-auto pr-0.5 sm:max-h-40">
                        {publicRooms.length === 0 ? (
                          <div className="rounded-xl border border-dashed border-slate-200 px-3 py-4 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                            Tap Join Public to launch an open {MAX_ROOM_PLAYERS}-player arena.
                          </div>
                        ) : (
                          publicRooms.map((r) => (
                            <div
                              key={r.code}
                              className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/70"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                                  <span className="shrink-0 font-mono-num">{r.code}</span>
                                  <span className="text-slate-400">·</span>
                                  <span className="truncate font-medium">
                                    {getMapById(r.settings.mapId).name}
                                  </span>
                                  {r.settings.wager.enabled && (
                                    <span className="shrink-0 rounded bg-amber-500/20 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-amber-700 dark:text-amber-300">
                                      KES {r.settings.wager.entryFeeKes}
                                    </span>
                                  )}
                                </div>
                                <div className="truncate text-[11px] capitalize text-slate-500 dark:text-slate-400">
                                  {r.settings.arenaShape} · {r.players.length}/{r.maxPlayers || MAX_ROOM_PLAYERS} players
                                  {r.settings.wager.enabled ? ` · Pot KES ${r.wagerState.totalPotKes}` : ''}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleJoinRoom(r.code)}
                                className={`inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-lg px-3 text-xs font-semibold transition-colors ${
                                  r.settings.wager.enabled
                                    ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                                    : 'bg-emerald-600 text-white hover:bg-emerald-700'
                                }`}
                              >
                                Join
                              </button>
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    <div className="mt-3.5 border-t border-slate-200 pt-3.5 dark:border-slate-800">
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                          <Lock className="h-3.5 w-3.5 text-emerald-500" />
                          <span>Private & M-Pesa Wager Rooms</span>
                        </span>
                        <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                          0 AI Bots
                        </span>
                      </div>
                      <p className="mb-2 text-[11px] text-slate-500 dark:text-slate-400">
                        Play private with friends, or host an M-Pesa Wager Arena where you control gameplay & payouts.
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={handleCreateRoom}
                          className="inline-flex h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                        >
                          <Users className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
                          <span>Create Private</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            setOpenModal('wager_create');
                          }}
                          className="inline-flex h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-amber-500 px-3 text-xs font-bold text-slate-950 shadow-xs transition-colors hover:bg-amber-400"
                        >
                          <Banknote className="h-4 w-4 shrink-0" />
                          <span>M-Pesa Wager</span>
                        </button>
                      </div>

                      <div className="mt-2 flex h-11 overflow-hidden rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800">
                        <input
                          type="text"
                          maxLength={8}
                          value={joinCode}
                          onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                          placeholder="ENTER ROOM CODE"
                          className="w-full min-w-0 bg-transparent px-3 font-mono-num text-xs font-bold tracking-wider text-slate-900 uppercase outline-none placeholder:font-sans placeholder:font-medium placeholder:tracking-normal placeholder:text-slate-400 dark:text-white"
                        />
                        <button
                          type="button"
                          onClick={() => handleJoinRoom()}
                          aria-label="Join Room"
                          className="flex items-center gap-1.5 bg-slate-900 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700"
                        >
                          <span>Join</span>
                          <ArrowRight className="h-4 w-4" />
                        </button>
                      </div>

                      {mpError && (
                        <p className="mt-2 text-center text-xs font-medium text-red-600 dark:text-red-400">
                          {mpError}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </motion.div>
            </div>

            {/* Flat Control Hint Footer */}
            <div className="text-center text-[11px] font-medium text-slate-300/90 sm:text-xs">
              Touch / Mouse / WASD / Gamepad Move · Space / Button Dash · E / 2xTap Skill · Voice & Chat in Rooms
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
          onReviewMpesaClaim={handleReviewMpesaClaim}
          onReviewSideBet={handleReviewSideBet}
          onHostSeedStake={handleHostSeedStake}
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
          onAdminCommand={handleAdminCommand}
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

      {openModal === 'wager_create' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/70 p-3 sm:p-4">
          <div className="scroll-touch flex max-h-[92dvh] w-full max-w-md flex-col overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-6 dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-300">
                  <Banknote className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    Create M-Pesa Wager Arena
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Admin-controlled stakes, live bets & paid player spots
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpenModal('none')}
                aria-label="Close wager setup"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Entry Fee (KES)
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={100000}
                    value={wagerEntryKes}
                    onChange={(e) => setWagerEntryKes(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono-num text-sm font-bold text-slate-900 outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Your M-Pesa Number
                  </label>
                  <input
                    type="tel"
                    maxLength={20}
                    value={wagerPhone}
                    onChange={(e) => setWagerPhone(e.target.value)}
                    placeholder="0712 345 678"
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono-num text-sm font-bold text-slate-900 outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  M-Pesa Recipient / Till Name
                </label>
                <input
                  type="text"
                  maxLength={20}
                  value={wagerRecipient}
                  onChange={(e) => setWagerRecipient(e.target.value)}
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-900 outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <div className="mb-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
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
                          ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                          : 'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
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
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : 'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-300'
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
                  className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-bold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <Crown className="h-3.5 w-3.5 text-amber-500" />
                  <span>{wagerAdminPlays ? 'Play + Admin' : 'Referee Only'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setWagerListedPublic((v) => !v);
                  }}
                  className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-bold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  {wagerListedPublic ? (
                    <>
                      <Globe className="h-3.5 w-3.5 text-emerald-500" /> Listed Publicly
                    </>
                  ) : (
                    <>
                      <Lock className="h-3.5 w-3.5 text-amber-500" /> Code-Only
                    </>
                  )}
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={handleCreateWagerRoom}
              className="mt-5 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-amber-500 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400"
            >
              <Banknote className="h-4 w-4" />
              <span>Open Wager Lobby</span>
            </button>
          </div>
        </div>
      )}

      {openModal === 'rules' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 p-3 sm:p-4">
          <div className="flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-xl sm:p-6 dark:border-slate-700 dark:bg-slate-900">
            <div className="flex shrink-0 items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-slate-900 sm:text-xl dark:text-white">
                How to Play
              </h2>
              <button
                type="button"
                onClick={() => setOpenModal('none')}
                aria-label="Close instructions"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <ul className="scroll-touch mt-4 min-h-0 flex-1 space-y-3 overflow-y-auto text-sm text-slate-600 dark:text-slate-300">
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
                <strong className="text-slate-900 dark:text-white">4. M-Pesa Wagers & Admin Control:</strong> Host a Wager Arena or toggle betting in Private rooms. Players submit their M-Pesa confirmation code to unlock spots or bet on contenders while the Admin manages gameplay and payouts.
              </li>
            </ul>
            <button
              type="button"
              onClick={() => setOpenModal('none')}
              className="mt-5 h-11 w-full shrink-0 rounded-xl bg-blue-600 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
