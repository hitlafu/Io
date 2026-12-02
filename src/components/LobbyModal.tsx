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
  Banknote,
  Palette,
} from 'lucide-react';
import { getCountryByCode } from '../shared/countries';
import { ARENA_SHAPES, getMapById, MAPS } from '../shared/maps';
import {
  AdminCommandPayload,
  ArenaShape,
  ArenaSize,
  ChatMessage,
  MatchMode,
  MAX_ROOM_PLAYERS,
  PayoutSplit,
  RoomInfo,
  RoomSettings,
  SpeedMode,
  WagerWinRule,
} from '../shared/types';
import { SkinAvatarSvg } from '../game/SkinAvatarSvg';
import { soundEngine } from '../game/audio';
import { CommsWidget, VoiceControlState } from './CommsWidget';
import { WagerPanel } from './WagerPanel';
import { AdminConsole } from './AdminConsole';

interface LobbyModalProps {
  room: RoomInfo;
  localPlayerId: string;
  isAdmin: boolean;
  mpesaFeedback: { type: 'error' | 'info'; text: string } | null;
  chatMessages: ChatMessage[];
  voice: VoiceControlState;
  onSendChat: (text: string) => void;
  onJoinVoice: () => void;
  onLeaveVoice: () => void;
  onToggleVoiceMute: () => void;
  onToggleVoiceDeafen: () => void;
  onUpdateSettings: (settings: Partial<RoomSettings>) => void;
  onSubmitMpesaClaim: (phoneNumber: string, txCode: string) => void;
  onTriggerStkPush: (
    phoneNumber: string,
    purpose: 'seat' | 'side_bet',
    amountKes?: number,
    targetPlayerId?: string
  ) => void;
  onSubmitSideBet: (
    targetPlayerId: string,
    amountKes: number,
    phoneNumber: string,
    txCode: string
  ) => void;
  onAdminCommand: (cmd: AdminCommandPayload) => void;
  onSetSeatPayment: (targetPlayerId: string, paid: boolean, amountKes?: number) => void;
  onReviewMpesaClaim: (claimId: string, decision: 'approve' | 'reject') => void;
  onReviewSideBet: (betId: string, decision: 'approve' | 'reject') => void;
  onHostSeedStake: (amountKes?: number) => void;
  onRetryVoicePlayback?: () => void;
  onOpenPrivateSkins?: () => void;
  onStartMatch: () => void;
  onLeaveRoom: () => void;
}

