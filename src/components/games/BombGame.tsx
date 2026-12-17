import { useEffect, useRef, useState } from 'react';
import { Flame, Send, ShieldCheck, Timer } from 'lucide-react';
import type { BombState, BombSymbol, ClientMessage, Player } from '../../shared/types';
import { PLAYER_COLOR_MAP } from '../../utils/playerTheme';
import { PlayerAvatar } from '../PlayerAvatar';
import { soundFX } from '../../utils/sound';

interface BombGameProps {
  state: BombState;
  players: Player[];
  youId: string;
  send: (msg: ClientMessage) => void;
}

const SYMBOLS: BombSymbol[] = ['▲', '●', '■', '★'];

function MechanicalBombSvg({ heat, exploded }: { heat: number; exploded: boolean }) {
  const fuseLen = Math.max(8, 54 - (heat / 100) * 44);
  return (
    <svg viewBox="0 0 120 120" className="w-16 h-16 sm:w-28 sm:h-28 shrink-0" aria-hidden="true">
      {exploded ? (
        <g>
          <polygon
            points="60,8 73,38 106,28 86,56 114,76 80,82 88,112 60,92 32,112 40,82 6,76 34,56 14,28 47,38"
            fill="#f43f5e"
            stroke="#fbbf24"
            strokeWidth="3"
          />
          <circle cx="60" cy="62" r="22" fill="#fde047" />
        </g>
      ) : (
        <g>
          <path
            d={`M 68 30 Q 82 ${30 - fuseLen * 0.4} ${68 + fuseLen * 0.55} ${26 - fuseLen * 0.5}`}
            fill="none"
            stroke="#94a3b8"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <g
            transform={`translate(${68 + fuseLen * 0.55}, ${26 - fuseLen * 0.5})`}
            className="animate-fuse-spark"
          >
            <circle cx="0" cy="0" r="7" fill="#f59e0b" opacity="0.45" />
            <polygon points="0,-8 2,-2 8,0 2,2 0,8 -2,2 -8,0 -2,-2" fill="#fde047" />
          </g>
          <rect x="48" y="26" width="24" height="12" rx="3" fill="#475569" stroke="#cbd5e1" strokeWidth="1.5" />
          <circle cx="60" cy="70" r="36" fill="#0f172a" stroke="#64748b" strokeWidth="3" />
          <circle
            cx="60"
            cy="70"
            r="28"
            fill="none"
            stroke={heat > 70 ? '#f43f5e' : heat > 40 ? '#f59e0b' : '#334155'}
            strokeWidth="2.5"
            strokeDasharray="6 4"
          />
          <path d="M 38 52 A 22 22 0 0 1 54 42" fill="none" stroke="#94a3b8" strokeWidth="3" strokeLinecap="round" opacity="0.5" />
          <circle cx="60" cy="70" r="13" fill={heat > 65 ? '#e11d48' : '#d97706'} />
          <text
            x="60"
            y="74"
            textAnchor="middle"
            fill="#ffffff"
            fontSize="11"
            fontWeight="bold"
            fontFamily="JetBrains Mono, monospace"
          >
            {heat}%
          </text>
        </g>
      )}
    </svg>
  );
}

