import { useEffect, useRef } from 'react';
import { Flame, ShieldAlert, Skull } from 'lucide-react';
import type { ClientMessage, DuelState, Player } from '../../shared/types';
import { PLAYER_COLOR_MAP } from '../../utils/playerTheme';
import { PlayerAvatar } from '../PlayerAvatar';
import { soundFX } from '../../utils/sound';

interface DuelGameProps {
  state: DuelState;
  players: Player[];
  youId: string;
  send: (msg: ClientMessage) => void;
}

export function DuelGame({ state, players, youId, send }: DuelGameProps) {
  const prevPhaseRef = useRef(state.phase);
  const prevDrawCountRef = useRef(state.drawOrder.length);
  const sendRef = useRef(send);
  sendRef.current = send;

  const hasFalseStart = Boolean(state.falseStarts[youId]);
  const myDrawIndex = state.drawOrder.indexOf(youId);
  const hasDrawn = myDrawIndex >= 0;

  useEffect(() => {
    if (state.phase !== prevPhaseRef.current) {
      prevPhaseRef.current = state.phase;
      if (state.phase === 'FAKE') {
        soundFX.playWarn();
      } else if (state.phase === 'DRAW') {
        soundFX.playSuccess();
      } else if (state.phase === 'SHOWDOWN') {
        soundFX.playFanfare();
      }
    }
  }, [state.phase]);

  useEffect(() => {
    if (state.drawOrder.length > prevDrawCountRef.current) {
      prevDrawCountRef.current = state.drawOrder.length;
      soundFX.playShot();
    } else if (state.drawOrder.length < prevDrawCountRef.current) {
      prevDrawCountRef.current = state.drawOrder.length;
    }
  }, [state.drawOrder.length]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        sendRef.current({ type: 'game:duelFire' });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleTrigger = () => {
    if (hasFalseStart || hasDrawn || state.phase === 'SHOWDOWN') return;
    if (state.phase === 'DRAW') {
      soundFX.playShot();
    } else {
      soundFX.playError();
    }
    send({ type: 'game:duelFire' });
  };

  const isDraw = state.phase === 'DRAW';
  const isFake = state.phase === 'FAKE';
  const isShowdown = state.phase === 'SHOWDOWN';
  const secondsLeft = Math.ceil(state.timeLeftMs / 1000);

  return (
    <div className="max-w-4xl mx-auto px-2.5 sm:px-6 py-2.5 sm:py-5 space-y-3 sm:space-y-5 pb-20 sm:pb-24">
      {/* Header */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3 sm:p-5 flex items-center justify-between gap-3">
        <div>
          <p className="text-[11px] sm:text-xs font-semibold text-amber-400">
            مبارزة <span className="font-mono-tabular">{state.subRound}</span> من{' '}
            <span className="font-mono-tabular">{state.totalSubRounds}</span>
          </p>
          <h2 className="font-display text-lg sm:text-2xl font-extrabold text-slate-50">
            مبارزة الغرب المتوحش
          </h2>
        </div>

        <div className="text-center px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 shrink-0">
          <p className="text-[10px] sm:text-[11px] text-slate-400">الوقت</p>
          <p className="font-mono-tabular text-lg sm:text-xl font-bold text-slate-100">{secondsLeft}s</p>
        </div>
      </div>

      {/* Western Standoff Stage */}
      <div
        className={`relative rounded-2xl border-2 p-5 sm:p-8 overflow-hidden transition-colors ${
          isDraw
            ? 'bg-emerald-950/60 border-emerald-400'
            : isFake
            ? 'bg-rose-950/50 border-rose-400'
            : 'bg-gradient-to-b from-amber-950/35 via-slate-900 to-slate-950 border-slate-800'
        }`}
      >
        {/* Horizon dust glow */}
        <div className="text-center space-y-2 mb-6 sm:mb-8">
          <p
            className={`font-display text-2xl sm:text-4xl font-extrabold tracking-tight ${
              isDraw
                ? 'text-emerald-300 scale-105 transition-transform'
                : isFake
                ? 'text-rose-300'
                : 'text-amber-300'
            }`}
          >
            {state.cueText}
          </p>
          <p className="text-xs sm:text-sm text-slate-400">
            {isDraw
              ? 'اضغط زر الإطلاق بأقصى سرعة!'
              : isFake
              ? 'فخ تمويه — لا تلمس الزر!'
              : isShowdown
              ? 'تجهّز للمبارزة التالية…'
              : 'انتظر الإشارة الخضراء وتجاهل أي خدعة'}
          </p>
        </div>

        {/* Duelists Lineup */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5 sm:gap-3">
          {players.map((p) => {
            const theme = PLAYER_COLOR_MAP[p.color];
            const falseStart = state.falseStarts[p.id];
            const rankIdx = state.drawOrder.indexOf(p.id);
            const reactionMs = state.reactionTimesMs[p.id];
            const totalPts = state.scoresThisGame[p.id] ?? 0;
            const isYou = p.id === youId;

            return (
              <div
                key={p.id}
                className={`p-3 sm:p-3.5 rounded-xl border flex flex-col items-center text-center gap-2 transition-all ${
                  falseStart
                    ? 'bg-rose-950/50 border-rose-500/60 opacity-75'
                    : rankIdx === 0
                    ? 'bg-emerald-950/60 border-emerald-400'
                    : rankIdx > 0
                    ? 'bg-slate-900 border-emerald-500/40'
                    : isYou
                    ? 'bg-slate-900 border-amber-400/60'
                    : 'bg-slate-900/80 border-slate-800'
                }`}
              >
                <PlayerAvatar avatar={p.avatar} color={p.color} size="sm" isBot={p.isBot} />
                <div className="w-full min-w-0">
                  <p className="text-xs font-bold text-slate-100 truncate">
                    {p.name}
                    {isYou ? ' (أنت)' : ''}
                  </p>
                  <p className={`font-mono-tabular text-sm font-extrabold ${theme.text}`}>
                    {totalPts >= 0 ? `+${totalPts}` : totalPts}
                  </p>
                </div>

                {falseStart ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-300">
                    <Skull className="w-3.5 h-3.5" />
                    تسرّع! (-25)
                  </span>
                ) : rankIdx >= 0 ? (
                  <span dir="ltr" className="font-mono-tabular text-xs font-bold text-emerald-300">
                    #{rankIdx + 1} · {reactionMs}ms
                  </span>
                ) : (
                  <span className="text-[11px] text-slate-400">متأهّب…</span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Giant Mobile Quick-Draw Button */}
      <button
        type="button"
        disabled={hasFalseStart || hasDrawn || isShowdown}
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          e.preventDefault();
          handleTrigger();
        }}
        className={`w-full min-h-[104px] sm:min-h-[120px] rounded-2xl font-display text-2xl sm:text-3xl font-extrabold flex flex-col items-center justify-center gap-1.5 transition-all select-none touch-manipulation cursor-pointer ${
          hasFalseStart
            ? 'bg-rose-950 border-2 border-rose-500/50 text-rose-300 cursor-not-allowed'
            : hasDrawn
            ? 'bg-slate-900 border-2 border-emerald-400 text-emerald-300 cursor-default'
            : isDraw
            ? 'bg-emerald-400 text-slate-950 shadow-[0_7px_0_#065f46] active:translate-y-1 active:shadow-none hover:bg-emerald-300'
            : isFake
            ? 'bg-rose-500/20 border-2 border-rose-400 text-rose-200 active:scale-[0.99]'
            : 'bg-amber-400 text-slate-950 shadow-[0_7px_0_#92400e] active:translate-y-1 active:shadow-none hover:bg-amber-300'
        }`}
      >
        {hasFalseStart ? (
          <>
            <ShieldAlert className="w-7 h-7" />
            <span>سلاحك معطّل! أطلقت مبكراً (-25)</span>
          </>
        ) : hasDrawn ? (
          <span>
            أطلقت في المركز #{myDrawIndex + 1} ({state.reactionTimesMs[youId]}ms)!
          </span>
        ) : isDraw ? (
          <>
            <Flame className="w-8 h-8" />
            <span>أطلق النار الآن!</span>
          </>
        ) : isFake ? (
          <span>احذر… خدعة تمويه!</span>
        ) : (
          <span>اسحب وأطلق عند الإشارة الخضراء</span>
        )}
      </button>
    </div>
  );
}
