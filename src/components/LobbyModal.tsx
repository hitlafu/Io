import React, { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  Copy,
  Check,
  Link2,
  Play,
  LogOut,
  Crown,
  Users,
  Globe,
  Lock,
  MessageSquare,
  SlidersHorizontal,
  ShieldCheck,
} from 'lucide-react';
import { getCountryByCode } from '../shared/countries';
import { ARENA_SHAPES, getMapById, MAPS } from '../shared/maps';
import {
  ArenaShape,
  ArenaSize,
  ChatMessage,
  MatchMode,
  MAX_ROOM_PLAYERS,
  RoomInfo,
  RoomSettings,
  SpeedMode,
} from '../shared/types';
import { SkinAvatarSvg } from '../game/SkinAvatarSvg';
import { soundEngine } from '../game/audio';
import { CommsWidget, VoiceControlState } from './CommsWidget';

interface LobbyModalProps {
  room: RoomInfo;
  localPlayerId: string;
  chatMessages: ChatMessage[];
  voice: VoiceControlState;
  onSendChat: (text: string) => void;
  onJoinVoice: () => void;
  onLeaveVoice: () => void;
  onToggleVoiceMute: () => void;
  onToggleVoiceDeafen: () => void;
  onUpdateSettings: (settings: Partial<RoomSettings>) => void;
  onStartMatch: () => void;
  onLeaveRoom: () => void;
}

