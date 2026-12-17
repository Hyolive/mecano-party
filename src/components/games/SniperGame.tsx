import React, { useEffect, useRef, useState } from 'react';
import { Crosshair, Eye, Shield, Skull } from 'lucide-react';
import type { ClientMessage, Player, SniperState } from '../../shared/types';
import { PLAYER_COLOR_MAP } from '../../utils/playerTheme';
import { PlayerAvatar } from '../PlayerAvatar';
import { soundFX } from '../../utils/sound';
import { OnScreenControls } from '../OnScreenControls';

interface SniperGameProps {
  state: SniperState;
  players: Player[];
  youId: string;
  send: (msg: ClientMessage) => void;
}

const WORLD_W = 800;
const WORLD_H = 480;

const COVERS = [
  { x: 180, y: 185 },
  { x: 400, y: 185 },
  { x: 620, y: 185 },
  { x: 180, y: 365 },
  { x: 400, y: 365 },
  { x: 620, y: 365 },
];

const HEX_BY_COLOR: Record<Player['color'], string> = {
  amber: '#f59e0b',
  emerald: '#10b981',
  sky: '#38bdf8',
  rose: '#f43f5e',
  violet: '#a78bfa',
};

interface ShotEffect {
  x: number;
  y: number;
  age: number;
  hit: boolean;
}