export const LobbyModal: React.FC<LobbyModalProps> = ({
  room,
  localPlayerId,
  isAdmin,
  mpesaFeedback,
  chatMessages,
  voice,
  onSendChat,
  onJoinVoice,
  onLeaveVoice,
  onToggleVoiceMute,
  onToggleVoiceDeafen,
  onUpdateSettings,
  onSubmitMpesaClaim,
  onTriggerStkPush,
  onSubmitSideBet,
  onAdminCommand,
  onSetSeatPayment,
  onReviewMpesaClaim,
  onReviewSideBet,
  onHostSeedStake,
  onRetryVoicePlayback,
  onOpenPrivateSkins,
  onStartMatch,
  onLeaveRoom,
}) => {
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const wagerEnabled = room.settings.wager.enabled;
  const isWagerRoom = room.settings.roomKind === 'wager';
  const showWagerSection = wagerEnabled || isWagerRoom;

  const [mobileTab, setMobileTab] = useState<'players' | 'settings' | 'wager' | 'comms'>(
    showWagerSection ? 'wager' : 'players'
  );
  const [desktopRightTab, setDesktopRightTab] = useState<'wager' | 'comms'>(
    showWagerSection ? 'wager' : 'comms'
  );
  const reducedMotion = useReducedMotion();

  const inviteUrl = `${window.location.origin}${window.location.pathname}?room=${room.code}`;
  const activeMap = getMapById(room.settings.mapId);
  const isPrivate = !room.settings.isPublic && room.settings.roomKind === 'private';
  const noBotsMode = room.settings.roomKind !== 'public';

  const pendingApprovals =
    room.wagerState.claims.filter((c) => c.status === 'pending').length +
    room.wagerState.sideBets.filter((b) => b.status === 'pending').length;

  const updateWager = (patch: Partial<RoomSettings['wager']>) => {
    onUpdateSettings({
      wager: {
        ...room.settings.wager,
        ...patch,
      },
    });
  };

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

  const localPlayer = room.players.find((p) => p.id === localPlayerId);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#09041A]/75 p-2.5 backdrop-blur-xs sm:p-4">
      <motion.div
        initial={reducedMotion ? undefined : { opacity: 0, scale: 0.97, y: 12 }}
        animate={reducedMotion ? undefined : { opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 320, damping: 28 }}
        className="flex max-h-[94dvh] w-full max-w-6xl flex-col overflow-hidden rounded-3xl border border-violet-300/25 bg-white shadow-2xl dark:bg-[#170B3D]"
      >
        {/* Header */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-b border-slate-200 px-4 py-3 sm:px-5 sm:py-4 dark:border-slate-800">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-lg font-bold text-slate-900 sm:text-xl dark:text-white">
                {isWagerRoom
                  ? 'M-Pesa Wager Arena'
                  : isPrivate
                  ? 'Private Room Lobby'
                  : 'Public Arena Lobby'}
              </h2>
              {isWagerRoom && (
                <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-700 dark:text-amber-300">
                  <Banknote className="h-3 w-3" />{' '}
                  {room.settings.wager.entryFeeKes === 0
                    ? 'Free Bets'
                    : `Entry KES ${room.settings.wager.entryFeeKes}`}
                </span>
              )}
              {isPrivate && (
                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                  <Lock className="h-3 w-3" /> Invite-Only
                </span>
              )}
              {!isWagerRoom && wagerEnabled && (
                <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-700 dark:text-amber-300">
                  <Banknote className="h-3 w-3" /> Betting Active
                </span>
              )}
            </div>
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
              {isWagerRoom
                ? 'Pay M-Pesa entry to unlock a spot, place side bets & compete under live Admin rules · 0 AI Bots'
                : noBotsMode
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
        <div
          className={`grid shrink-0 gap-1 border-b border-slate-200 bg-slate-50 p-2 lg:hidden dark:border-slate-800 dark:bg-slate-950/60 ${
            showWagerSection || isAdmin ? 'grid-cols-4' : 'grid-cols-3'
          }`}
        >
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              setMobileTab('players');
            }}
            className={`inline-flex h-10 items-center justify-center gap-1 whitespace-nowrap rounded-lg px-1.5 text-[11px] font-semibold transition-colors ${
              mobileTab === 'players'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Users className="h-3.5 w-3.5 shrink-0" />
            <span>Players ({room.players.length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              setMobileTab('settings');
            }}
            className={`inline-flex h-10 items-center justify-center gap-1 whitespace-nowrap rounded-lg px-1.5 text-[11px] font-semibold transition-colors ${
              mobileTab === 'settings'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
            <span>Setup</span>
          </button>
          {(showWagerSection || isAdmin) && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                setMobileTab('wager');
              }}
              className={`relative inline-flex h-10 items-center justify-center gap-1 whitespace-nowrap rounded-lg px-1.5 text-[11px] font-semibold transition-colors ${
                mobileTab === 'wager'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Banknote className="h-3.5 w-3.5 shrink-0 text-amber-500" />
              <span>{showWagerSection ? 'Bets' : 'Admin'}</span>
              {isAdmin && pendingApprovals > 0 && (
                <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-600 px-1 font-mono-num text-[10px] font-bold text-white">
                  {pendingApprovals}
                </span>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              setMobileTab('comms');
            }}
            className={`inline-flex h-10 items-center justify-center gap-1 whitespace-nowrap rounded-lg px-1.5 text-[11px] font-semibold transition-colors ${
              mobileTab === 'comms'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5 shrink-0" />
            <span>Comms</span>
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

            {noBotsMode && onOpenPrivateSkins && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-emerald-800 dark:text-emerald-200">
                    All Skills Unlocked Free
                  </div>
                  <div className="truncate text-[11px] text-emerald-700/85 dark:text-emerald-300/80">
                    Equip any Tier I–V Mythic skill in Private rooms
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    onOpenPrivateSkins();
                  }}
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white transition-colors hover:bg-emerald-700"
                >
                  <Palette className="h-3.5 w-3.5" />
                  <span>Pick Skill</span>
                </button>
              </div>
            )}

            {noBotsMode && onOpenPrivateSkins && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-emerald-800 dark:text-emerald-200">
                    All Skills Unlocked Free
                  </div>
                  <div className="truncate text-[11px] text-emerald-700/85 dark:text-emerald-300/80">
                    Equip any Tier I–V Mythic skill in Private rooms
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    onOpenPrivateSkins();
                  }}
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white transition-colors hover:bg-emerald-700"
                >
                  <Palette className="h-3.5 w-3.5" />
                  <span>Pick Skill</span>
                </button>
              </div>
            )}

            <div>
              <div className="mb-2 flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300">
                <span className="flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5" /> Connected Players
                </span>
                <span className="font-mono-num">
                  {room.players.length} / {room.maxPlayers || MAX_ROOM_PLAYERS}
                </span>
              </div>
              <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
                {room.players.map((p) => {
                  const country = getCountryByCode(p.countryCode);
                  const isPaid = p.seatStatus === 'paid';
                  return (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-2 px-3 py-2.5"
                    >
                      <div className="flex min-w-0 items-center gap-2">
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

                      <div className="flex shrink-0 items-center gap-1.5">
                        {wagerEnabled && room.settings.wager.entryFeeKes > 0 && !p.isAdmin && (
                          isAdmin ? (
                            <button
                              type="button"
                              onClick={() => {
                                soundEngine.playUiClick();
                                onSetSeatPayment(
                                  p.id,
                                  !isPaid,
                                  room.settings.wager.entryFeeKes || 100
                                );
                              }}
                              title={isPaid ? 'Click to mark unpaid' : 'Click to confirm paid'}
                              className={`inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-md px-2 font-mono-num text-[11px] font-bold transition-colors ${
                                isPaid
                                  ? 'bg-emerald-500/15 text-emerald-700 hover:bg-red-500/15 hover:text-red-600 dark:text-emerald-300 dark:hover:text-red-300'
                                  : 'bg-emerald-600 text-white hover:bg-emerald-700'
                              }`}
                            >
                              {isPaid ? `Paid ${p.paidAmountKes}` : 'Confirm Paid'}
                            </button>
                          ) : (
                            <span
                              className={`rounded-md px-1.5 py-0.5 font-mono-num text-[10px] font-bold ${
                                p.seatStatus === 'paid'
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                  : p.seatStatus === 'pending_review'
                                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                  : p.seatStatus === 'rejected'
                                  ? 'bg-red-500/15 text-red-600 dark:text-red-400'
                                  : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                              }`}
                            >
                              {p.seatStatus === 'paid'
                                ? `Paid ${p.paidAmountKes}`
                                : p.seatStatus === 'pending_review'
                                ? 'Pending'
                                : p.seatStatus === 'rejected'
                                ? 'Declined'
                                : 'Unpaid'}
                            </span>
                          )
                        )}

                        {p.isAdmin && (
                          <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-amber-600 dark:text-amber-400">
                            <Crown className="h-3.5 w-3.5" />
                            <span>
                              {wagerEnabled && !room.settings.wager.adminPlays ? 'Referee' : 'Admin'}
                            </span>
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Column 2: Admin World, Wager & Match Settings */}
          <div
            className={`space-y-3.5 lg:col-span-4 ${
              mobileTab === 'settings' ? 'block' : 'hidden lg:block'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Match Settings {!isAdmin && '· Admin controls'}
              </span>
              {isWagerRoom ? (
                <button
                  type="button"
                  disabled={!isAdmin}
                  onClick={() => {
                    soundEngine.playUiClick();
                    onUpdateSettings({ isPublic: !room.settings.isPublic });
                  }}
                  className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 text-xs font-semibold text-amber-800 disabled:opacity-60 dark:text-amber-200"
                >
                  {room.settings.isPublic ? (
                    <>
                      <Globe className="h-3.5 w-3.5 text-emerald-500" /> Listed Wager Room
                    </>
                  ) : (
                    <>
                      <Lock className="h-3.5 w-3.5 text-amber-500" /> Invite-Only Wager
                    </>
                  )}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!isAdmin}
                  onClick={() => {
                    soundEngine.playUiClick();
                    const nextIsPublic = !room.settings.isPublic;
                    onUpdateSettings({
                      roomKind: nextIsPublic ? 'public' : 'private',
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
              )}
            </div>

            {/* Private Match Optional Betting Toggle */}
            {room.settings.roomKind === 'private' && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 dark:text-white">
                    Private Stakes & Betting
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300">
                    Let friends pay M-Pesa entry & bet on winners
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!isAdmin}
                  onClick={() => {
                    soundEngine.playUiClick();
                    const nextEnabled = !wagerEnabled;
                    updateWager({
                      enabled: nextEnabled,
                      entryFeeKes: 0,
                    });
                  }}
                  className={`h-8 shrink-0 whitespace-nowrap rounded-lg px-3 text-xs font-bold transition-colors disabled:opacity-60 ${
                    wagerEnabled
                      ? 'bg-amber-500 text-slate-950'
                      : 'border border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                  }`}
                >
                  {wagerEnabled ? 'Betting On' : 'Free Bets'}
                </button>
              </div>
            )}

            {/* Wager & M-Pesa Config Panel (when enabled) */}
            {wagerEnabled && (
              <div className="space-y-2.5 rounded-xl border border-amber-500/30 bg-slate-50 p-3 dark:border-amber-500/25 dark:bg-slate-950/60">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-bold text-amber-700 dark:text-amber-300">
                    Betting Mode & Entry Rules
                  </div>
                  <button
                    type="button"
                    disabled={!isAdmin}
                    onClick={() => {
                      soundEngine.playUiClick();
                      updateWager({
                        entryFeeKes: room.settings.wager.entryFeeKes === 0 ? 100 : 0,
                      });
                    }}
                    className={`h-7 rounded-lg px-2 text-[10px] font-extrabold transition-colors disabled:opacity-60 ${
                      room.settings.wager.entryFeeKes === 0
                        ? 'bg-emerald-600 text-white'
                        : 'bg-amber-500 text-slate-950'
                    }`}
                  >
                    {room.settings.wager.entryFeeKes === 0 ? 'Free (0 KES)' : 'M-Pesa KES'}
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-[11px] text-slate-500 dark:text-slate-400">
                      Entry Fee (0 = Free)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100000}
                      disabled={!isAdmin}
                      value={room.settings.wager.entryFeeKes}
                      onChange={(e) =>
                        updateWager({
                          entryFeeKes: Math.max(0, Math.min(100000, Number(e.target.value) || 0)),
                        })
                      }
                      className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 font-mono-num text-xs font-bold text-slate-900 outline-none disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-slate-500 dark:text-slate-400">
                      Admin M-Pesa No.
                    </label>
                    <input
                      type="text"
                      maxLength={20}
                      disabled={!isAdmin}
                      value={room.settings.wager.mpesaSendNumber}
                      onChange={(e) => updateWager({ mpesaSendNumber: e.target.value })}
                      className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 font-mono-num text-xs font-bold text-slate-900 outline-none disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-[11px] text-slate-500 dark:text-slate-400">
                      Recipient Name
                    </label>
                    <input
                      type="text"
                      maxLength={20}
                      disabled={!isAdmin}
                      value={room.settings.wager.mpesaRecipientName}
                      onChange={(e) => updateWager({ mpesaRecipientName: e.target.value })}
                      className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-900 outline-none disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-slate-500 dark:text-slate-400">
                      Admin Mode
                    </label>
                    <button
                      type="button"
                      disabled={!isAdmin}
                      onClick={() => {
                        soundEngine.playUiClick();
                        updateWager({ adminPlays: !room.settings.wager.adminPlays });
                      }}
                      className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-bold text-slate-800 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    >
                      {room.settings.wager.adminPlays ? 'Play + Admin' : 'Referee Only'}
                    </button>
                  </div>
                </div>

                <div>
                  <div className="mb-1 text-[11px] text-slate-500 dark:text-slate-400">Win Condition</div>
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        { id: 'timed_highest', label: '3-Min Area' },
                        { id: 'target_pct', label: `First ${room.settings.wager.targetPct}%` },
                        { id: 'last_standing', label: 'Last Alive' },
                      ] as Array<{ id: WagerWinRule; label: string }>
                    ).map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        disabled={!isAdmin}
                        onClick={() => {
                          soundEngine.playUiClick();
                          updateWager({ winRule: r.id });
                        }}
                        className={`h-8 whitespace-nowrap rounded-lg border px-1.5 text-[10px] font-bold transition-colors disabled:opacity-60 ${
                          room.settings.wager.winRule === r.id
                            ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                            : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                        }`}
                      >
                        {r.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="mb-1 text-[11px] text-slate-500 dark:text-slate-400">Pot Payout Split</div>
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        { id: 'winner_all', label: '100% Winner' },
                        { id: 'top_two', label: '80 / 20 Top 2' },
                        { id: 'host_cut_10', label: '90 / 10 Host' },
                      ] as Array<{ id: PayoutSplit; label: string }>
                    ).map((sp) => (
                      <button
                        key={sp.id}
                        type="button"
                        disabled={!isAdmin}
                        onClick={() => {
                          soundEngine.playUiClick();
                          updateWager({ payoutSplit: sp.id });
                        }}
                        className={`h-8 whitespace-nowrap rounded-lg border px-1.5 text-[10px] font-bold transition-colors disabled:opacity-60 ${
                          room.settings.wager.payoutSplit === sp.id
                            ? 'border-emerald-600 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                        }`}
                      >
                        {sp.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Planetary World Selector */}
            <div>
              <div className="mb-1 text-xs text-slate-500 dark:text-slate-400">Planet World</div>
              <div className="grid grid-cols-2 gap-1.5">
                {MAPS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    disabled={!isAdmin}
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
                    disabled={!isAdmin}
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
                      disabled={!isAdmin}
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
                <div className="mb-1 text-xs text-slate-500 dark:text-slate-400">Pace</div>
                <div className="grid grid-cols-2 gap-1">
                  {(['normal', 'turbo'] as SpeedMode[]).map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      disabled={!isAdmin}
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
            </div>

            {!wagerEnabled && (
              <div>
                <div className="mb-1 text-xs text-slate-500 dark:text-slate-400">Match Format</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'endless', label: 'Endless' },
                      { id: 'timed', label: '3-Min Timed' },
                    ] as Array<{ id: MatchMode; label: string }>
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      disabled={!isAdmin}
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
            )}

            {/* Strict Private/Wager No-Bots Policy vs Optional Public Bots */}
            {noBotsMode ? (
              <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3 text-xs text-emerald-900 dark:text-emerald-200">
                <div className="flex items-center gap-1.5 font-semibold">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span>Real Players Only · 0 AI Bots</span>
                </div>
                <p className="mt-1 text-[11px] leading-snug text-emerald-800/85 dark:text-emerald-200/80">
                  {wagerEnabled
                    ? 'Only verified real players compete. Paid spectators can also unlock spots mid-match.'
                    : 'Only people with your room code can join. You can start solo anytime and friends can drop in mid-match.'}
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
                      disabled={!isAdmin}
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

          {/* Column 3: M-Pesa Bets / Admin Console & Room Comms */}
          <div
            className={`min-h-0 flex-col space-y-3 lg:col-span-4 ${
              mobileTab === 'wager' || mobileTab === 'comms' ? 'flex' : 'hidden lg:flex'
            }`}
          >
            {(showWagerSection || isAdmin) && (
              <div className="hidden grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 lg:grid dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setDesktopRightTab('wager');
                  }}
                  className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    desktopRightTab === 'wager'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                  }`}
                >
                  <Banknote className="h-3.5 w-3.5 text-amber-500" />
                  <span>{showWagerSection ? 'M-Pesa & Admin' : 'Admin Desk'}</span>
                  {isAdmin && pendingApprovals > 0 && (
                    <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-600 px-1 font-mono-num text-[10px] font-bold text-white">
                      {pendingApprovals}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setDesktopRightTab('comms');
                  }}
                  className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    desktopRightTab === 'comms'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                  }`}
                >
                  <MessageSquare className="h-3.5 w-3.5 text-blue-500" />
                  <span>Chat & Voice</span>
                </button>
              </div>
            )}

            {(mobileTab === 'wager' || (desktopRightTab === 'wager' && (showWagerSection || isAdmin))) && (
              <div className={`${mobileTab === 'comms' ? 'hidden lg:block' : 'block'} space-y-3`}>
                {isAdmin && (
                  <AdminConsole
                    room={room}
                    onAdminCommand={onAdminCommand}
                    onSetSeatPayment={onSetSeatPayment}
                    onReviewMpesaClaim={onReviewMpesaClaim}
                    onReviewSideBet={onReviewSideBet}
                    onHostSeedStake={onHostSeedStake}
                  />
                )}
                {showWagerSection && (
                  <WagerPanel
                    room={room}
                    localPlayerId={localPlayerId}
                    mpesaFeedback={mpesaFeedback}
                    onSubmitMpesaClaim={onSubmitMpesaClaim}
                    onTriggerStkPush={onTriggerStkPush}
                    onSubmitSideBet={onSubmitSideBet}
                  />
                )}
              </div>
            )}

            <div
              className={`min-h-0 flex-1 ${
                mobileTab === 'comms'
                  ? 'flex flex-col'
                  : mobileTab === 'wager'
                  ? 'hidden'
                  : desktopRightTab === 'comms' || (!showWagerSection && !isAdmin)
                  ? 'hidden lg:flex lg:flex-col'
                  : 'hidden'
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
                onRetryPlayback={onRetryVoicePlayback}
              />
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 sm:px-5 sm:py-4 dark:border-slate-800">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {wagerEnabled ? (
              <span>
                Prize Pot: <strong className="font-mono-num text-amber-600 dark:text-amber-300">KES {room.wagerState.totalPotKes.toLocaleString()}</strong>
                {!isAdmin && localPlayer?.seatStatus === 'unpaid' && ' · Submit M-Pesa code to join arena (or watch as spectator)'}
              </span>
            ) : isAdmin ? (
              noBotsMode && room.players.length < 2
                ? 'Start solo anytime or wait for friends — anyone with your room code can join live.'
                : 'Ready to launch when everyone is in the room.'
            ) : (
              'Waiting for the room Admin to start the match...'
            )}
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onStartMatch();
              }}
              className="inline-flex h-12 items-center gap-2 whitespace-nowrap rounded-2xl border border-emerald-300/40 bg-gradient-to-b from-emerald-400 to-emerald-600 px-6 font-display text-sm font-extrabold text-white shadow-[0_3px_0_#047857] transition-all hover:brightness-105 active:translate-y-0.5"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>
                {wagerEnabled
                  ? room.settings.wager.adminPlays
                    ? 'Launch Wager Match'
                    : 'Launch Match (Referee)'
                  : noBotsMode && room.players.length < 2
                  ? 'Start Solo / Wait for Friends'
                  : 'Start Game'}
              </span>
            </button>
          )}
        </div>
      </motion.div>
    </div>
  );
};

