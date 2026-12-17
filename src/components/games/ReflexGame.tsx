import { useEffect, useRef, useState } from 'react';
import { Bolt, Cog, Shield, Star, Zap } from 'lucide-react';
import type { ClientMessage, Player, ReflexColor, ReflexShape, ReflexState } from '../../shared/types';
import { PlayerAvatar } from '../PlayerAvatar';
import { soundFX } from '../../utils/sound';

interface ReflexGameProps {
  state: ReflexState;
  players: Player[];
  youId: string;
  send: (msg: ClientMessage) => void;
}

const COLOR_LABELS: Record<ReflexColor, { name: string; text: string; box: string }> = {
  emerald: {
    name: 'زمردي',
    text: 'text-emerald-300',
    box: 'bg-emerald-500/20 border-emerald-400 text-emerald-300',
  },
  amber: {
    name: 'كهرماني',
    text: 'text-amber-300',
    box: 'bg-amber-500/20 border-amber-400 text-amber-300',
  },
  sky: {
    name: 'سماوي',
    text: 'text-sky-300',
    box: 'bg-sky-500/20 border-sky-400 text-sky-300',
  },
  rose: {
    name: 'مرجاني',
    text: 'text-rose-300',
    box: 'bg-rose-500/20 border-rose-400 text-rose-300',
  },
};

const SHAPE_LABELS: Record<ReflexShape, string> = {
  star: 'نجمة',
  bolt: 'برق',
  shield: 'درع',
  gear: 'ترس',
};

function ShapeIcon({ shape, className }: { shape: ReflexShape; className: string }) {
  switch (shape) {
    case 'star':
      return <Star className={className} />;
    case 'bolt':
      return <Bolt className={className} />;
    case 'shield':
      return <Shield className={className} />;
    case 'gear':
      return <Cog className={className} />;
  }
}