export function SniperGame({ state, players, youId, send }: SniperGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  const playersRef = useRef(players);
  playersRef.current = players;

  const youIdRef = useRef(youId);
  youIdRef.current = youId;

  const isShooter = state.shooterId === youId;
  const isShooterRef = useRef(isShooter);
  isShooterRef.current = isShooter;

  const sendRef = useRef(send);
  sendRef.current = send;

  const peekLiftRef = useRef<Map<string, number>>(new Map());
  const smoothAimRef = useRef({ x: 400, y: 250 });
  const shotEffectsRef = useRef<ShotEffect[]>([]);
  const lastShotIdRef = useRef(0);
  const lastAimSentAtRef = useRef(0);
  const [holdingPeek, setHoldingPeek] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const iv = setInterval(() => setNowMs(Date.now()), 60);
    return () => clearInterval(iv);
  }, []);

  useEffect(() => {
    peekLiftRef.current.clear();
    shotEffectsRef.current = [];
    setHoldingPeek(false);
  }, [state.turnIndex]);

  useEffect(() => {
    if (!state.lastShot || state.lastShot.shotId === lastShotIdRef.current) return;
    lastShotIdRef.current = state.lastShot.shotId;
    shotEffectsRef.current.push({
      x: state.lastShot.x,
      y: state.lastShot.y,
      age: 0,
      hit: Boolean(state.lastShot.hitName),
    });
    soundFX.playShot();
    if (state.lastShot.hitName) {
      setTimeout(() => soundFX.playSuccess(), 80);
    }
  }, [state.lastShot]);

  // Keyboard hold Space to Peek + 1..6 keys to switch cover
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isShooterRef.current) return;
      if (e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat) {
          setHoldingPeek(true);
          sendRef.current({ type: 'game:sniperPeek', peeking: true });
        }
      }
      if (e.key >= '1' && e.key <= '6') {
        setHoldingPeek(false);
        sendRef.current({ type: 'game:sniperMoveCover', coverIndex: Number(e.key) - 1 });
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (isShooterRef.current) return;
      if (e.code === 'Space') {
        e.preventDefault();
        setHoldingPeek(false);
        sendRef.current({ type: 'game:sniperPeek', peeking: false });
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;

    const draw = () => {
      const nowEpoch = Date.now();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== WORLD_W * dpr || canvas.height !== WORLD_H * dpr) {
        canvas.width = WORLD_W * dpr;
        canvas.height = WORLD_H * dpr;
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      const st = stateRef.current;

      // 1. Tactical Brick Bunker Wall backdrop
      const bgGrad = ctx.createLinearGradient(0, 0, 0, WORLD_H);
      bgGrad.addColorStop(0, '#0f172a');
      bgGrad.addColorStop(1, '#020617');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, WORLD_W, WORLD_H);

      // Horizontal structural beams
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(0, 218, WORLD_W, 18);
      ctx.fillRect(0, 398, WORLD_W, 20);

      // 2. Render 6 Cover Windows + Peekers
      COVERS.forEach((cov, idx) => {
        const peeker = st.peekers.find((pk) => pk.coverIndex === idx);
        const pl = peeker ? playersRef.current.find((p) => p.id === peeker.playerId) : null;
        const hex = pl ? HEX_BY_COLOR[pl.color] : '#94a3b8';

        // Window opening behind cover
        ctx.fillStyle = '#020617';
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(cov.x - 46, cov.y - 72, 92, 84, 8);
        ctx.fill();
        ctx.stroke();

        // Peeker head popping up smoothly!
        if (peeker && pl) {
          const moving = nowEpoch < peeker.movingUntil;
          const targetLift = peeker.eliminated ? 0 : peeker.peeking && !moving ? 1 : 0;
          const curLift = peekLiftRef.current.get(peeker.playerId) ?? 0;
          const nextLift = curLift + (targetLift - curLift) * 0.35;
          peekLiftRef.current.set(peeker.playerId, nextLift);

          if (!peeker.eliminated && nextLift > 0.04) {
            const headY = cov.y - 8 - nextLift * 30;
            ctx.save();
            ctx.translate(cov.x, headY);

            // Neck/shoulders
            ctx.fillStyle = hex;
            ctx.beginPath();
            ctx.roundRect(-14, 4, 28, 22, 6);
            ctx.fill();

            // Head / Helmet
            ctx.beginPath();
            ctx.arc(0, -2, 16, 0, Math.PI * 2);
            ctx.fillStyle = hex;
            ctx.fill();
            ctx.lineWidth = 2.5;
            ctx.strokeStyle = '#f8fafc';
            ctx.stroke();

            // Goggles
            ctx.fillStyle = '#0f172a';
            ctx.fillRect(-10, -7, 20, 7);
            ctx.fillStyle = '#38bdf8';
            ctx.fillRect(-8, -5, 6, 3);
            ctx.fillRect(2, -5, 6, 3);

            // Live +pts badge when peeking
            if (peeker.peeking) {
              ctx.fillStyle = '#34d399';
              ctx.font = '700 12px JetBrains Mono, monospace';
              ctx.textAlign = 'center';
              ctx.fillText(`+${peeker.peekPoints}`, 0, -24);
            }
            ctx.restore();
          }
        }

        // Armored Steel Cover Barrier in front
        ctx.fillStyle = '#334155';
        ctx.strokeStyle =
          peeker?.playerId === youIdRef.current
            ? '#fbbf24'
            : peeker?.eliminated
            ? '#e11d48'
            : '#64748b';
        ctx.lineWidth = peeker?.playerId === youIdRef.current ? 3 : 2;
        ctx.beginPath();
        ctx.roundRect(cov.x - 52, cov.y - 14, 104, 48, 8);
        ctx.fill();
        ctx.stroke();

        // Cover number & occupant name
        ctx.fillStyle = '#cbd5e1';
        ctx.font = '700 12px Cairo, sans-serif';
        ctx.textAlign = 'center';
        const label = peeker && pl
          ? peeker.eliminated
            ? `${pl.name} ✕`
            : peeker.playerId === youIdRef.current
            ? `${pl.name} (أنت)`
            : pl.name
          : `مخبأ ${idx + 1}`;
        ctx.fillText(label, cov.x, cov.y + 15);
      });

      // 3. Muzzle impact bursts
      for (let i = shotEffectsRef.current.length - 1; i >= 0; i--) {
        const ef = shotEffectsRef.current[i];
        ef.age += 1;
        if (ef.age > 24) {
          shotEffectsRef.current.splice(i, 1);
          continue;
        }
        const prog = ef.age / 24;
        ctx.beginPath();
        ctx.arc(ef.x, ef.y, 6 + prog * 34, 0, Math.PI * 2);
        ctx.strokeStyle = ef.hit ? '#34d399' : '#fbbf24';
        ctx.globalAlpha = 1 - prog;
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // 4. Sniper Laser Scope Crosshair
      smoothAimRef.current.x += (st.aimX - smoothAimRef.current.x) * 0.45;
      smoothAimRef.current.y += (st.aimY - smoothAimRef.current.y) * 0.45;
      const ax = smoothAimRef.current.x;
      const ay = smoothAimRef.current.y;
      const reloadRemaining = Math.max(0, st.reloadUntil - nowEpoch);
      const reloadFrac = Math.min(1, reloadRemaining / 650);

      ctx.save();
      ctx.translate(ax, ay);
      ctx.strokeStyle = reloadRemaining > 0 ? '#f59e0b' : '#f43f5e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.stroke();

      if (reloadFrac > 0) {
        ctx.beginPath();
        ctx.arc(0, 0, 32, -Math.PI / 2, -Math.PI / 2 + (1 - reloadFrac) * Math.PI * 2);
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 3;
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.moveTo(-34, 0);
      ctx.lineTo(-10, 0);
      ctx.moveTo(10, 0);
      ctx.lineTo(34, 0);
      ctx.moveTo(0, -34);
      ctx.lineTo(0, -10);
      ctx.moveTo(0, 10);
      ctx.lineTo(0, 34);
      ctx.stroke();

      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.arc(0, 0, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.restore();
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const toWorld = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 400, y: 250 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.max(20, Math.min(WORLD_W - 20, ((clientX - rect.left) / rect.width) * WORLD_W)),
      y: Math.max(20, Math.min(WORLD_H - 20, ((clientY - rect.top) / rect.height) * WORLD_H)),
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isShooter) return;
    const now = performance.now();
    if (now - lastAimSentAtRef.current < 50) return;
    lastAimSentAtRef.current = now;
    const { x, y } = toWorld(e.clientX, e.clientY);
    send({ type: 'game:sniperAim', x, y });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isShooter || nowMs < state.reloadUntil) return;
    e.preventDefault();
    const { x, y } = toWorld(e.clientX, e.clientY);
    smoothAimRef.current = { x, y };
    send({ type: 'game:sniperAim', x, y });
    send({ type: 'game:sniperShoot', x, y });
  };

  const setPeekState = (val: boolean) => {
    setHoldingPeek(val);
    send({ type: 'game:sniperPeek', peeking: val });
  };

  const shooter = players.find((p) => p.id === state.shooterId);
  const myPeeker = state.peekers.find((pk) => pk.playerId === youId);
  const secondsLeft = Math.ceil(state.timeLeftMs / 1000);
  const reloadMs = Math.max(0, state.reloadUntil - nowMs);

  return (
    <div className="max-w-5xl mx-auto px-2.5 sm:px-6 py-2.5 sm:py-5 space-y-2.5 sm:space-y-4 pb-40 md:pb-24">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3 sm:p-5 flex flex-row items-center justify-between gap-3 sm:gap-4">
        <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
          {shooter && <PlayerAvatar avatar={shooter.avatar} color={shooter.color} size="sm" isBot={shooter.isBot} />}
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-semibold text-amber-400">
              الدور <span className="font-mono-tabular">{state.turnIndex + 1}</span> من{' '}
              <span className="font-mono-tabular">{state.totalTurns}</span> ·{' '}
              {isShooter
                ? 'أنت القناص!'
                : myPeeker?.eliminated
                ? 'أُصبت في هذا الدور!'
                : 'أخرج رأسك لربح +20 نقطة/ثانية!'}
            </p>
            <h2 className="font-display text-base sm:text-xl font-extrabold text-slate-50 truncate">
              {isShooter
                ? 'اضغط على أي رأس يظهر فوق المخبأ (+60 نقطة)!'
                : myPeeker?.eliminated
                ? 'أصابك القناص — سينتقل الدور قريباً…'
                : `${shooter?.name ?? 'القناص'} يصوّب نحو النوافذ — اخدعه بتوقيتك!`}
            </h2>
          </div>
        </div>

        <div className="text-center px-3 py-1.5 sm:px-4 sm:py-2 rounded-xl bg-slate-950 border border-slate-800 shrink-0">
          <p className="text-[10px] sm:text-[11px] text-slate-400">الوقت</p>
          <p className="font-mono-tabular text-lg sm:text-xl font-bold text-slate-100">{secondsLeft}s</p>
        </div>
      </div>

      <div className="relative rounded-2xl overflow-hidden border-2 border-slate-800 bg-slate-950">
        <canvas
          ref={canvasRef}
          onContextMenu={(e) => e.preventDefault()}
          onPointerMove={handlePointerMove}
          onPointerDown={handlePointerDown}
          className={`w-full aspect-[5/3] max-h-[48dvh] md:max-h-none block touch-none select-none ${isShooter ? 'cursor-crosshair' : 'cursor-default'}`}
        />

        {state.lastShot?.hitName && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl border bg-emerald-950/90 border-emerald-400 text-emerald-200 text-[11px] sm:text-sm font-bold pointer-events-none whitespace-nowrap">
            إصابة قاتلة! أصاب {state.lastShot.hitName} (+60 نقطة)
          </div>
        )}
      </div>

      <OnScreenControls>
        {!isShooter && !myPeeker?.eliminated ? (
          <div className="space-y-2">
            <button
              type="button"
              onContextMenu={(e) => e.preventDefault()}
              onPointerDown={(e) => {
                e.preventDefault();
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  // ignore
                }
                setPeekState(true);
              }}
              onPointerUp={() => setPeekState(false)}
              onPointerCancel={() => setPeekState(false)}
              onLostPointerCapture={() => {
                if (holdingPeek) setPeekState(false);
              }}
              className={`w-full py-4 rounded-xl font-display text-base font-extrabold flex items-center justify-center gap-2 select-none touch-none ${
                holdingPeek ? 'bg-emerald-400 text-slate-950' : 'bg-amber-400 text-slate-950'
              }`}
            >
              {holdingPeek ? <Eye className="w-5 h-5" /> : <Shield className="w-5 h-5" />}
              <span>{holdingPeek ? 'ظاهر الآن!' : 'اضغط مطولاً لإخراج الرأس'}</span>
            </button>
            <div dir="ltr" className="flex items-center justify-center gap-1.5">
              {COVERS.map((_, idx) => {
                const isMine = myPeeker?.coverIndex === idx;
                const occupied = state.peekers.some(
                  (pk) => pk.playerId !== youId && pk.coverIndex === idx
                );
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={isMine || occupied}
                    onContextMenu={(e) => e.preventDefault()}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      if (isMine || occupied) return;
                      soundFX.playClick();
                      send({ type: 'game:sniperMoveCover', coverIndex: idx });
                    }}
                    className={`w-11 h-11 rounded-xl font-mono-tabular text-sm font-bold border select-none touch-manipulation ${
                      isMine
                        ? 'bg-amber-400 text-slate-950 border-amber-300'
                        : occupied
                        ? 'bg-slate-950 text-slate-600 border-slate-800'
                        : 'bg-slate-800 text-slate-200 border-slate-700'
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
      </OnScreenControls>

      {/* Controls */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 sm:gap-4 items-center">
        <div className="hidden md:block md:col-span-6 bg-slate-900 border border-slate-800 rounded-2xl p-3 sm:p-4 space-y-3">
          {isShooter ? (
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-rose-500/15 border border-rose-400/40 flex items-center justify-center text-rose-300 shrink-0">
                  <Crosshair className="w-6 h-6" />
                </div>
                <div>
                  <p className="font-display font-bold text-sm text-slate-100">
                    {reloadMs > 0 ? 'جارٍ تلقيم البندقية…' : 'البندقية جاهزة للإطلاق!'}
                  </p>
                  <p className="text-xs text-slate-400">
                    اضغط فوراً فوق أي نافذة يظهر فيها رأس الخصم.
                  </p>
                </div>
              </div>
            </div>
          ) : myPeeker?.eliminated ? (
            <div className="flex items-center gap-3 py-2 text-rose-300">
              <Skull className="w-6 h-6 shrink-0" />
              <p className="text-sm font-bold">
                أصابك القناص! مجموع نقاطك من الظهور: {myPeeker.peekPoints} نقطة.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <button
                type="button"
                onContextMenu={(e) => e.preventDefault()}
                onPointerDown={(e) => {
                  e.preventDefault();
                  try {
                    e.currentTarget.setPointerCapture(e.pointerId);
                  } catch {
                    // ignore
                  }
                  setPeekState(true);
                }}
                onPointerUp={() => setPeekState(false)}
                onPointerCancel={() => setPeekState(false)}
                onLostPointerCapture={() => {
                  if (holdingPeek) setPeekState(false);
                }}
                className={`w-full py-4 sm:py-4 px-5 rounded-xl font-display text-base font-extrabold flex items-center justify-center gap-2.5 transition-all select-none touch-none cursor-pointer ${
                  holdingPeek
                    ? 'bg-emerald-400 text-slate-950 translate-y-0.5'
                    : 'bg-amber-400 text-slate-950 shadow-[0_5px_0_#92400e] hover:bg-amber-300'
                }`}
              >
                {holdingPeek ? <Eye className="w-5 h-5" /> : <Shield className="w-5 h-5" />}
                <span>
                  {holdingPeek
                    ? `أنت ظاهر الآن! (+${myPeeker?.peekPoints ?? 0} نقطة)`
                    : 'اضغط مطولاً لإخراج الرأس'}
                </span>
              </button>

              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-slate-400 shrink-0">المخبأ:</span>
                <div dir="ltr" className="flex items-center gap-1.5 flex-wrap justify-end">
                  {COVERS.map((_, idx) => {
                    const isMine = myPeeker?.coverIndex === idx;
                    const occupied = state.peekers.some(
                      (pk) => pk.playerId !== youId && pk.coverIndex === idx
                    );
                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={isMine || occupied}
                        onContextMenu={(e) => e.preventDefault()}
                        onPointerDown={(e) => {
                          e.preventDefault();
                          if (isMine || occupied) return;
                          soundFX.playClick();
                          send({ type: 'game:sniperMoveCover', coverIndex: idx });
                        }}
                        className={`w-11 h-11 rounded-xl font-mono-tabular text-sm font-bold border transition-colors select-none touch-manipulation ${
                          isMine
                            ? 'bg-amber-400 text-slate-950 border-amber-300'
                            : occupied
                            ? 'bg-slate-950 text-slate-600 border-slate-800 cursor-not-allowed'
                            : 'bg-slate-800 text-slate-200 border-slate-700 hover:border-amber-400 cursor-pointer'
                        }`}
                      >
                        {idx + 1}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="md:col-span-6 grid grid-cols-3 sm:grid-cols-5 gap-2 sm:gap-2.5">
          {players.map((p) => {
            const theme = PLAYER_COLOR_MAP[p.color];
            const pts = state.scoresThisGame[p.id] ?? 0;
            const pk = state.peekers.find((x) => x.playerId === p.id);
            const pIsShooter = p.id === state.shooterId;
            return (
              <div
                key={p.id}
                className={`p-3 rounded-xl border text-center space-y-1 ${
                  pIsShooter
                    ? 'bg-rose-500/10 border-rose-400/60'
                    : pk?.eliminated
                    ? 'bg-slate-950/60 border-slate-800 opacity-60'
                    : 'bg-slate-900 border-slate-800'
                }`}
              >
                <p className="text-xs font-semibold text-slate-200 truncate">{p.name}</p>
                <p className={`font-mono-tabular text-base font-extrabold ${theme.text}`}>
                  {pts >= 0 ? `+${pts}` : pts}
                </p>
                <p className="text-[11px] text-slate-400">
                  {pIsShooter ? 'القناص' : pk?.eliminated ? 'مُصاب' : pk?.peeking ? 'ظاهر!' : 'مختبئ'}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
