import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Eye, Flag, OctagonAlert, Play, Zap } from 'lucide-react';
import type { ClientMessage, Player, ScannerState } from '../../shared/types';
import { PLAYER_COLOR_MAP } from '../../utils/playerTheme';
import { PlayerAvatar } from '../PlayerAvatar';
import { soundFX } from '../../utils/sound';

interface ScannerGameProps {
  state: ScannerState;
  players: Player[];
  youId: string;
  send: (msg: ClientMessage) => void;
}

export function ScannerGame({ state, players, youId, send }: ScannerGameProps) {
  const [holding, setHolding] = useState(false);
  const [justZapped, setJustZapped] = useState(false);
  const prevLightRef = useRef(state.light);
  const prevStunRef = useRef(state.stunnedUntil[youId] ?? 0);

  const isFinished = state.finishOrder.includes(youId);
  const isStunned = Date.now() < (state.stunnedUntil[youId] ?? 0);

  useEffect(() => {
    if (state.light !== prevLightRef.current) {
      if (state.light === 'WARN') soundFX.playWarn();
      else if (state.light === 'RED') soundFX.playTick();
      else soundFX.playSuccess();
      prevLightRef.current = state.light;
    }
  }, [state.light]);

  useEffect(() => {
    const curStun = state.stunnedUntil[youId] ?? 0;
    if (curStun > prevStunRef.current) {
      soundFX.playZap();
      setHolding(false);
      setJustZapped(true);
      setTimeout(() => setJustZapped(false), 500);
      prevStunRef.current = curStun;
    }
  }, [state.stunnedUntil, youId]);

  const setMove = (active: boolean) => {
    if (isFinished || isStunned) active = false;
    setHolding(active);
    send({ type: 'game:scannerMove', active });
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        setMove(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        setMove(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      send({ type: 'game:scannerMove', active: false });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFinished, isStunned]);

  const lightConfig =
    state.light === 'GREEN'
      ? {
          label: 'طريق مفتوح — تقدم!',
          sub: 'الماسح الضوئي مغلق · المسار آمن',
          box: 'bg-emerald-500/15 border-emerald-400 text-emerald-300',
          icon: <Play className="w-7 h-7 fill-current" />,
        }
      : state.light === 'WARN'
      ? {
          label: 'تنبيه — توقف الآن!',
          sub: 'الماسح يدور باتجاه المسار…',
          box: 'bg-amber-500/20 border-amber-400 text-amber-300',
          icon: <AlertTriangle className="w-7 h-7" />,
        }
      : {
          label: 'مسح ليزر نشط — اثبت!',
          sub: 'أي حركة تؤدي لصعقة كهربائية',
          box: 'bg-rose-500/20 border-rose-500 text-rose-300',
          icon: <OctagonAlert className="w-7 h-7" />,
        };

  return (
    <div className={`max-w-4xl mx-auto px-3 sm:px-6 py-3 sm:py-6 space-y-3 sm:space-y-6 pb-20 sm:pb-24 ${justZapped ? 'animate-arcade-shake' : ''}`}>
      {/* Turret + Light Status Header */}
      <div className={`rounded-2xl border-2 p-3.5 sm:p-5 flex items-center justify-between gap-3 sm:gap-4 transition-colors ${lightConfig.box}`}>
        <div className="flex items-center gap-3 sm:gap-4">
          <div className="w-11 h-11 sm:w-14 sm:h-14 rounded-xl bg-slate-950/70 border border-current/30 flex items-center justify-center shrink-0">
            {lightConfig.icon}
          </div>
          <div>
            <p className="font-display text-lg sm:text-2xl font-extrabold">{lightConfig.label}</p>
            <p className="text-[11px] sm:text-xs opacity-85">
              {lightConfig.sub} · المتبقي{' '}
              <span className="font-mono-tabular font-bold">{(state.timeLeftMs / 1000).toFixed(1)} ث</span>
            </p>
          </div>
        </div>

        {/* Visual Robot Turret Eye */}
        <div className="hidden sm:flex items-center gap-3">
          <div
            className={`w-12 h-12 rounded-full border-2 flex items-center justify-center transition-transform duration-300 ${
              state.light === 'GREEN'
                ? 'border-emerald-400 bg-slate-950 rotate-180'
                : state.light === 'WARN'
                ? 'border-amber-400 bg-amber-950/40 rotate-90'
                : 'border-rose-500 bg-rose-950/60 rotate-0'
            }`}
            aria-hidden="true"
          >
            <Eye className="w-6 h-6" />
          </div>
          <div className="text-center text-xs font-semibold">
            <Flag className="w-4 h-4 inline ml-1" />
            <span className="font-mono-tabular">{state.finishOrder.length}/{players.length}</span>
          </div>
        </div>
      </div>

      {/* Mechanical Corridor Rails */}
      <div className="relative bg-slate-900 border border-slate-800 rounded-2xl p-3 sm:p-5 space-y-2.5 sm:space-y-4 overflow-hidden">
        {state.light === 'RED' && (
          <div
            className="absolute inset-0 bg-gradient-to-r from-transparent via-rose-500/15 to-rose-500/25 pointer-events-none border-r-4 border-rose-500"
            aria-hidden="true"
          />
        )}

        {players.map((p) => {
          const pct = Math.min(100, Math.round(state.positions[p.id] ?? 0));
          const stunned = Date.now() < (state.stunnedUntil[p.id] ?? 0);
          const finishIdx = state.finishOrder.indexOf(p.id);
          const theme = PLAYER_COLOR_MAP[p.color];
          const isMovingMe = p.id === youId && holding && !stunned && !isFinished;

          return (
            <div key={p.id} className="space-y-1 sm:space-y-1.5 relative z-10">
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-100">
                    {p.name}
                    {p.id === youId ? ' (أنت)' : ''}
                  </span>
                  {stunned && (
                    <span className="inline-flex items-center gap-1 text-rose-400 font-bold">
                      <Zap className="w-3.5 h-3.5 fill-current" />
                      صُعق (-18%)
                    </span>
                  )}
                  {finishIdx !== -1 && (
                    <span className="text-emerald-400 font-bold">وصل #{finishIdx + 1}</span>
                  )}
                </div>
                <span className="font-mono-tabular text-slate-400">{pct}%</span>
              </div>

              {/* Steel rail (LTR forced for consistent left-to-right track progress) */}
              <div
                dir="ltr"
                className="relative h-11 sm:h-14 rounded-xl bg-slate-950 border border-slate-800 overflow-hidden flex items-center px-2"
              >
                <div
                  className="absolute right-0 top-0 bottom-0 w-4 bg-amber-400/20 border-l-2 border-dashed border-amber-400"
                  aria-hidden="true"
                />
                <div className="absolute left-3 right-5 h-0.5 bg-slate-800 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <div
                  className={`h-full absolute left-0 top-0 opacity-20 transition-all duration-75 ${theme.bar}`}
                  style={{ width: `${pct}%` }}
                />
                <div
                  className={`relative z-10 transition-all duration-75 ${
                    isMovingMe ? 'animate-step-hop' : stunned ? 'opacity-60' : ''
                  }`}
                  style={{ marginLeft: `calc(${Math.min(90, pct)}%)` }}
                >
                  <PlayerAvatar avatar={p.avatar} color={p.color} size="sm" isBot={p.isBot} />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Physical Arcade Pedal */}
      <div className="flex justify-center">
        {isFinished ? (
          <div className="px-6 py-4 rounded-xl bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 font-bold text-base">
            لقد عبرت خط النهاية!
          </div>
        ) : (
          <button
            type="button"
            disabled={isStunned}
            onContextMenu={(e) => e.preventDefault()}
            onPointerDown={(e) => {
              e.preventDefault();
              if (isStunned) return;
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {
                // ignore
              }
              setMove(true);
            }}
            onPointerUp={() => setMove(false)}
            onPointerCancel={() => setMove(false)}
            onLostPointerCapture={() => setMove(false)}
            className={`w-full max-w-md py-6 sm:py-6 rounded-2xl font-display text-lg sm:text-xl font-extrabold border-2 transition-all select-none touch-none cursor-pointer ${
              isStunned
                ? 'bg-rose-500/15 border-rose-500/50 text-rose-300 cursor-not-allowed'
                : holding
                ? 'bg-emerald-400 border-emerald-200 text-slate-950 translate-y-1'
                : 'bg-slate-800 border-slate-600 text-slate-50 shadow-[0_6px_0_#0f172a] hover:border-emerald-400'
            }`}
          >
            {isStunned
              ? 'مُصاب بالصعقة… انتظر'
              : holding
              ? 'جارٍ التقدم… (ارفع إصبعك للتوقف)'
              : 'اضغط مطولاً للتقدم'}
          </button>
        )}
      </div>
    </div>
  );
}