export function ReflexGame({ state, players, youId, send }: ReflexGameProps) {
  const prevSignalIdRef = useRef<number | null>(null);
  const [falseStartShake, setFalseStartShake] = useState(false);
  const hitIndex = state.hitsThisRound.indexOf(youId);
  const alreadyHit = hitIndex !== -1;

  useEffect(() => {
    const sig = state.currentSignal;
    if (sig && sig.signalId !== prevSignalIdRef.current) {
      if (sig.isTarget) soundFX.playWarn();
      else soundFX.playTick();
      prevSignalIdRef.current = sig.signalId;
    }
  }, [state.currentSignal]);

  const handleTrigger = () => {
    if (alreadyHit) return;
    if (state.currentSignal?.isTarget) {
      soundFX.playSuccess();
    } else {
      soundFX.playError();
      setFalseStartShake(true);
      setTimeout(() => setFalseStartShake(false), 380);
    }
    send({ type: 'game:reflexTrigger' });
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        handleTrigger();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alreadyHit, state.currentSignal?.signalId]);

  const targetColorMeta = COLOR_LABELS[state.targetColor];
  const sig = state.currentSignal;
  const sigColorMeta = sig ? COLOR_LABELS[sig.color] : null;

  return (
    <div className={`max-w-4xl mx-auto px-3 sm:px-6 py-3 sm:py-6 space-y-3 sm:space-y-6 pb-20 sm:pb-24 ${falseStartShake ? 'animate-arcade-shake' : ''}`}>
      {/* Target Rule Banner */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-6 flex flex-wrap items-center justify-between gap-3 sm:gap-4">
        <div>
          <p className="text-xs font-semibold text-amber-400">
            السلسلة {state.subRound} من {state.totalSubRounds}
          </p>
          <h2 className="font-display text-lg sm:text-2xl font-bold text-slate-50">
            اضغط فقط عند ظهور:{' '}
            <span className={targetColorMeta.text}>
              {targetColorMeta.name} + {SHAPE_LABELS[state.targetShape]}
            </span>
          </h2>
          <p className="text-[11px] sm:text-xs text-slate-400 mt-1">
            انطلاقة خاطئة = -25 نقطة · الأسرع على الهدف = +90 نقطة
          </p>
        </div>

        <div className={`px-3.5 py-2.5 sm:px-4 sm:py-3 rounded-xl border-2 flex items-center gap-2 ${targetColorMeta.box}`}>
          <ShapeIcon shape={state.targetShape} className="w-5 h-5 sm:w-6 sm:h-6" />
          <span className="font-display font-bold text-xs sm:text-sm">الهدف الدقيق</span>
        </div>
      </div>

      {/* Radar Oscilloscope Monitor */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-8 flex flex-col items-center gap-4 sm:gap-6">
        <div
          className={`relative w-full max-w-[260px] h-36 sm:h-52 rounded-2xl border-2 flex flex-col items-center justify-center gap-2 sm:gap-3 overflow-hidden transition-all ${
            sig && sigColorMeta
              ? sigColorMeta.box
              : 'bg-slate-950 border-slate-800 text-slate-500'
          }`}
        >
          <div className="absolute inset-0 pointer-events-none opacity-20" aria-hidden="true">
            <div className="absolute left-1/2 top-0 bottom-0 w-px bg-current" />
            <div className="absolute top-1/2 left-0 right-0 h-px bg-current" />
            <div className="absolute inset-6 rounded-full border border-current" />
          </div>

          {sig && sigColorMeta ? (
            <div className="relative z-10 flex flex-col items-center gap-1.5 sm:gap-2">
              <ShapeIcon shape={sig.shape} className="w-12 h-12 sm:w-16 sm:h-16" />
              <span className="font-display font-bold text-base sm:text-lg">
                {sigColorMeta.name} · {SHAPE_LABELS[sig.shape]}
              </span>
            </div>
          ) : (
            <span className="relative z-10 text-sm font-medium">جارٍ معايرة الرادار…</span>
          )}
        </div>

        {alreadyHit ? (
          <div className="px-6 py-4 rounded-xl bg-emerald-500/15 border border-emerald-400/50 text-emerald-300 font-bold text-base">
            أصبت الهدف في المركز #{hitIndex + 1}
            {state.hitTimesMs[youId] ? ` · ${state.hitTimesMs[youId]} ms` : ''} !
          </div>
        ) : (
          <button
            type="button"
            onContextMenu={(e) => e.preventDefault()}
            onPointerDown={(e) => {
              e.preventDefault();
              handleTrigger();
            }}
            className="w-full max-w-sm py-5 rounded-2xl bg-amber-400 text-slate-950 font-display text-xl sm:text-2xl font-extrabold shadow-[0_6px_0_#92400e] hover:bg-amber-300 active:translate-y-1 active:shadow-none transition-all inline-flex items-center justify-center gap-2.5 cursor-pointer select-none touch-manipulation"
          >
            <Zap className="w-6 h-6 fill-current" />
            <span>إطلاق!</span>
          </button>
        )}
      </div>

      {/* Player Hits & Milliseconds */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 sm:gap-3">
        {players.map((p) => {
          const rank = state.hitsThisRound.indexOf(p.id);
          const pen = state.penaltiesThisRound[p.id] ?? 0;
          const ms = state.hitTimesMs[p.id];
          return (
            <div
              key={p.id}
              className={`p-3 rounded-xl border flex items-center gap-2.5 ${
                rank !== -1
                  ? 'bg-emerald-500/10 border-emerald-400/50'
                  : 'bg-slate-900 border-slate-800'
              }`}
            >
              <PlayerAvatar avatar={p.avatar} color={p.color} size="sm" isBot={p.isBot} />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-100 truncate">
                  {p.name}
                  {p.id === youId ? ' (أنت)' : ''}
                </p>
                <p className="text-[11px] font-mono-tabular text-slate-400">
                  {rank !== -1
                    ? `#${rank + 1}${ms ? ` · ${ms} ms` : ''}`
                    : pen > 0
                    ? `${pen} خطأ`
                    : 'بانتظار الإشارة'}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
