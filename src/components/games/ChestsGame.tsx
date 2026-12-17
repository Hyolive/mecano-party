import { useEffect, useRef } from 'react';
import type { ChestsState, ClientMessage, Player } from '../../shared/types';
import { PlayerAvatar } from '../PlayerAvatar';
import { soundFX } from '../../utils/sound';

interface ChestsGameProps {
  state: ChestsState;
  players: Player[];
  youId: string;
  send: (msg: ClientMessage) => void;
}

function VaultSafeSvg({
  isTrap,
  revealed,
  selected,
}: {
  isTrap: boolean;
  revealed: boolean;
  selected: boolean;
}) {
  return (
    <svg viewBox="0 0 120 100" className="w-16 h-14 sm:w-24 sm:h-20 mx-auto" aria-hidden="true">
      <rect
        x="14"
        y="10"
        width="92"
        height="80"
        rx="10"
        fill="#0f172a"
        stroke={selected ? '#fbbf24' : isTrap ? '#f43f5e' : '#475569'}
        strokeWidth="3"
      />
      <circle cx="23" cy="19" r="2.2" fill="#64748b" />
      <circle cx="97" cy="19" r="2.2" fill="#64748b" />
      <circle cx="23" cy="81" r="2.2" fill="#64748b" />
      <circle cx="97" cy="81" r="2.2" fill="#64748b" />

      {revealed ? (
        isTrap ? (
          <g>
            <rect x="26" y="20" width="68" height="60" rx="6" fill="#4c0519" />
            <polygon
              points="60,24 68,42 88,38 74,54 88,70 68,66 60,82 52,66 32,70 46,54 32,38 52,42"
              fill="#f43f5e"
            />
            <circle cx="60" cy="52" r="9" fill="#fde047" />
          </g>
        ) : (
          <g>
            <rect x="26" y="20" width="68" height="60" rx="6" fill="#064e3b" />
            <polygon points="36,68 44,54 62,54 54,68" fill="#fbbf24" stroke="#fef08a" strokeWidth="1.5" />
            <polygon points="56,68 64,54 82,54 74,68" fill="#f59e0b" stroke="#fef08a" strokeWidth="1.5" />
            <polygon points="46,54 54,40 72,40 64,54" fill="#fde047" stroke="#ffffff" strokeWidth="1.5" />
          </g>
        )
      ) : (
        <g>
          <rect x="24" y="18" width="72" height="64" rx="6" fill="#1e293b" stroke="#334155" strokeWidth="2" />
          <circle cx="60" cy="50" r="19" fill="#0f172a" stroke={isTrap ? '#fb7185' : '#94a3b8'} strokeWidth="2.5" />
          <line x1="60" y1="31" x2="60" y2="69" stroke="#64748b" strokeWidth="2" />
          <line x1="41" y1="50" x2="79" y2="50" stroke="#64748b" strokeWidth="2" />
          <circle cx="60" cy="50" r="6" fill={selected ? '#fbbf24' : '#cbd5e1'} />
        </g>
      )}
    </svg>
  );
}

