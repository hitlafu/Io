import React from 'react';
import {
  Pause,
  Play,
  Zap,
  Flame,
  Shield,
  Clock,
  Lock,
  Unlock,
  Check,
  X,
  Crown,
  Snowflake,
  Skull,
  RotateCcw,
  UserX,
  Trophy,
  Banknote,
} from 'lucide-react';
import { AdminCommandPayload, RoomInfo } from '../shared/types';
import { soundEngine } from '../game/audio';

interface AdminConsoleProps {
  room: RoomInfo;
  onAdminCommand: (cmd: AdminCommandPayload) => void;
  onSetSeatPayment?: (targetPlayerId: string, paid: boolean, amountKes?: number) => void;
  onReviewMpesaClaim: (claimId: string, decision: 'approve' | 'reject') => void;
  onReviewSideBet: (betId: string, decision: 'approve' | 'reject') => void;
  onHostSeedStake: (amountKes?: number) => void;
  compact?: boolean;
}

export const AdminConsole: React.FC<AdminConsoleProps> = ({
  room,
  onAdminCommand,
  onSetSeatPayment,
  onReviewMpesaClaim,
  onReviewSideBet,
  onHostSeedStake,
  compact = false,
}) => {
  const pendingClaims = room.wagerState.claims.filter((c) => c.status === 'pending');
  const pendingBets = room.wagerState.sideBets.filter((b) => b.status === 'pending');
  const isPlaying = room.status === 'playing';
  const entryFee = room.settings.wager.entryFeeKes || 100;
  const nonAdminPlayers = room.players.filter((p) => !p.isAdmin);

  return (
    <div className={`space-y-3 ${compact ? 'text-xs' : ''}`}>
      {/* Admin Stake / Pot Funding */}
      {room.settings.wager.enabled && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-amber-800 dark:text-amber-300">
              <Crown className="h-4 w-4" />
              <span>Admin Pot & Entry Control</span>
            </div>
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onAdminCommand({ action: 'toggle_betting' });
              }}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-amber-500/40 bg-white px-2.5 text-[11px] font-semibold text-slate-800 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-100"
            >
              {room.settings.wager.bettingOpen ? (
                <>
                  <Unlock className="h-3 w-3 text-emerald-500" /> Betting Open
                </>
              ) : (
                <>
                  <Lock className="h-3 w-3 text-red-500" /> Betting Locked
                </>
              )}
            </button>
          </div>

          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onHostSeedStake(entryFee);
              }}
              className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-amber-500 px-3 text-xs font-bold text-slate-950 transition-colors hover:bg-amber-400"
            >
              <Banknote className="h-3.5 w-3.5" />
              <span>Fund Pot +KES {entryFee}</span>
            </button>
          </div>
        </div>
      )}

      {/* 1-Tap Seat Payment Authorization Roster */}
      {room.settings.wager.enabled && onSetSeatPayment && nonAdminPlayers.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
          <div className="mb-2 flex items-center justify-between text-xs font-bold text-slate-900 dark:text-white">
            <span>Quick Payment Authorization</span>
            <span className="font-mono-num text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
              {nonAdminPlayers.filter((p) => p.seatStatus === 'paid').length}/{nonAdminPlayers.length} Paid
            </span>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {nonAdminPlayers.map((p) => {
              const isPaid = p.seatStatus === 'paid';
              return (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold text-slate-900 dark:text-white">
                      {p.name}
                    </div>
                    <div
                      className={`text-[11px] font-semibold ${
                        isPaid
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : p.seatStatus === 'pending_review'
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {isPaid
                        ? `Paid KES ${p.paidAmountKes || entryFee}`
                        : p.seatStatus === 'pending_review'
                        ? 'Pending verification'
                        : 'Unpaid (Spectator)'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onSetSeatPayment(p.id, !isPaid, entryFee);
                    }}
                    className={`inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-2.5 text-[11px] font-bold transition-colors ${
                      isPaid
                        ? 'border border-slate-300 bg-white text-slate-700 hover:bg-red-50 hover:text-red-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-red-950/50 dark:hover:text-red-300'
                        : 'bg-emerald-600 text-white hover:bg-emerald-700'
                    }`}
                  >
                    {isPaid ? (
                      <>
                        <X className="h-3 w-3" />
                        <span>Mark Unpaid</span>
                      </>
                    ) : (
                      <>
                        <Check className="h-3 w-3" />
                        <span>Confirm Paid</span>
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Pending M-Pesa Approvals Queue */}
      {(pendingClaims.length > 0 || pendingBets.length > 0) && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3">
          <div className="mb-2 text-xs font-bold text-emerald-800 dark:text-emerald-300">
            Pending M-Pesa Verifications ({pendingClaims.length + pendingBets.length})
          </div>
          <div className="space-y-2">
            {pendingClaims.map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between gap-2 rounded-lg bg-white p-2 text-xs shadow-xs dark:bg-slate-900"
              >
                <div className="min-w-0">
                  <div className="truncate font-bold text-slate-900 dark:text-white">
                    {c.playerName} · <span className="text-emerald-600 dark:text-emerald-400">Spot KES {c.amountKes}</span>
                  </div>
                  <div className="truncate font-mono-num text-[11px] text-slate-500 dark:text-slate-400">
                    Ref: {c.txCode} · {c.phoneNumber}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onReviewMpesaClaim(c.id, 'approve');
                    }}
                    aria-label={`Approve ${c.playerName}`}
                    className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                  >
                    <Check className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onReviewMpesaClaim(c.id, 'reject');
                    }}
                    aria-label={`Reject ${c.playerName}`}
                    className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-600 text-white hover:bg-red-700"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}

            {pendingBets.map((b) => (
              <div
                key={b.id}
                className="flex items-center justify-between gap-2 rounded-lg bg-white p-2 text-xs shadow-xs dark:bg-slate-900"
              >
                <div className="min-w-0">
                  <div className="truncate font-bold text-slate-900 dark:text-white">
                    {b.bettorName} bets KES {b.amountKes} on {b.targetPlayerName}
                  </div>
                  <div className="truncate font-mono-num text-[11px] text-slate-500 dark:text-slate-400">
                    Ref: {b.txCode} · {b.phoneNumber}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onReviewSideBet(b.id, 'approve');
                    }}
                    aria-label="Approve side bet"
                    className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                  >
                    <Check className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onReviewSideBet(b.id, 'reject');
                    }}
                    aria-label="Reject side bet"
                    className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-600 text-white hover:bg-red-700"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Live Arena Gameplay Controls */}
      {isPlaying && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/70">
          <div className="mb-2 text-xs font-bold text-slate-900 dark:text-white">
            Live Gameplay Controls
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onAdminCommand({ action: 'toggle_pause' });
              }}
              className={`inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-xs font-bold text-white transition-colors ${
                room.pausedByAdmin ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-slate-800 hover:bg-slate-700'
              }`}
            >
              {room.pausedByAdmin ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
              <span>{room.pausedByAdmin ? 'Resume Arena' : 'Pause Arena'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onAdminCommand({
                  action: 'set_speed',
                  speedMode: room.settings.speedMode === 'turbo' ? 'normal' : 'turbo',
                });
              }}
              className="inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              <Zap className="h-3.5 w-3.5 text-amber-500" />
              <span>Speed: {room.settings.speedMode === 'turbo' ? 'Turbo' : 'Normal'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onAdminCommand({ action: 'drop_blasts' });
              }}
              className="inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-orange-500/30 bg-orange-500/10 px-2.5 text-xs font-semibold text-orange-700 hover:bg-orange-500/20 dark:text-orange-300"
            >
              <Flame className="h-3.5 w-3.5" />
              <span>Drop Blasts</span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onAdminCommand({ action: 'drop_pickups' });
              }}
              className="inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 text-xs font-semibold text-sky-700 hover:bg-sky-500/20 dark:text-sky-300"
            >
              <Shield className="h-3.5 w-3.5" />
              <span>Drop Perks</span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onAdminCommand({ action: 'adjust_time', deltaSeconds: 30 });
              }}
              className="inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <Clock className="h-3.5 w-3.5" />
              <span>+30s Time</span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onAdminCommand({ action: 'adjust_time', deltaSeconds: -999 });
              }}
              className="inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 text-xs font-semibold text-red-700 hover:bg-red-500/20 dark:text-red-300"
            >
              <Clock className="h-3.5 w-3.5" />
              <span>15s Sudden Death</span>
            </button>
          </div>

          {/* Per-player Admin Actions */}
          <div className="mt-3 space-y-1.5">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Player Controls
            </div>
            {room.players.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5 dark:bg-slate-900"
              >
                <span className="truncate text-xs font-semibold text-slate-800 dark:text-slate-200">
                  {p.name} {p.isAdmin ? '(Admin)' : p.role === 'spectator' ? '(Unpaid)' : ''}
                </span>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    title="Freeze 4s"
                    onClick={() => onAdminCommand({ action: 'freeze_player', targetPlayerId: p.id })}
                    className="flex h-7 w-7 items-center justify-center rounded-md bg-slate-100 text-sky-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-sky-400"
                  >
                    <Snowflake className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Grant 6s Shield"
                    onClick={() => onAdminCommand({ action: 'shield_player', targetPlayerId: p.id })}
                    className="flex h-7 w-7 items-center justify-center rounded-md bg-slate-100 text-emerald-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-emerald-400"
                  >
                    <Shield className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Respawn"
                    onClick={() => onAdminCommand({ action: 'respawn_player', targetPlayerId: p.id })}
                    className="flex h-7 w-7 items-center justify-center rounded-md bg-slate-100 text-blue-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-blue-400"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Eliminate"
                    onClick={() => onAdminCommand({ action: 'eliminate_player', targetPlayerId: p.id })}
                    className="flex h-7 w-7 items-center justify-center rounded-md bg-slate-100 text-amber-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-amber-400"
                  >
                    <Skull className="h-3.5 w-3.5" />
                  </button>
                  {!p.isAdmin && (
                    <button
                      type="button"
                      title="Remove from room"
                      onClick={() => onAdminCommand({ action: 'kick_player', targetPlayerId: p.id })}
                      className="flex h-7 w-7 items-center justify-center rounded-md bg-slate-100 text-red-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-red-400"
                    >
                      <UserX className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onAdminCommand({ action: 'settle_match' });
            }}
            className="mt-3 inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-bold text-white transition-colors hover:bg-blue-700"
          >
            <Trophy className="h-3.5 w-3.5" />
            <span>End Match & Settle Winner</span>
          </button>
        </div>
      )}
    </div>
  );
};
