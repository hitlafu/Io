import React, { useState } from 'react';
import {
  Banknote,
  CheckCircle2,
  Clock,
  Copy,
  Check,
  Lock,
  Smartphone,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { RoomInfo } from '../shared/types';
import { soundEngine } from '../game/audio';

interface WagerPanelProps {
  room: RoomInfo;
  localPlayerId: string;
  mpesaFeedback: { type: 'error' | 'info'; text: string } | null;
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
}

export const WagerPanel: React.FC<WagerPanelProps> = ({
  room,
  localPlayerId,
  mpesaFeedback,
  onSubmitMpesaClaim,
  onTriggerStkPush,
  onSubmitSideBet,
}) => {
  const [phone, setPhone] = useState('');
  const [txCode, setTxCode] = useState('');
  const [betTargetId, setBetTargetId] = useState(() => room.players[0]?.id || '');
  const [betAmount, setBetAmount] = useState('50');
  const [betPhone, setBetPhone] = useState('');
  const [betTxCode, setBetTxCode] = useState('');
  const [copiedNum, setCopiedNum] = useState(false);

  const localPlayer = room.players.find((p) => p.id === localPlayerId);
  const isAdmin = Boolean(localPlayer?.isAdmin);
  const wager = room.settings.wager;
  const ledger = room.wagerState;
  const isFreeBetting = wager.entryFeeKes === 0;

  const effectiveTargetId =
    room.players.some((p) => p.id === betTargetId) ? betTargetId : room.players[0]?.id || '';

  const handleCopyNumber = async () => {
    soundEngine.playUiClick();
    try {
      await navigator.clipboard.writeText(wager.mpesaSendNumber);
      setCopiedNum(true);
      setTimeout(() => setCopiedNum(false), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  const winRuleLabel =
    wager.winRule === 'target_pct'
      ? `First to ${wager.targetPct}% Territory`
      : wager.winRule === 'last_standing'
      ? 'Last Player Standing'
      : '3-Min Highest Territory';

  const splitLabel =
    wager.payoutSplit === 'top_two'
      ? '80% Winner · 20% 2nd'
      : wager.payoutSplit === 'host_cut_10'
      ? '90% Winner · 10% Host'
      : '100% Winner Takes All';

  return (
    <div className="space-y-3">
      {/* Live Pot Summary */}
      <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-slate-900 dark:text-white">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-semibold tracking-wide text-amber-700 uppercase dark:text-amber-300">
              {isFreeBetting ? 'Free Friendly Betting' : 'Total Match Pot'}
            </div>
            <div className="font-mono-num text-2xl font-extrabold text-amber-700 dark:text-amber-300">
              {isFreeBetting ? 'FREE (0 KES)' : `KES ${ledger.totalPotKes.toLocaleString()}`}
            </div>
          </div>
          <div className="text-right">
            <div className="text-[11px] text-slate-600 dark:text-slate-300">
              Entry:{' '}
              <strong className="font-mono-num">
                {isFreeBetting ? 'Free' : `KES ${wager.entryFeeKes}`}
              </strong>
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {isFreeBetting ? (
                <>
                  Picks: <strong className="font-mono-num">{ledger.sideBets.length}</strong>
                </>
              ) : (
                <>
                  Side Bets: <strong className="font-mono-num">KES {ledger.sideBetPotKes}</strong>
                </>
              )}
            </div>
          </div>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300">
          <span>{winRuleLabel}</span>
          {!isFreeBetting && (
            <>
              <span aria-hidden="true">·</span>
              <span>{splitLabel}</span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span className={wager.bettingOpen ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500'}>
            {wager.bettingOpen ? 'Betting Open' : 'Betting Locked'}
          </span>
        </div>
      </div>

      {/* Free Entry Banner OR M-Pesa Payment Card */}
      {isFreeBetting ? (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>Free Room Seat Unlocked! Place free winner predictions below with zero M-Pesa fee.</span>
        </div>
      ) : (
        !isAdmin &&
        wager.entryFeeKes > 0 && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3">
            {localPlayer?.seatStatus === 'paid' ? (
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>
                  Spot Unlocked (KES {localPlayer.paidAmountKes.toLocaleString()} verified in Pot)
                </span>
              </div>
            ) : localPlayer?.seatStatus === 'pending_review' ? (
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-700 dark:text-amber-300">
                <Clock className="h-4 w-4 shrink-0" />
                <span>M-Pesa receipt submitted — waiting for Room Admin to approve your spot.</span>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                    <Lock className="h-3.5 w-3.5 text-amber-500" />
                    <span>Pay KES {wager.entryFeeKes} via M-Pesa to Unlock Spot</span>
                  </div>
                </div>

                {/* Send Money Details */}
                <div className="rounded-lg border border-emerald-600/25 bg-white p-2.5 text-xs dark:bg-slate-900">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    M-Pesa Send Money / Till to{' '}
                    <strong className="text-slate-800 dark:text-slate-200">{wager.mpesaRecipientName}</strong>:
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <span className="font-mono-num text-sm font-bold text-emerald-700 dark:text-emerald-400">
                      {wager.mpesaSendNumber}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyNumber}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      {copiedNum ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                      <span>{copiedNum ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                </div>

                {/* Submission Form */}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Your M-Pesa Phone (07...)"
                    className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-900 outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                  <input
                    type="text"
                    maxLength={14}
                    value={txCode}
                    onChange={(e) => setTxCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                    placeholder="M-Pesa Code (e.g. SHK84P2M9Q)"
                    className="h-10 rounded-lg border border-slate-200 bg-white px-3 font-mono-num text-xs font-bold uppercase text-slate-900 outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={!wager.bettingOpen}
                    onClick={() => {
                      soundEngine.playUiClick();
                      onSubmitMpesaClaim(phone, txCode);
                    }}
                    className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white transition-colors hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <Banknote className="h-3.5 w-3.5" />
                    <span>Submit M-Pesa Code</span>
                  </button>
                  {ledger.darajaConfigured && (
                    <button
                      type="button"
                      disabled={!wager.bettingOpen}
                      onClick={() => {
                        soundEngine.playUiClick();
                        onTriggerStkPush(phone, 'seat');
                      }}
                      className="inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-emerald-600 px-3 text-xs font-bold text-emerald-700 transition-colors hover:bg-emerald-600/10 disabled:opacity-50 dark:text-emerald-300"
                    >
                      <Smartphone className="h-3.5 w-3.5" />
                      <span>STK Prompt</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )
      )}

      {/* Feedback Notice */}
      {mpesaFeedback && (
        <div
          className={`rounded-lg px-3 py-2 text-xs font-medium ${
            mpesaFeedback.type === 'error'
              ? 'bg-red-500/15 text-red-700 dark:text-red-300'
              : 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
          }`}
        >
          {mpesaFeedback.text}
        </div>
      )}

      {/* Live Player Side Bets ("Back a Player" — Free or M-Pesa) */}
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
            <TrendingUp className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
            <span>{isFreeBetting ? 'Back a Player (Free Prediction)' : 'Place Side Bet on Any Player'}</span>
          </div>
          <span className="font-mono-num text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            {ledger.sideBets.filter((b) => b.status === 'approved').length} active
          </span>
        </div>

        {isFreeBetting ? (
          <div className="mt-2 flex gap-2">
            <select
              value={effectiveTargetId}
              onChange={(e) => setBetTargetId(e.target.value)}
              className="h-10 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-900 outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              {room.players.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} {p.isAdmin ? '(Admin)' : ''}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!wager.bettingOpen || !effectiveTargetId}
              onClick={() => {
                soundEngine.playUiClick();
                onSubmitSideBet(effectiveTargetId, 0, 'FREE', 'FREE');
              }}
              className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-xs font-bold text-white transition-colors hover:bg-emerald-700 disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Place Free Bet</span>
            </button>
          </div>
        ) : (
          <>
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              <select
                value={effectiveTargetId}
                onChange={(e) => setBetTargetId(e.target.value)}
                className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-900 outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              >
                {room.players.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} {p.isAdmin ? '(Admin)' : ''}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={10}
                max={50000}
                value={betAmount}
                onChange={(e) => setBetAmount(e.target.value)}
                placeholder="KES Amount"
                className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 font-mono-num text-xs font-bold text-slate-900 outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
              <input
                type="tel"
                value={betPhone}
                onChange={(e) => setBetPhone(e.target.value)}
                placeholder="M-Pesa Phone"
                className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-900 outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
              <input
                type="text"
                maxLength={14}
                value={betTxCode}
                onChange={(e) => setBetTxCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                placeholder="M-Pesa Ref Code"
                className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 font-mono-num text-xs font-bold uppercase text-slate-900 outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>

            <button
              type="button"
              disabled={!wager.bettingOpen || !effectiveTargetId}
              onClick={() => {
                soundEngine.playUiClick();
                onSubmitSideBet(
                  effectiveTargetId,
                  Math.max(10, Math.round(Number(betAmount) || 50)),
                  betPhone,
                  betTxCode
                );
                setBetTxCode('');
              }}
              className="mt-2 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-bold text-white transition-colors hover:bg-blue-700 disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Place Bet on Winner</span>
            </button>
          </>
        )}

        {ledger.sideBets.length > 0 && (
          <div className="scroll-touch mt-2.5 max-h-24 space-y-1 overflow-y-auto">
            {ledger.sideBets.slice(-6).map((b) => (
              <div
                key={b.id}
                className="flex items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5 text-[11px] dark:bg-slate-900"
              >
                <span className="truncate text-slate-700 dark:text-slate-300">
                  <strong>{b.bettorName}</strong> → {b.targetPlayerName}
                </span>
                <span
                  className={`shrink-0 font-mono-num font-bold ${
                    b.status === 'approved'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : b.status === 'rejected'
                      ? 'text-red-500'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {b.amountKes === 0 ? 'Free Pick' : `KES ${b.amountKes} · ${b.status}`}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