export function ChestsGame({ state, players, youId, send }: ChestsGameProps) {
  const myPick = state.picks[youId];
  const prevRevealedRef = useRef(state.revealed);

  useEffect(() => {
    if (state.revealed && !prevRevealedRef.current) {
      soundFX.playSuccess();
    }
    prevRevealedRef.current = state.revealed;
  }, [state.revealed, state.subRound]);

  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-6 py-3 sm:py-6 space-y-3 sm:space-y-6 pb-20 sm:pb-24">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-6 flex flex-wrap items-center justify-between gap-3 sm:gap-4">
        <div>
          <p className="text-xs font-semibold text-amber-400">
            الفتح {state.subRound} من {state.totalSubRounds}
          </p>
          <h2 className="font-display text-lg sm:text-2xl font-bold text-slate-50">
            {state.revealed ? 'فتح الخزائن الآن!' : 'اختر خزنتك سراً'}
          </h2>
          <p className="text-[11px] sm:text-xs text-slate-400 mt-1">
            وحدك في الخزنة = 100% من النقاط · مع آخرين = تقاسم النقاط بالتساوي
          </p>
        </div>
        <div className="text-center">
          <p className="text-[11px] sm:text-xs text-slate-400">إغلاق الاختيارات</p>
          <p className="font-mono-tabular text-xl sm:text-2xl font-bold text-slate-100">
            {state.revealed ? 'مفتوحة' : `${Math.ceil(state.timeLeftMs / 1000)} ث`}
          </p>
        </div>
      </div>

      {/* 4 Vault Safes */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        {state.chests.map((chest) => {
          const isSelectedByMe = myPick === chest.id;
          const claimers = state.revealed
            ? players.filter((p) => state.picks[p.id] === chest.id)
            : [];
          const splitPoints =
            claimers.length > 0 && !chest.isTrap
              ? Math.round(chest.points / claimers.length)
              : chest.points;

          return (
            <button
              key={chest.id}
              type="button"
              disabled={state.revealed}
              onContextMenu={(e) => e.preventDefault()}
              onPointerDown={(e) => {
                e.preventDefault();
                if (state.revealed) return;
                soundFX.playClick();
                send({ type: 'game:chestPick', chestId: chest.id });
              }}
              className={`text-center p-3 sm:p-5 rounded-2xl border-2 transition-all flex flex-col justify-between gap-2.5 sm:gap-4 min-h-[168px] sm:min-h-[250px] select-none touch-manipulation ${
                isSelectedByMe
                  ? 'bg-amber-400/10 border-amber-400 shadow-[0_0_0_1px_rgba(251,191,36,0.3)]'
                  : 'bg-slate-900 border-slate-800 hover:border-slate-600'
              } ${
                state.revealed
                  ? 'cursor-default'
                  : 'cursor-pointer shadow-[0_5px_0_#020617] active:translate-y-1 active:shadow-none'
              }`}
            >
              <div className="flex items-center justify-between gap-2 w-full">
                <span className="font-display text-sm font-bold text-slate-200">{chest.label}</span>
                <span
                  dir="ltr"
                  className={`font-mono-tabular text-lg font-extrabold ${
                    chest.isTrap ? 'text-rose-400' : 'text-emerald-400'
                  }`}
                >
                  {chest.points > 0 ? `+${chest.points}` : chest.points}
                </span>
              </div>

              <VaultSafeSvg
                isTrap={chest.isTrap}
                revealed={state.revealed}
                selected={isSelectedByMe}
              />

              {state.revealed ? (
                <div className="pt-3 border-t border-slate-800 space-y-2.5 w-full">
                  {claimers.length === 0 ? (
                    <p className="text-xs text-slate-500">لم يخترها أحد</p>
                  ) : (
                    <>
                      <p className="text-xs font-bold text-slate-200">
                        {chest.isTrap
                          ? `فخ! ${chest.points} نقطة لكل من دخل`
                          : claimers.length === 1
                          ? `غنيمة فردية: +${splitPoints} نقطة!`
                          : `تقاسم بين ${claimers.length}: +${splitPoints} لكل لاعب`}
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        {claimers.map((c) => (
                          <div key={c.id} className="flex flex-col items-center gap-1">
                            <PlayerAvatar avatar={c.avatar} color={c.color} size="sm" isBot={c.isBot} />
                            <span className="text-[11px] font-semibold text-slate-200">{c.name}</span>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <p className={`text-xs font-semibold ${isSelectedByMe ? 'text-amber-300' : 'text-slate-500'}`}>
                  {isSelectedByMe ? 'هذا اختيارك الحالي' : 'اضغط للاختيار'}
                </p>
              )}
            </button>
          );
        })}
      </div>

      {/* Player Ready Strip */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <span className="text-xs font-semibold text-slate-400">حالة الاختيار السري:</span>
        <div className="flex flex-wrap items-center gap-4">
          {players.map((p) => {
            const ready = state.hasPicked[p.id];
            return (
              <div key={p.id} className="flex items-center gap-2">
                <PlayerAvatar avatar={p.avatar} color={p.color} size="sm" isBot={p.isBot} />
                <div>
                  <p className="text-xs font-semibold text-slate-200">{p.name}</p>
                  <p className={`text-[11px] font-semibold ${ready ? 'text-emerald-400' : 'text-slate-500'}`}>
                    {ready ? 'تم التثبيت' : 'يفكر…'}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
