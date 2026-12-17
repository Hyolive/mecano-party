import { useEffect, useRef, useState } from 'react';
import { Eye, Keyboard, ShieldAlert } from 'lucide-react';
import type { ClientMessage, MemoryState, Player } from '../../shared/types';
import { PlayerAvatar } from '../PlayerAvatar';
import { soundFX } from '../../utils/sound';

interface MemoryGameProps {
  state: MemoryState;
  players: Player[];
  youId: string;
  send: (msg: ClientMessage) => void;
}

const PADS = [
  {
    index: 0,
    label: 'زمردي',
    symbol: '▲',
    idle: 'bg-emerald-950/70 border-emerald-500/40 text-emerald-300 shadow-[0_6px_0_#022c22]',
    lit: 'bg-emerald-400 border-emerald-200 text-slate-950 translate-y-1 shadow-none',
  },
  {
    index: 1,
    label: 'كهرماني',
    symbol: '★',
    idle: 'bg-amber-950/60 border-amber-500/40 text-amber-300 shadow-[0_6px_0_#451a03]',
    lit: 'bg-amber-400 border-amber-200 text-slate-950 translate-y-1 shadow-none',
  },
  {
    index: 2,
    label: 'سماوي',
    symbol: '■',
    idle: 'bg-sky-950/70 border-sky-500/40 text-sky-300 shadow-[0_6px_0_#082f49]',
    lit: 'bg-sky-400 border-sky-200 text-slate-950 translate-y-1 shadow-none',
  },
  {
    index: 3,
    label: 'مرجاني',
    symbol: '◆',
    idle: 'bg-rose-950/70 border-rose-500/40 text-rose-300 shadow-[0_6px_0_#4c0519]',
    lit: 'bg-rose-400 border-rose-200 text-slate-950 translate-y-1 shadow-none',
  },
];

export function MemoryGame({ state, players, youId, send }: MemoryGameProps) {
  const [pressedPad, setPressedPad] = useState<number | null>(null);
  const isEliminated = Boolean(state.eliminated[youId]);
  const myProgress = state.playerProgress[youId] ?? 0;
  const completed = Boolean(state.completedWave[youId]);
  const prevPadRef = useRef<number | null>(null);

  useEffect(() => {
    if (state.phase === 'WATCH' && state.activePadIndex !== null && state.activePadIndex !== prevPadRef.current) {
      soundFX.playPad(state.activePadIndex);
    }
    prevPadRef.current = state.activePadIndex;
  }, [state.activePadIndex, state.phase]);

  const handlePress = (padIdx: number) => {
    if (state.phase !== 'INPUT' || isEliminated || completed) return;
    setPressedPad(padIdx);
    setTimeout(() => setPressedPad(null), 180);

    if (padIdx === state.sequence[myProgress]) {
      soundFX.playPad(padIdx);
    } else {
      soundFX.playError();
    }
    send({ type: 'game:memoryPress', padIndex: padIdx });
  };

  return (
    <div className={`max-w-4xl mx-auto px-3 sm:px-6 py-3 sm:py-6 space-y-3 sm:space-y-6 pb-20 sm:pb-24 ${isEliminated ? 'animate-arcade-shake' : ''}`}>
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-6 flex flex-wrap items-center justify-between gap-3 sm:gap-4">
        <div className="flex items-center gap-3">
          {isEliminated ? (
            <ShieldAlert className="w-6 h-6 sm:w-7 sm:h-7 text-rose-400 shrink-0" />
          ) : state.phase === 'WATCH' ? (
            <Eye className="w-6 h-6 sm:w-7 sm:h-7 text-amber-400 shrink-0" />
          ) : (
            <Keyboard className="w-6 h-6 sm:w-7 sm:h-7 text-emerald-400 shrink-0" />
          )}
          <div>
            <p className="text-xs font-semibold text-amber-400">
              الموجة {state.wave} · تسلسل من {state.sequence.length} خطوات
            </p>
            <h2 className="font-display text-lg sm:text-2xl font-bold text-slate-50">
              {isEliminated
                ? 'خطأ! تم إقصاؤك من هذه الجولة'
                : state.phase === 'WATCH'
                ? 'راقب التسلسل المضيء جيداً…'
                : completed
                ? 'أحسنت! تجاوزت هذه الموجة'
                : `دورك الآن! (${myProgress} / ${state.sequence.length})`}
            </h2>
          </div>
        </div>

        {/* Step Progress LEDs */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5">
            {state.sequence.map((_, idx) => (
              <span
                key={idx}
                className={`w-3 h-3 rounded-full border ${
                  idx < myProgress
                    ? 'bg-emerald-400 border-emerald-300'
                    : 'bg-slate-950 border-slate-700'
                }`}
              />
            ))}
          </div>
          {state.phase === 'INPUT' && (
            <span className="font-mono-tabular text-xl font-bold text-slate-100 pr-2 border-r border-slate-800">
              {Math.ceil(state.timeLeftMs / 1000)} ث
            </span>
          )}
        </div>
      </div>

      {/* Tactile Arcade Synthesizer Console */}
      <div className="bg-slate-900 border-2 border-slate-800 rounded-3xl p-3.5 sm:p-6 max-w-xl mx-auto">
        <div dir="ltr" className="grid grid-cols-2 gap-3 sm:gap-4">
          {PADS.map((pad) => {
            const isLit =
              (state.phase === 'WATCH' && state.activePadIndex === pad.index) ||
              pressedPad === pad.index;
            const clickable = state.phase === 'INPUT' && !isEliminated && !completed;
            return (
              <button
                key={pad.index}
                type="button"
                disabled={!clickable}
                onContextMenu={(e) => e.preventDefault()}
                onPointerDown={(e) => {
                  e.preventDefault();
                  handlePress(pad.index);
                }}
                className={`h-28 sm:h-40 rounded-2xl border-2 transition-all flex flex-col items-center justify-center gap-1.5 sm:gap-2 select-none touch-manipulation ${
                  isLit ? pad.lit : pad.idle
                } ${
                  clickable
                    ? 'cursor-pointer hover:brightness-110'
                    : 'cursor-default'
                }`}
              >
                <span className="text-4xl font-bold">{pad.symbol}</span>
                <span className="text-sm font-display font-bold">{pad.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Survivors Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {players.map((p) => {
          const elim = state.eliminated[p.id];
          const done = state.completedWave[p.id];
          const prog = state.playerProgress[p.id] ?? 0;
          return (
            <div
              key={p.id}
              className={`p-3 rounded-xl border flex items-center gap-2.5 ${
                elim
                  ? 'bg-slate-950/60 border-slate-800 opacity-50'
                  : done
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
                <p
                  className={`text-[11px] font-medium ${
                    elim ? 'text-rose-400' : done ? 'text-emerald-400' : 'text-slate-400'
                  }`}
                >
                  {elim ? 'مُقصى' : done ? 'ناجح' : `${prog}/${state.sequence.length}`}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