export const LobbyModal: React.FC<LobbyModalProps> = ({
  room,
  localPlayerId,
  chatMessages,
  voice,
  onSendChat,
  onJoinVoice,
  onLeaveVoice,
  onToggleVoiceMute,
  onToggleVoiceDeafen,
  onUpdateSettings,
  onStartMatch,
  onLeaveRoom,
}) => {
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [mobileTab, setMobileTab] = useState<'players' | 'settings' | 'comms'>('players');
  const reducedMotion = useReducedMotion();

  const isHost = room.players.some((p) => p.id === localPlayerId && p.isHost);
  const inviteUrl = `${window.location.origin}${window.location.pathname}?room=${room.code}`;
  const activeMap = getMapById(room.settings.mapId);
  const isPrivate = !room.settings.isPublic;

  const handleCopyCode = async () => {
    soundEngine.playUiClick();
    try {
      await navigator.clipboard.writeText(room.code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleCopyLink = async () => {
    soundEngine.playUiClick();
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/70 p-2.5 sm:p-4">
      <motion.div
        initial={reducedMotion ? undefined : { opacity: 0, scale: 0.97, y: 12 }}
        animate={reducedMotion ? undefined : { opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 320, damping: 28 }}
        className="flex max-h-[94dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-white/15 dark:bg-slate-900"
      >
        {/* Header */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-b border-slate-200 px-4 py-3 sm:px-5 sm:py-4 dark:border-slate-800">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="font-display text-lg font-bold text-slate-900 sm:text-xl dark:text-white">
                {isPrivate ? 'Private Room Lobby' : 'Public Arena Lobby'}
              </h2>
              {isPrivate && (
                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                  <Lock className="h-3 w-3" /> Invite-Only
                </span>
              )}
            </div>
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
              {isPrivate
                ? 'Real Players Only (0 AI Bots) · Share code or link so friends can join anytime'
                : room.settings.botCount === 0
                ? 'Public Room · Real Players Only'
                : `Public Room · ${room.settings.botCount} AI Bots active`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onLeaveRoom();
            }}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 px-3.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Leave Room</span>
          </button>
        </div>

        {/* Mobile Section Switcher */}
        <div className="grid shrink-0 grid-cols-3 gap-1.5 border-b border-slate-200 bg-slate-50 p-2 lg:hidden dark:border-slate-800 dark:bg-slate-950/60">
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              setMobileTab('players');
            }}
            className={`inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg text-xs font-semibold transition-colors ${
              mobileTab === 'players'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>Players ({room.players.length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              setMobileTab('settings');
            }}
            className={`inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg text-xs font-semibold transition-colors ${
              mobileTab === 'settings'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>World Setup</span>
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              setMobileTab('comms');
            }}
            className={`inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg text-xs font-semibold transition-colors ${
              mobileTab === 'comms'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span>Chat & Voice</span>
          </button>
        </div>

        {/* Body */}
        <div className="scroll-touch grid min-h-0 flex-1 gap-5 overflow-y-auto p-4 sm:p-5 lg:grid-cols-12">
          {/* Column 1: Invite Code & Players */}
          <div
            className={`space-y-4 lg:col-span-4 ${
              mobileTab === 'players' ? 'block' : 'hidden lg:block'
            }`}
          >
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Room Share Code
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-2">
                <span className="font-mono-num text-xl font-bold tracking-widest text-slate-900 sm:text-2xl dark:text-white">
                  {room.code}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    {copiedCode ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedCode ? 'Copied' : 'Code'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
                  >
                    {copiedLink ? <Check className="h-3.5 w-3.5" /> : <Link2 className="h-3.5 w-3.5" />}
                    <span>{copiedLink ? 'Copied' : 'Copy URL'}</span>
                  </button>
                </div>
              </div>
              <div className="mt-2 truncate rounded-lg bg-white px-2.5 py-1.5 font-mono-num text-[11px] text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                {inviteUrl}
              </div>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300">
                <span className="flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5" /> Connected Players
                </span>
                <span className="font-mono-num">
                  {room.players.length} / {room.maxPlayers || MAX_ROOM_PLAYERS}
                </span>
              </div>
              <div className="space-y-2">
                {room.players.map((p) => {
                  const country = getCountryByCode(p.countryCode);
                  return (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <SkinAvatarSvg skinId={p.skinId} size={28} className="shrink-0" />
                        <span title={country.name} className="shrink-0 text-base leading-none">
                          {country.flag}
                        </span>
                        <span className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                          {p.name}
                        </span>
                        {p.id === localPlayerId && (
                          <span className="shrink-0 text-xs text-slate-400">(You)</span>
                        )}
                      </div>
                      {p.isHost && (
                        <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-amber-600 dark:text-amber-400">
                          <Crown className="h-3.5 w-3.5" /> Host
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Column 2: Host World & Match Settings */}
          <div
            className={`space-y-3.5 lg:col-span-4 ${
              mobileTab === 'settings' ? 'block' : 'hidden lg:block'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Match Settings {!isHost && '· Host controls'}
              </span>
              <button
                type="button"
                disabled={!isHost}
                onClick={() => {
                  soundEngine.playUiClick();
                  const nextIsPublic = !room.settings.isPublic;
                  onUpdateSettings({
                    isPublic: nextIsPublic,
                    botCount: nextIsPublic ? room.settings.botCount : 0,
                  });
                }}
                className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 px-2.5 text-xs font-semibold text-slate-700 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200"
              >
                {room.settings.isPublic ? (
                  <>
                    <Globe className="h-3.5 w-3.5 text-emerald-500" /> Public (8 Max)
                  </>
                ) : (
                  <>
                    <Lock className="h-3.5 w-3.5 text-emerald-500" /> Private Room
                  </>
                )}
              </button>
            </div>

            {/* Planetary World Selector */}
            <div>
              <div className="mb-1 text-xs text-slate-500 dark:text-slate-400">Planet World</div>
              <div className="grid grid-cols-2 gap-1.5">
                {MAPS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    disabled={!isHost}
                    onClick={() => {
                      soundEngine.playUiClick();
                      onUpdateSettings({ mapId: m.id, arenaShape: m.defaultShape });
                    }}
                    className={`flex h-9 items-center gap-1.5 truncate rounded-lg border px-2.5 text-left text-xs font-semibold transition-colors disabled:opacity-60 ${
                      room.settings.mapId === m.id
                        ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                        : 'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: m.planetVisual.atmosphere }}
                    />
                    <span className="truncate">{m.name}</span>
                  </button>
                ))}
              </div>
              {/* Active Planet Description Strip */}
              <div className="mt-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-950/60">
                <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-slate-800 dark:text-slate-100">
                  <span>{activeMap.planetName} · {activeMap.planetType}</span>
                  <span className="font-mono-num font-medium text-slate-500 dark:text-slate-400">
                    {activeMap.planetGravity} · {activeMap.planetTemp}
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-snug text-slate-600 dark:text-slate-400">
                  {activeMap.planetDescription}
                </p>
              </div>
            </div>

            {/* Arena Shape Selector */}
            <div>
              <div className="mb-1 text-xs text-slate-500 dark:text-slate-400">Arena Shape</div>
              <div className="flex flex-wrap gap-1.5">
                {ARENA_SHAPES.map((sh) => (
                  <button
                    key={sh.id}
                    type="button"
                    disabled={!isHost}
                    onClick={() => {
                      soundEngine.playUiClick();
                      onUpdateSettings({ arenaShape: sh.id as ArenaShape });
                    }}
                    className={`h-8 whitespace-nowrap rounded-lg border px-2.5 text-[11px] font-semibold transition-colors disabled:opacity-60 ${
                      room.settings.arenaShape === sh.id
                        ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                        : 'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {sh.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Size & Format */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <div className="mb-1 text-xs text-slate-500 dark:text-slate-400">Size</div>
                <div className="grid grid-cols-3 gap-1">
                  {(['compact', 'standard', 'grand'] as ArenaSize[]).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      disabled={!isHost}
                      onClick={() => {
                        soundEngine.playUiClick();
                        onUpdateSettings({ arenaSize: sz });
                      }}
                      className={`h-9 rounded-lg border text-[11px] font-semibold transition-colors disabled:opacity-60 ${
                        room.settings.arenaSize === sz
                          ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                          : 'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {sz === 'compact' ? 'S' : sz === 'standard' ? 'M' : 'L'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-1 text-xs text-slate-500 dark:text-slate-400">Mode</div>
                <div className="grid grid-cols-2 gap-1">
                  {(
                    [
                      { id: 'endless', label: 'Endless' },
                      { id: 'timed', label: '3-Min' },
                    ] as Array<{ id: MatchMode; label: string }>
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      disabled={!isHost}
                      onClick={() => {
                        soundEngine.playUiClick();
                        onUpdateSettings({ matchMode: m.id });
                      }}
                      className={`h-9 whitespace-nowrap rounded-lg border text-[11px] font-semibold transition-colors disabled:opacity-60 ${
                        room.settings.matchMode === m.id
                          ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                          : 'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Pace & Strict Private No-Bots Policy */}
            <div className="space-y-2.5">
              <div>
                <div className="mb-1 text-xs text-slate-500 dark:text-slate-400">Pace</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['normal', 'turbo'] as SpeedMode[]).map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      disabled={!isHost}
                      onClick={() => {
                        soundEngine.playUiClick();
                        onUpdateSettings({ speedMode: sp });
                      }}
                      className={`h-9 rounded-lg border text-[11px] font-semibold capitalize transition-colors disabled:opacity-60 ${
                        room.settings.speedMode === sp
                          ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                          : 'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {sp}
                    </button>
                  ))}
                </div>
              </div>

              {isPrivate ? (
                <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3 text-xs text-emerald-900 dark:text-emerald-200">
                  <div className="flex items-center gap-1.5 font-semibold">
                    <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    <span>Real Players Only · 0 AI Bots</span>
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-emerald-800/85 dark:text-emerald-200/80">
                    Only people with your room code can join. You can start solo anytime and friends can drop in mid-match.
                  </p>
                </div>
              ) : (
                <div>
                  <div className="mb-1 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>Optional AI Bots</span>
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      {room.settings.botCount === 0 ? 'Off (Real People Only)' : `${room.settings.botCount} Bots`}
                    </span>
                  </div>
                  <div className="grid grid-cols-5 gap-1">
                    {[0, 2, 4, 6, 8].map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        disabled={!isHost}
                        onClick={() => {
                          soundEngine.playUiClick();
                          onUpdateSettings({ botCount: cnt });
                        }}
                        className={`h-9 rounded-lg border font-mono-num text-[11px] font-semibold transition-colors disabled:opacity-60 ${
                          room.settings.botCount === cnt
                            ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                            : 'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {cnt === 0 ? 'None' : cnt}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Column 3: Chat & Voice Comms */}
          <div
            className={`min-h-0 lg:col-span-4 ${
              mobileTab === 'comms' ? 'flex flex-col' : 'hidden lg:flex lg:flex-col'
            }`}
          >
            <CommsWidget
              localPlayerId={localPlayerId}
              messages={chatMessages}
              voice={voice}
              onSendMessage={onSendChat}
              onJoinVoice={onJoinVoice}
              onLeaveVoice={onLeaveVoice}
              onToggleMute={onToggleVoiceMute}
              onToggleDeafen={onToggleVoiceDeafen}
            />
          </div>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 sm:px-5 sm:py-4 dark:border-slate-800">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {isHost
              ? isPrivate && room.players.length < 2
                ? 'Start solo anytime or wait for friends — anyone with your room code can join live.'
                : 'Ready to launch when everyone is in the room.'
              : 'Waiting for the room host to start the match...'}
          </div>
          {isHost && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onStartMatch();
              }}
              className="inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-700"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>{isPrivate && room.players.length < 2 ? 'Start Solo / Wait for Friends' : 'Start Match'}</span>
            </button>
          )}
        </div>
      </motion.div>
    </div>
  );
};
