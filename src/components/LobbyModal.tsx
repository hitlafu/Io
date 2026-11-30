import React, { useState } from 'react';
import { Copy, Check, Link2, Play, LogOut, Crown, Users, Globe, Lock } from 'lucide-react';
import { getCountryByCode } from '../shared/countries';
import { ARENA_SHAPES, MAPS } from '../shared/maps';
import {
  ArenaShape,
  ArenaSize,
  MatchMode,
  MAX_ROOM_PLAYERS,
  RoomInfo,
  RoomSettings,
  SpeedMode,
} from '../shared/types';
import { SkinAvatarSvg } from '../game/SkinAvatarSvg';
import { soundEngine } from '../game/audio';

interface LobbyModalProps {
  room: RoomInfo;
  localPlayerId: string;
  onUpdateSettings: (settings: Partial<RoomSettings>) => void;
  onStartMatch: () => void;
  onLeaveRoom: () => void;
}

export const LobbyModal: React.FC<LobbyModalProps> = ({
  room,
  localPlayerId,
  onUpdateSettings,
  onStartMatch,
  onLeaveRoom,
}) => {
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const isHost = room.players.some((p) => p.id === localPlayerId && p.isHost);
  const inviteUrl = `${window.location.origin}${window.location.pathname}?room=${room.code}`;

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
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/65 p-4">
      <div className="flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              Online Room Lobby
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Share the invite link or room code so friends can join instantly
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onLeaveRoom();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <LogOut className="h-3.5 w-3.5" />
            Leave Room
          </button>
        </div>

        <div className="min-h-0 flex-1 grid gap-5 overflow-y-auto p-5 md:grid-cols-2">
          {/* Left: Share Code, Direct URL & Players */}
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/50">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Room Share Code
              </div>
              <div className="mt-1 flex items-center justify-between gap-2">
                <span className="font-mono-num text-2xl font-bold tracking-widest text-slate-900 dark:text-white">
                  {room.code}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    {copiedCode ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedCode ? 'Copied' : 'Code'}
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg bg-blue-600 px-2.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
                  >
                    {copiedLink ? <Check className="h-3.5 w-3.5" /> : <Link2 className="h-3.5 w-3.5" />}
                    {copiedLink ? 'Copied' : 'Copy URL'}
                  </button>
                </div>
              </div>
              <div className="mt-2 truncate rounded-lg bg-white px-2.5 py-1.5 font-mono-num text-[11px] text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                {inviteUrl}
              </div>
            </div>

            {/* Players List */}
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
                      className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <SkinAvatarSvg skinId={p.skinId} size={30} />
                        <span title={country.name} className="text-base leading-none">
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

          {/* Right: Room Match Settings */}
          <div className="space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Match Settings {!isHost && '· Host controls'}
              </span>
              <button
                type="button"
                disabled={!isHost}
                onClick={() => {
                  soundEngine.playUiClick();
                  onUpdateSettings({ isPublic: !room.settings.isPublic });
                }}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200"
              >
                {room.settings.isPublic ? (
                  <>
                    <Globe className="h-3.5 w-3.5 text-emerald-500" /> Public (8 Max)
                  </>
                ) : (
                  <>
                    <Lock className="h-3.5 w-3.5 text-slate-400" /> Private
                  </>
                )}
              </button>
            </div>

            {/* Map Arena Selector */}
            <div>
              <div className="mb-1 text-xs text-slate-500 dark:text-slate-400">Arena Map</div>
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
                    className={`truncate rounded-lg border px-2.5 py-1.5 text-left text-xs font-semibold transition-colors disabled:opacity-60 ${
                      room.settings.mapId === m.id
                        ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                        : 'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {m.name}
                  </button>
                ))}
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
                    className={`rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors disabled:opacity-60 ${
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
                      className={`rounded-lg border py-1.5 text-[11px] font-semibold transition-colors disabled:opacity-60 ${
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
                      className={`rounded-lg border py-1.5 text-[11px] font-semibold transition-colors disabled:opacity-60 ${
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

            {/* Speed & Bots */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <div className="mb-1 text-xs text-slate-500 dark:text-slate-400">Pace</div>
                <div className="grid grid-cols-2 gap-1">
                  {(['normal', 'turbo'] as SpeedMode[]).map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      disabled={!isHost}
                      onClick={() => {
                        soundEngine.playUiClick();
                        onUpdateSettings({ speedMode: sp });
                      }}
                      className={`rounded-lg border py-1.5 text-[11px] font-semibold capitalize transition-colors disabled:opacity-60 ${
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

              <div>
                <div className="mb-1 text-xs text-slate-500 dark:text-slate-400">AI Bots</div>
                <div className="grid grid-cols-4 gap-1">
                  {[0, 4, 6, 8].map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      disabled={!isHost}
                      onClick={() => {
                        soundEngine.playUiClick();
                        onUpdateSettings({ botCount: cnt });
                      }}
                      className={`rounded-lg border py-1.5 font-mono-num text-[11px] font-semibold transition-colors disabled:opacity-60 ${
                        room.settings.botCount === cnt
                          ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                          : 'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {cnt}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {isHost
              ? 'Ready to launch when your friends have joined.'
              : 'Waiting for the room host to start the match...'}
          </div>
          {isHost && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onStartMatch();
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-700"
            >
              <Play className="h-4 w-4 fill-current" />
              Start Match
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
