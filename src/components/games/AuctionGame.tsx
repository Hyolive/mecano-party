import { useEffect, useRef } from 'react';
import { AlertTriangle, Check, Gavel, Lock, Sparkles } from 'lucide-react';
import type { AuctionState, ClientMessage, Player } from '../../shared/types';
import { PLAYER_COLOR_MAP } from '../../utils/playerTheme';
import { PlayerAvatar } from '../PlayerAvatar';
import { soundFX } from '../../utils/sound';

interface AuctionGameProps {
  state: AuctionState;
  players: Player[];
  youId: string;
  send: (msg: ClientMessage) => void;
}

const BID_OPTIONS = [0, 15, 30, 50, 75];

export function AuctionGame({ state, players, youId, send }: AuctionGameProps) {
  const prevRevealedRef = useRef(state.revealed);
  const myBid = state.bids[youId] ?? null;

  useEffect(() => {
    if (state.revealed && !prevRevealedRef.current) {
      if (state.vault.actualValue < 0) {
        soundFX.playBoom();
      } else {
        soundFX.playFanfare();
      }
    }
    prevRevealedRef.current = state.revealed;
  }, [state.revealed, state.vault.actualValue]);

  const secondsLeft = Math.ceil(state.timeLeftMs / 1000);

  return (
    <div className="max-w-4xl mx-auto px-2.5 sm:px-6 py-2.5 sm:py-5 space-y-3 sm:space-y-5 pb-20 sm:pb-24">
      {/* Header */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3 sm:p-5 flex items-center justify-between gap-3">
        <div>
          <p className="text-[11px] sm:text-xs font-semibold text-amber-400">
            مزاد <span className="font-mono-tabular">{state.subRound}</span> من{' '}
            <span className="font-mono-tabular">{state.totalSubRounds}</span>
          </p>
          <h2 className="font-display text-lg sm:text-2xl font-extrabold text-slate-50">
            المزاد السري على الخزائن
          </h2>
        </div>

        <div className="text-center px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 shrink-0">
          <p className="text-[10px] sm:text-[11px] text-slate-400">الوقت</p>
          <p className="font-mono-tabular text-lg sm:text-xl font-bold text-slate-100">{secondsLeft}s</p>
        </div>
      </div>

      {/* Vault Showcase Card */}
      <div
        className={`rounded-2xl border-2 p-5 sm:p-7 text-center space-y-3 ${
          state.revealed
            ? state.vault.actualValue < 0
              ? 'bg-rose-950/40 border-rose-400'
              : 'bg-emerald-950/40 border-emerald-400'
            : state.vault.isRisky
            ? 'bg-slate-900 border-amber-400/50'
            : 'bg-slate-900 border-sky-400/40'
        }`}
      >
        <div className="w-14 h-14 mx-auto rounded-2xl bg-slate-950 border border-slate-700 flex items-center justify-center">
          {state.revealed ? (
            state.vault.actualValue < 0 ? (
              <AlertTriangle className="w-7 h-7 text-rose-400" />
            ) : (
              <Sparkles className="w-7 h-7 text-emerald-400" />
            )
          ) : (
            <Lock className="w-7 h-7 text-amber-400" />
          )}
        </div>

        <h3 className="font-display text-xl sm:text-2xl font-extrabold text-slate-50">
          {state.vault.title}
        </h3>

        <p className="text-sm sm:text-base text-slate-300 font-medium">
          {state.revealed
            ? state.vault.actualValue < 0
              ? `كانت الخزنة مفخخة! (${state.vault.actualValue} نقطة)`
              : `قيمة الخزنة الحقيقية: +${state.vault.actualValue} نقطة`
            : state.vault.clue}
        </p>

        {state.revealed && (
          <p className="text-xs sm:text-sm font-bold text-amber-300 pt-1">
            {state.winnerIds.length > 0
              ? `الفائز بالمزاد: ${state.winnerIds
                  .map((id) => players.find((p) => p.id === id)?.name ?? 'لاعب')
                  .join(' و ')}`
              : 'لم يزايد أحد — بقيت الخزنة مغلقة!'}
          </p>
        )}
      </div>

      {/* Secret Bid Buttons */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-100">
            <Gavel className="w-4 h-4 text-amber-400" />
            <span>
              {state.revealed
                ? 'تم الكشف عن جميع العروض!'
                : myBid !== null
                ? `عرضك السري الحالي: ${myBid} نقطة (يمكنك تغييره قبل الإغلاق)`
                : 'اختر قيمة مزايدتك السرية:'}
            </span>
          </div>
        </div>

        <div dir="ltr" className="grid grid-cols-5 gap-2 sm:gap-3">
          {BID_OPTIONS.map((amt) => {
            const selected = myBid === amt;
            return (
              <button
                key={amt}
                type="button"
                disabled={state.revealed}
                onContextMenu={(e) => e.preventDefault()}
                onPointerDown={(e) => {
                  e.preventDefault();
                  if (state.revealed) return;
                  soundFX.playClick();
                  send({ type: 'game:auctionBid', amount: amt });
                }}
                className={`min-h-[60px] rounded-xl border-2 font-mono-tabular text-base sm:text-lg font-extrabold flex flex-col items-center justify-center transition-all select-none touch-manipulation cursor-pointer ${
                  selected
                    ? 'bg-amber-400 text-slate-950 border-amber-200 shadow-[0_4px_0_#92400e]'
                    : 'bg-slate-950 text-slate-200 border-slate-800 hover:border-slate-600 active:scale-95'
                } ${state.revealed ? 'opacity-70 cursor-default' : ''}`}
              >
                <span>{amt}</span>
                <span className="text-[10px] font-sans font-semibold opacity-75">
                  {amt === 0 ? 'تمرير' : 'نقطة'}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Players & Bids */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5 sm:gap-3">
        {players.map((p) => {
          const theme = PLAYER_COLOR_MAP[p.color];
          const pts = state.scoresThisGame[p.id] ?? 0;
          const bid = state.bids[p.id];
          const committed = state.hasBid[p.id];
          const isWinner = state.revealed && state.winnerIds.includes(p.id);
          const isYou = p.id === youId;

          return (
            <div
              key={p.id}
              className={`p-3 rounded-xl border flex flex-col items-center text-center gap-1.5 ${
                isWinner
                  ? 'bg-emerald-950/50 border-emerald-400'
                  : isYou
                  ? 'bg-slate-900 border-amber-400/50'
                  : 'bg-slate-900 border-slate-800'
              }`}
            >
              <PlayerAvatar avatar={p.avatar} color={p.color} size="sm" isBot={p.isBot} />
              <p className="text-xs font-bold text-slate-100 truncate w-full">
                {p.name}
                {isYou ? ' (أنت)' : ''}
              </p>
              <p className={`font-mono-tabular text-base font-extrabold ${theme.text}`}>{pts}</p>
              <p className="text-[11px] text-slate-400 flex items-center gap-1">
                {state.revealed ? (
                  <span className="font-mono-tabular font-bold text-amber-300">
                    عرض: {bid ?? 0}
                  </span>
                ) : committed ? (
                  <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                    <Check className="w-3 h-3" />
                    مغلق
                  </span>
                ) : (
                  <span>يفكر…</span>
                )}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