export function BombGame({ state, players, youId, send }: BombGameProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const isHolder = state.holderId === youId;
  const holder = players.find((p) => p.id === state.holderId);
  const myProgress = state.progressByPlayer[youId] ?? 0;
  const isJammed = nowMs < (state.jammedUntilByPlayer[youId] ?? 0);
  const prevPassCountRef = useRef(state.passCount);
  const prevExplodedRef = useRef(state.explodedPlayerId);

  useEffect(() => {
    const iv = setInterval(() => setNowMs(Date.now()), 60);
    return () => clearInterval(iv);
  }, []);

  useEffect(() => {
    if (state.passCount > prevPassCountRef.current) {
      soundFX.playSuccess();
      prevPassCountRef.current = state.passCount;
    }
  }, [state.passCount]);

  useEffect(() => {
    if (state.explodedPlayerId && !prevExplodedRef.current) {
      soundFX.playBoom();
      prevExplodedRef.current = state.explodedPlayerId;
    }
  }, [state.explodedPlayerId]);

  useEffect(() => {
    if (state.explodedPlayerId) return;
    const intervalMs = Math.max(240, 740 - state.heat * 5);
    const iv = setInterval(() => {
      soundFX.playTick();
    }, intervalMs);
    return () => clearInterval(iv);
  }, [state.heat, state.explodedPlayerId]);

  const explodedPlayer = state.explodedPlayerId
    ? players.find((p) => p.id === state.explodedPlayerId)
    : null;
  const fromPlayer = state.lastPassFrom ? players.find((p) => p.id === state.lastPassFrom) : null;
  const toPlayer = state.lastPassTo ? players.find((p) => p.id === state.lastPassTo) : null;

  return (
    <div
      className={`max-w-4xl mx-auto px-3 sm:px-6 py-3 sm:py-6 space-y-3 sm:space-y-6 pb-20 sm:pb-24 ${
        state.explodedPlayerId ? 'animate-arcade-shake' : ''
      }`}
    >
      {/* Physical Bomb Console */}
      <div
        className={`rounded-2xl border-2 p-3.5 sm:p-6 transition-colors ${
          state.explodedPlayerId
            ? 'bg-rose-950/50 border-rose-500'
            : isHolder
            ? 'bg-rose-950/30 border-rose-400/80'
            : 'bg-slate-900 border-slate-800'
        }`}
      >
        <div className="flex flex-col sm:flex-row items-center gap-3 sm:gap-6">
          <MechanicalBombSvg heat={state.heat} exploded={Boolean(state.explodedPlayerId)} />

          <div className="flex-1 w-full space-y-2 sm:space-y-3 text-center sm:text-right">
            <div className="flex flex-wrap items-center justify-center sm:justify-between gap-1.5 sm:gap-2">
              <span className="text-[11px] sm:text-xs font-semibold text-amber-400">
                التمريرات: <span className="font-mono-tabular">{state.passCount}</span>
                {fromPlayer && toPlayer && !state.explodedPlayerId && (
                  <span className="text-slate-300"> · آخر تمريرة: {fromPlayer.name} ← {toPlayer.name}</span>
                )}
              </span>
              <span className="text-[11px] sm:text-xs text-slate-400">
                +15 للتمرير · +100 للنجاة · <strong className="text-rose-400">-8 / ث احتفاظ</strong>
              </span>
            </div>

            <h2 className="font-display text-lg sm:text-3xl font-extrabold text-slate-50">
              {state.explodedPlayerId
                ? `انفجار! ${explodedPlayer?.name ?? 'أحد اللاعبين'} خسر الجولة!`
                : isHolder
                ? 'تحذير: أنت تحمل القنبلة الآن!'
                : `${holder?.name ?? '…'} يحاول تفكيك القنبلة`}
            </h2>

            {/* Pressure bar */}
            <div className="h-3 sm:h-3.5 w-full rounded-full bg-slate-950 border border-slate-800 overflow-hidden p-0.5">
              <div
                className="h-full rounded-full transition-all duration-200 bg-gradient-to-r from-emerald-400 via-amber-400 to-rose-500"
                style={{ width: `${Math.min(100, state.heat)}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Players Seats */}
      <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 sm:gap-3">
        {players.map((p) => {
          const holds = p.id === state.holderId;
          const exploded = p.id === state.explodedPlayerId;
          const drain = state.drainByPlayer?.[p.id] ?? 0;
          const theme = PLAYER_COLOR_MAP[p.color];
          return (
            <div
              key={p.id}
              className={`p-2 sm:p-3.5 rounded-xl border-2 flex flex-col items-center text-center gap-1 sm:gap-2 transition-transform ${
                exploded
                  ? 'bg-rose-500/20 border-rose-500 animate-arcade-shake'
                  : holds
                  ? 'bg-rose-500/10 border-rose-400 scale-[1.03]'
                  : 'bg-slate-900 border-slate-800'
              }`}
            >
              <PlayerAvatar avatar={p.avatar} color={p.color} size="sm" isBot={p.isBot} />
              <div className="min-w-0 w-full">
                <p className="text-sm font-semibold text-slate-100 truncate">
                  {p.name}
                  {p.id === youId ? ' (أنت)' : ''}
                </p>
                <p className={`text-xs font-bold flex items-center justify-center gap-1 ${holds ? 'text-rose-300' : theme.text}`}>
                  {exploded ? (
                    <>
                      <Flame className="w-3.5 h-3.5" />
                      <span>انفجر</span>
                    </>
                  ) : holds ? (
                    <span>يحمل القنبلة</span>
                  ) : (
                    <>
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>في أمان</span>
                    </>
                  )}
                </p>
                {drain > 0 && (
                  <p className="font-mono-tabular text-[11px] font-bold text-rose-400 mt-0.5">
                    -{drain} احتفاظ
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Holder Control Panel */}
      {!state.explodedPlayerId && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-6">
          {isHolder ? (
            myProgress < 3 ? (
              <div className="space-y-3 sm:space-y-5 text-center">
                <p className={`text-xs sm:text-sm font-bold ${isJammed ? 'text-rose-400' : 'text-slate-200'}`}>
                  {isJammed
                    ? 'خطأ في الرمز — اللوحة معطلة 0.75 ث!'
                    : 'أدخل الرموز الثلاثة بالترتيب (من اليسار لليمين) لفك القفل:'}
                </p>

                {/* Target sequence display */}
                <div dir="ltr" className="flex items-center justify-center gap-2.5 sm:gap-3">
                  {state.targetCode.map((sym, idx) => {
                    const done = idx < myProgress;
                    const current = idx === myProgress;
                    return (
                      <div
                        key={idx}
                        className={`w-13 h-13 sm:w-16 sm:h-16 rounded-xl border-2 flex items-center justify-center text-xl sm:text-2xl font-bold transition-all ${
                          done
                            ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300 scale-95'
                            : current
                            ? 'bg-amber-400/15 border-amber-400 text-amber-300'
                            : 'bg-slate-950 border-slate-800 text-slate-500'
                        }`}
                      >
                        {sym}
                      </div>
                    );
                  })}
                </div>

                {/* Tactile 3D Keypad */}
                <div dir="ltr" className="grid grid-cols-4 gap-2.5 sm:gap-3 max-w-md mx-auto pt-1 sm:pt-2">
                  {SYMBOLS.map((sym) => (
                    <button
                      key={sym}
                      type="button"
                      disabled={isJammed}
                      onContextMenu={(e) => e.preventDefault()}
                      onPointerDown={(e) => {
                        e.preventDefault();
                        if (isJammed) return;
                        const expected = state.targetCode[myProgress];
                        if (sym === expected) soundFX.playClick();
                        else soundFX.playError();
                        send({ type: 'game:bombSymbol', symbol: sym });
                      }}
                      className="h-16 sm:h-16 rounded-xl bg-slate-800 border border-slate-600 hover:border-amber-400 text-2xl font-bold text-slate-50 shadow-[0_5px_0_#0f172a] active:translate-y-1 active:shadow-none transition-all disabled:opacity-40 cursor-pointer select-none touch-manipulation"
                    >
                      {sym}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-4 text-center">
                <div className="flex flex-col items-center gap-2">
                  <p className="text-base font-bold text-emerald-300">
                    تم فك القفل! اختر خصمك قبل انتهاء المهلة:
                  </p>
                  {state.codeExpiresAt && (
                    <div className="w-full max-w-sm space-y-1">
                      <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-amber-300">
                        <Timer className="w-3.5 h-3.5" />
                        <span className="font-mono-tabular">
                          {Math.max(0, (state.codeExpiresAt - nowMs) / 1000).toFixed(1)} ث
                        </span>
                      </div>
                      <div dir="ltr" className="h-2 w-full rounded-full bg-slate-950 border border-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-amber-400 transition-all duration-75"
                          style={{
                            width: `${Math.min(100, Math.max(0, ((state.codeExpiresAt - nowMs) / 2500) * 100))}%`,
                          }}
                        />
                      </div>
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
                  {players
                    .filter((p) => p.id !== youId)
                    .map((target) => (
                      <button
                        key={target.id}
                        type="button"
                        onContextMenu={(e) => e.preventDefault()}
                        onPointerDown={(e) => {
                          e.preventDefault();
                          soundFX.playSuccess();
                          send({ type: 'game:bombPass', targetPlayerId: target.id });
                        }}
                        className="inline-flex items-center justify-center gap-2 min-h-[48px] px-4 sm:px-5 py-3 rounded-xl bg-amber-400 text-slate-950 font-bold text-sm shadow-[0_4px_0_#92400e] hover:bg-amber-300 active:translate-y-0.5 active:shadow-none transition-all cursor-pointer select-none touch-manipulation"
                      >
                        <Send className="w-4 h-4" />
                        <span>إرسال إلى {target.name}</span>
                      </button>
                    ))}
                </div>
              </div>
            )
          ) : (
            <div className="text-center py-4 space-y-2">
              <p className="text-base font-semibold text-slate-200">
                كن مستعداً: {holder?.name ?? 'حامل القنبلة'} أدخل {state.progressByPlayer[state.holderId] ?? 0} / 3 رموز.
              </p>
              <div className="flex items-center justify-center gap-2">
                {[0, 1, 2].map((i) => (
                  <span
                    key={i}
                    className={`w-3 h-3 rounded-full border ${
                      i < (state.progressByPlayer[state.holderId] ?? 0)
                        ? 'bg-rose-400 border-rose-300'
                        : 'bg-slate-950 border-slate-700'
                    }`}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
