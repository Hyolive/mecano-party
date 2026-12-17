import { useEffect, useRef, useState } from 'react';
import { EyeOff, Hand } from 'lucide-react';
import type { ChronoState, ClientMessage, Player } from '../../shared/types';
import { PLAYER_COLOR_MAP } from '../../utils/playerTheme';
import { PlayerAvatar } from '../PlayerAvatar';
import { soundFX } from '../../utils/sound';

interface ChronoGameProps {
  state: ChronoState;
  players: Player[];
  youId: string;
  send: (msg: ClientMessage) => void;
}

export function ChronoGame({ state, players, youId, send }: ChronoGameProps) {
  const localStartRef = useRef<number>(Date.now() - state.elapsedMs);
  const [displayMs, setDisplayMs] = useState(state.elapsedMs);

  const iHaveStopped = Boolean(state.hasStopped[youId]);
  const myStoppedVal = state.stoppedAt[youId];
  const isHidden = displayMs >= state.hideAfterMs && !state.revealed;

  useEffect(() => {
    localStartRef.current = Date.now() - state.elapsedMs;
  }, [state.elapsedMs]);

  useEffect(() => {
    if (state.revealed) {
      soundFX.playSuccess();
      return;
    }
    let raf = 0;
    const tick = () => {
      setDisplayMs(Date.now() - localStartRef.current);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [state.revealed]);

  const handleStop = () => {
    if (iHaveStopped || state.revealed || displayMs < 450) return;
    soundFX.playClick();
    send({ type: 'game:chronoStop' });
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        handleStop();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [iHaveStopped, state.revealed, displayMs]);

  const dialMax = 12000;
  const targetAngle = (state.targetMs / dialMax) * 360;
  const liveAngle = Math.min(360, (displayMs / dialMax) * 360);

  return (
    <div className="max-w-4xl mx-auto px-3 sm:px-6 py-3 sm:py-6 space-y-3 sm:space-y-6 pb-20 sm:pb-24">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-8 flex flex-col items-center gap-4 sm:gap-6">
        <div className="text-center space-y-1">
          <p className="text-xs font-semibold text-amber-400">الهدف الزمني المطلوب</p>
          <p dir="ltr" className="font-mono-tabular text-3xl sm:text-5xl font-extrabold text-amber-300">
            {(state.targetMs / 1000).toFixed(2)} s
          </p>
        </div>

        {/* Physical Analog + Digital Stopwatch Dial */}
        <div className="relative w-48 h-48 sm:w-64 sm:h-64 flex items-center justify-center">
          <svg viewBox="0 0 220 220" className="w-full h-full">
            <circle cx="110" cy="110" r="100" fill="#0f172a" stroke="#334155" strokeWidth="6" />
            <circle cx="110" cy="110" r="90" fill="none" stroke="#1e293b" strokeWidth="2" />

            {Array.from({ length: 12 }).map((_, idx) => {
              const deg = idx * 30;
              return (
                <line
                  key={idx}
                  x1="110"
                  y1="16"
                  x2="110"
                  y2={idx % 3 === 0 ? '28' : '23'}
                  stroke={idx % 3 === 0 ? '#94a3b8' : '#475569'}
                  strokeWidth={idx % 3 === 0 ? '3' : '1.5'}
                  transform={`rotate(${deg} 110 110)`}
                />
              );
            })}

            <g transform={`rotate(${targetAngle} 110 110)`}>
              <polygon points="110,12 104,24 116,24" fill="#fbbf24" />
            </g>

            {state.revealed &&
              players.map((p) => {
                const stopped = state.stoppedAt[p.id];
                if (stopped === null || stopped === undefined) return null;
                const ang = Math.min(360, (stopped / dialMax) * 360);
                const theme = PLAYER_COLOR_MAP[p.color];
                return (
                  <line
                    key={p.id}
                    x1="110"
                    y1="110"
                    x2="110"
                    y2="28"
                    stroke={theme.hex}
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    transform={`rotate(${ang} 110 110)`}
                  />
                );
              })}

            {!isHidden && !state.revealed && (
              <line
                x1="110"
                y1="116"
                x2="110"
                y2="26"
                stroke="#34d399"
                strokeWidth="3"
                strokeLinecap="round"
                transform={`rotate(${liveAngle} 110 110)`}
              />
            )}

            <circle cx="110" cy="110" r="7" fill="#fbbf24" />
          </svg>

          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            {isHidden ? (
              <div className="bg-slate-800/95 border-2 border-slate-600 rounded-xl px-4 py-3 text-center shadow-xl">
                <EyeOff className="w-5 h-5 text-amber-400 mx-auto mb-1" />
                <p className="font-display text-lg font-bold text-slate-100">الغطاء مُغلق</p>
                <p className="text-[11px] text-slate-400">احسب الوقت في ذهنك</p>
              </div>
            ) : (
              <div className="mt-20 bg-slate-950/90 border border-slate-700 rounded-lg px-3 py-1">
                <span className="font-mono-tabular text-lg font-bold text-emerald-300">
                  {state.revealed ? 'تم الكشف' : `${(displayMs / 1000).toFixed(2)} s`}
                </span>
              </div>
            )}
          </div>
        </div>

        {!state.revealed && (
          <div className="w-full flex justify-center">
            {iHaveStopped ? (
              <div className="px-6 py-4 rounded-xl bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 font-semibold text-center">
                تم تثبيت العقرب
                {myStoppedVal ? (
                  <>
                    {' '}عند{' '}
                    <span dir="ltr" className="font-mono-tabular font-bold">
                      {(myStoppedVal / 1000).toFixed(2)} s
                    </span>
                  </>
                ) : ''} — بانتظار البقية…
              </div>
            ) : (
              <button
                type="button"
                disabled={displayMs < 450}
                onContextMenu={(e) => e.preventDefault()}
                onPointerDown={(e) => {
                  e.preventDefault();
                  handleStop();
                }}
                className="w-full max-w-sm py-5 rounded-2xl bg-amber-400 text-slate-950 font-display text-xl sm:text-2xl font-extrabold shadow-[0_6px_0_#92400e] hover:bg-amber-300 active:translate-y-1 active:shadow-none transition-all inline-flex items-center justify-center gap-3 cursor-pointer disabled:opacity-40 select-none touch-manipulation"
              >
                <Hand className="w-6 h-6" />
                <span>إيقاف!</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Player Status Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3">
        {players.map((p) => {
          const stopped = state.hasStopped[p.id];
          const val = state.stoppedAt[p.id];
          const theme = PLAYER_COLOR_MAP[p.color];
          const diff = val !== null && val !== undefined ? val - state.targetMs : null;
          return (
            <div
              key={p.id}
              className="p-4 rounded-xl bg-slate-900 border border-slate-800 flex flex-col items-center text-center gap-2"
            >
              <PlayerAvatar avatar={p.avatar} color={p.color} size="sm" isBot={p.isBot} />
              <p className="text-sm font-semibold text-slate-100 truncate w-full">
                {p.name}
                {p.id === youId ? ' (أنت)' : ''}
              </p>
              {state.revealed && val !== null && val !== undefined ? (
                <div>
                  <p dir="ltr" className={`font-mono-tabular text-base font-bold ${theme.text}`}>
                    {(val / 1000).toFixed(2)} s
                  </p>
                  {diff !== null && (
                    <p dir="ltr" className="font-mono-tabular text-xs text-slate-400">
                      {diff >= 0 ? `+${(diff / 1000).toFixed(2)}` : (diff / 1000).toFixed(2)} s
                    </p>
                  )}
                </div>
              ) : (
                <p className={`text-xs font-medium ${stopped ? 'text-emerald-400' : 'text-slate-500'}`}>
                  {stopped ? 'تم التثبيت' : 'يحسب…'}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
