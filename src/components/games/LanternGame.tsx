import React, { useEffect, useRef, useState } from 'react';
import { Flashlight, ShieldAlert, Zap } from 'lucide-react';
import type { ClientMessage, LanternState, Player } from '../../shared/types';
import { PLAYER_COLOR_MAP } from '../../utils/playerTheme';
import { PlayerAvatar } from '../PlayerAvatar';
import { TouchJoystick } from '../TouchJoystick';
import { OnScreenControls } from '../OnScreenControls';
import { soundFX } from '../../utils/sound';

interface LanternGameProps {
  state: LanternState;
  players: Player[];
  youId: string;
  send: (msg: ClientMessage) => void;
}

const WORLD_W = 800;
const WORLD_H = 480;

const HEX_BY_COLOR: Record<Player['color'], string> = {
  amber: '#f59e0b',
  emerald: '#10b981',
  sky: '#38bdf8',
  rose: '#f43f5e',
  violet: '#a78bfa',
};

export function LanternGame({ state, players, youId, send }: LanternGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const darkCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  const playersRef = useRef(players);
  playersRef.current = players;

  const youIdRef = useRef(youId);
  youIdRef.current = youId;

  const isGuard = state.guardId === youId;
  const isGuardRef = useRef(isGuard);
  isGuardRef.current = isGuard;

  const sendRef = useRef(send);
  sendRef.current = send;

  const smoothGuardRef = useRef({ x: 400, y: 240, angle: 0 });
  const smoothRunnersRef = useRef<Map<string, { x: number; y: number }>>(new Map());
  const prevZapAtRef = useRef(0);
  const prevActivatedCountRef = useRef(0);
  const lastAimSentAtRef = useRef(0);

  const keysRef = useRef<Set<string>>(new Set());
  const joyRef = useRef({ dx: 0, dy: 0 });
  const lastInputSentRef = useRef({ dx: 0, dy: 0 });
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const iv = setInterval(() => setNowMs(Date.now()), 80);
    return () => clearInterval(iv);
  }, []);

  useEffect(() => {
    smoothRunnersRef.current.clear();
    prevActivatedCountRef.current = 0;
  }, [state.turnIndex]);

  useEffect(() => {
    if (state.lastZapAt > prevZapAtRef.current) {
      prevZapAtRef.current = state.lastZapAt;
      soundFX.playZap();
    }
    const actCount = state.generators.filter((g) => g.activated).length;
    if (actCount > prevActivatedCountRef.current) {
      prevActivatedCountRef.current = actCount;
      soundFX.playSuccess();
    }
  }, [state.lastZapAt, state.generators]);

  useEffect(() => {
    const computeAndSend = () => {
      const keys = keysRef.current;
      let dx = joyRef.current.dx;
      let dy = joyRef.current.dy;
      if (keys.has('ArrowLeft') || keys.has('KeyA')) dx -= 1;
      if (keys.has('ArrowRight') || keys.has('KeyD')) dx += 1;
      if (keys.has('ArrowUp') || keys.has('KeyW')) dy -= 1;
      if (keys.has('ArrowDown') || keys.has('KeyS')) dy += 1;
      const len = Math.hypot(dx, dy);
      if (len > 1) {
        dx /= len;
        dy /= len;
      }
      if (
        Math.abs(dx - lastInputSentRef.current.dx) > 0.02 ||
        Math.abs(dy - lastInputSentRef.current.dy) > 0.02
      ) {
        lastInputSentRef.current = { dx, dy };
        sendRef.current({ type: 'game:moveInput', dx, dy });
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      if (e.code === 'Space' && !e.repeat && isGuardRef.current) {
        sendRef.current({ type: 'game:lanternZap' });
      }
      keysRef.current.add(e.code);
      computeAndSend();
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
      computeAndSend();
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

    if (!darkCanvasRef.current) {
      const dc = document.createElement('canvas');
      dc.width = WORLD_W;
      dc.height = WORLD_H;
      darkCanvasRef.current = dc;
    }
    const darkCanvas = darkCanvasRef.current;
    const dCtx = darkCanvas.getContext('2d');

    let rafId = 0;

    const draw = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== WORLD_W * dpr || canvas.height !== WORLD_H * dpr) {
        canvas.width = WORLD_W * dpr;
        canvas.height = WORLD_H * dpr;
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      const st = stateRef.current;
      const nowEpoch = Date.now();

      // 1. Lab Floor
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, WORLD_W, WORLD_H);

      ctx.strokeStyle = 'rgba(148, 163, 184, 0.09)';
      ctx.lineWidth = 1;
      for (let gx = 0; gx <= WORLD_W; gx += 40) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, WORLD_H);
        ctx.stroke();
      }
      for (let gy = 0; gy <= WORLD_H; gy += 40) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(WORLD_W, gy);
        ctx.stroke();
      }

      // 2. Electrical Generators
      for (const gen of st.generators) {
        ctx.save();
        ctx.translate(gen.x, gen.y);

        ctx.beginPath();
        ctx.arc(0, 0, 34, 0, Math.PI * 2);
        ctx.fillStyle = gen.activated ? 'rgba(16, 185, 129, 0.22)' : 'rgba(245, 158, 11, 0.12)';
        ctx.fill();

        // Charge progress arc
        if (gen.progress > 0 && !gen.activated) {
          ctx.beginPath();
          ctx.arc(0, 0, 32, -Math.PI / 2, -Math.PI / 2 + (gen.progress / 100) * Math.PI * 2);
          ctx.strokeStyle = '#34d399';
          ctx.lineWidth = 5;
          ctx.stroke();
        }

        ctx.fillStyle = gen.activated ? '#059669' : '#334155';
        ctx.strokeStyle = gen.activated ? '#6ee7b7' : '#fbbf24';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(-16, -16, 32, 32, 6);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#f8fafc';
        ctx.font = '700 11px Cairo, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(gen.activated ? 'مفعّل' : `${Math.round(gen.progress)}%`, 0, 4);
        ctx.restore();
      }

      // 3. Smooth Guard
      smoothGuardRef.current.x += (st.guardX - smoothGuardRef.current.x) * 0.45;
      smoothGuardRef.current.y += (st.guardY - smoothGuardRef.current.y) * 0.45;
      const angDiff = Math.atan2(
        Math.sin(st.guardAngle - smoothGuardRef.current.angle),
        Math.cos(st.guardAngle - smoothGuardRef.current.angle)
      );
      smoothGuardRef.current.angle += angDiff * 0.45;

      const gx = smoothGuardRef.current.x;
      const gy = smoothGuardRef.current.y;
      const ga = smoothGuardRef.current.angle;

      // 4. Draw Runners (only valid coordinates; masked runners at -999 are skipped)
      for (const r of st.runners) {
        if (r.x < 0 || r.y < 0) continue;
        let sm = smoothRunnersRef.current.get(r.playerId);
        if (!sm) {
          sm = { x: r.x, y: r.y };
          smoothRunnersRef.current.set(r.playerId, sm);
        } else {
          sm.x += (r.x - sm.x) * 0.45;
          sm.y += (r.y - sm.y) * 0.45;
        }

        const pl = playersRef.current.find((p) => p.id === r.playerId);
        const hex = pl ? HEX_BY_COLOR[pl.color] : '#94a3b8';

        ctx.save();
        ctx.translate(sm.x, sm.y);
        ctx.globalAlpha = r.caught ? 0.45 : 1;
        ctx.beginPath();
        ctx.arc(0, 0, 15, 0, Math.PI * 2);
        ctx.fillStyle = r.caught ? '#e11d48' : hex;
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#f8fafc';
        ctx.stroke();

        if (pl) {
          ctx.fillStyle = '#f8fafc';
          ctx.font = '700 11px Cairo, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(
            r.playerId === youIdRef.current ? `${pl.name} (أنت)` : pl.name,
            0,
            -21
          );
        }
        ctx.restore();
      }

      // 5. Darkness Overlay with punched flashlight cone
      if (dCtx) {
        dCtx.globalCompositeOperation = 'source-over';
        dCtx.clearRect(0, 0, WORLD_W, WORLD_H);
        dCtx.fillStyle = isGuardRef.current ? 'rgba(2, 6, 23, 0.93)' : 'rgba(2, 6, 23, 0.78)';
        dCtx.fillRect(0, 0, WORLD_W, WORLD_H);

        dCtx.globalCompositeOperation = 'destination-out';

        // Guard flashlight cone
        const coneGrad = dCtx.createRadialGradient(gx, gy, 15, gx, gy, 225);
        coneGrad.addColorStop(0, 'rgba(0,0,0,1)');
        coneGrad.addColorStop(0.75, 'rgba(0,0,0,0.92)');
        coneGrad.addColorStop(1, 'rgba(0,0,0,0)');
        dCtx.fillStyle = coneGrad;
        dCtx.beginPath();
        dCtx.moveTo(gx, gy);
        dCtx.arc(gx, gy, 225, ga - 0.45, ga + 0.45);
        dCtx.closePath();
        dCtx.fill();

        // Guard immediate aura
        dCtx.beginPath();
        dCtx.arc(gx, gy, 38, 0, Math.PI * 2);
        dCtx.fillStyle = 'rgba(0,0,0,0.9)';
        dCtx.fill();

        // Generator soft beacon cutouts so players can find them
        for (const gen of st.generators) {
          const gGrad = dCtx.createRadialGradient(gen.x, gen.y, 10, gen.x, gen.y, 68);
          gGrad.addColorStop(0, 'rgba(0,0,0,0.75)');
          gGrad.addColorStop(1, 'rgba(0,0,0,0)');
          dCtx.fillStyle = gGrad;
          dCtx.beginPath();
          dCtx.arc(gen.x, gen.y, 68, 0, Math.PI * 2);
          dCtx.fill();
        }

        // Personal night-vision radius for your own runner
        if (!isGuardRef.current) {
          const myRunner = st.runners.find((r) => r.playerId === youIdRef.current);
          if (myRunner && myRunner.x >= 0) {
            const sm = smoothRunnersRef.current.get(myRunner.playerId) ?? { x: myRunner.x, y: myRunner.y };
            const rGrad = dCtx.createRadialGradient(sm.x, sm.y, 12, sm.x, sm.y, 95);
            rGrad.addColorStop(0, 'rgba(0,0,0,0.85)');
            rGrad.addColorStop(1, 'rgba(0,0,0,0)');
            dCtx.fillStyle = rGrad;
            dCtx.beginPath();
            dCtx.arc(sm.x, sm.y, 95, 0, Math.PI * 2);
            dCtx.fill();
          }
        }

        ctx.drawImage(darkCanvas, 0, 0, WORLD_W, WORLD_H);
      }

      // 6. Flashlight beam tint & zap pulse
      const zapRecent = nowEpoch - st.lastZapAt < 260;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.arc(gx, gy, 222, ga - 0.44, ga + 0.44);
      ctx.closePath();
      ctx.fillStyle = zapRecent ? 'rgba(244, 63, 94, 0.35)' : 'rgba(253, 224, 71, 0.14)';
      ctx.fill();
      ctx.restore();

      // 7. Draw Guard on top
      ctx.save();
      ctx.translate(gx, gy);
      ctx.rotate(ga);
      ctx.beginPath();
      ctx.arc(0, 0, 17, 0, Math.PI * 2);
      ctx.fillStyle = '#f43f5e';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#fef08a';
      ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(10, -5, 10, 10);
      ctx.restore();

      ctx.restore();
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isGuard) return;
    const now = performance.now();
    if (now - lastAimSentAtRef.current < 50) return;
    lastAimSentAtRef.current = now;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const wx = ((e.clientX - rect.left) / rect.width) * WORLD_W;
    const wy = ((e.clientY - rect.top) / rect.height) * WORLD_H;
    const angle = Math.atan2(wy - state.guardY, wx - state.guardX);
    send({ type: 'game:lanternAim', angle });
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isGuard) return;
    e.preventDefault();
    const canvas = canvasRef.current;
    if (canvas) {
      const rect = canvas.getBoundingClientRect();
      const wx = ((e.clientX - rect.left) / rect.width) * WORLD_W;
      const wy = ((e.clientY - rect.top) / rect.height) * WORLD_H;
      const angle = Math.atan2(wy - state.guardY, wx - state.guardX);
      smoothGuardRef.current.angle = angle;
      send({ type: 'game:lanternAim', angle });
    }
    send({ type: 'game:lanternZap' });
  };

  const handleJoyMove = (nx: number, ny: number) => {
    joyRef.current = { dx: nx, dy: ny };
    send({ type: 'game:moveInput', dx: nx, dy: ny });
    if (isGuard && (Math.abs(nx) > 0.1 || Math.abs(ny) > 0.1)) {
      send({ type: 'game:lanternAim', angle: Math.atan2(ny, nx) });
    }
  };

  const guard = players.find((p) => p.id === state.guardId);
  const myRunner = state.runners.find((r) => r.playerId === youId);
  const zapReady = nowMs >= state.zapCooldownUntil;
  const zapWait = Math.max(0, (state.zapCooldownUntil - nowMs) / 1000).toFixed(1);
  const secondsLeft = Math.ceil(state.timeLeftMs / 1000);

  return (
    <div className="max-w-5xl mx-auto px-2.5 sm:px-6 py-2.5 sm:py-5 space-y-2.5 sm:space-y-4 pb-36 md:pb-24">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3 sm:p-5 flex flex-row items-center justify-between gap-3 sm:gap-4">
        <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
          {guard && <PlayerAvatar avatar={guard.avatar} color={guard.color} size="sm" isBot={guard.isBot} />}
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-semibold text-amber-400">
              الدور <span className="font-mono-tabular">{state.turnIndex + 1}</span> من{' '}
              <span className="font-mono-tabular">{state.totalTurns}</span> ·{' '}
              {isGuard ? 'أنت الحارس بالكشاف!' : myRunner?.caught ? 'تم كشفك!' : 'أنت متسلل في الظلام!'}
            </p>
            <h2 className="font-display text-base sm:text-xl font-extrabold text-slate-50 truncate">
              {isGuard
                ? 'حرّك الكشاف واضغط للصعق عند ظهور المتسللين!'
                : myRunner?.caught
                ? 'صُعقت بالكشاف — انتظر الدور التالي…'
                : 'تجنب ضوء الحارس واشحن المولدات الأربعة!'}
            </h2>
          </div>
        </div>

        <div className="text-center px-3 py-1.5 sm:px-4 sm:py-2 rounded-xl bg-slate-950 border border-slate-800 shrink-0">
          <p className="text-[10px] sm:text-[11px] text-slate-400">الوقت</p>
          <p className="font-mono-tabular text-lg sm:text-xl font-bold text-slate-100">{secondsLeft}s</p>
        </div>
      </div>

      <div className="rounded-2xl overflow-hidden border-2 border-slate-800 bg-slate-950">
        <canvas
          ref={canvasRef}
          onContextMenu={(e) => e.preventDefault()}
          onPointerMove={handleCanvasPointerMove}
          onPointerDown={handleCanvasPointerDown}
          className={`w-full aspect-[5/3] max-h-[52dvh] md:max-h-none block touch-none select-none ${isGuard ? 'cursor-crosshair' : 'cursor-default'}`}
        />
      </div>

      <OnScreenControls
        showJoystick
        onMove={handleJoyMove}
        disabled={!isGuard && Boolean(myRunner?.caught)}
        accent={isGuard ? 'amber' : 'emerald'}
        label={isGuard ? 'تحريك وتوجيه الحارس' : 'تحريك المتسلل'}
        action={
          isGuard ? (
            <button
              type="button"
              disabled={!zapReady}
              onContextMenu={(e) => e.preventDefault()}
              onPointerDown={(e) => {
                e.preventDefault();
                if (!zapReady) return;
                send({ type: 'game:lanternZap' });
              }}
              className={`w-[72px] h-[72px] rounded-full font-display font-extrabold text-[11px] flex flex-col items-center justify-center gap-0.5 select-none touch-manipulation ${
                zapReady
                  ? 'bg-rose-500 text-slate-50 shadow-[0_4px_0_#9f1239] active:translate-y-0.5'
                  : 'bg-slate-800 text-slate-500'
              }`}
            >
              <Zap className="w-5 h-5" />
              <span>{zapReady ? 'صعق' : `${zapWait}ث`}</span>
            </button>
          ) : undefined
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 sm:gap-4 items-center">
        <div className="hidden md:flex md:col-span-6 bg-slate-900 border border-slate-800 rounded-2xl p-3 sm:p-4 items-center justify-between gap-3">
          {isGuard ? (
            <button
              type="button"
              disabled={!zapReady}
              onContextMenu={(e) => e.preventDefault()}
              onPointerDown={(e) => {
                e.preventDefault();
                if (!zapReady) return;
                send({ type: 'game:lanternZap' });
              }}
              className={`flex-1 sm:flex-initial min-h-[56px] px-4 sm:px-5 py-3.5 sm:py-4 rounded-xl font-display font-bold text-sm inline-flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap select-none touch-manipulation ${
                zapReady
                  ? 'bg-rose-500 text-slate-50 shadow-[0_4px_0_#9f1239] active:translate-y-0.5 active:shadow-none hover:bg-rose-400'
                  : 'bg-slate-800 text-slate-500 cursor-not-allowed'
              }`}
            >
              <Zap className="w-4 h-4" />
              <span>{zapReady ? 'صعقة ضوئية' : `شحن ${zapWait}ث`}</span>
            </button>
          ) : myRunner?.caught ? (
            <div className="flex items-center gap-2.5 text-rose-300 text-xs sm:text-sm font-bold">
              <ShieldAlert className="w-5 h-5 shrink-0" />
              <span>تم القبض عليك في هذا الدور</span>
            </div>
          ) : (
            <div className="flex items-center gap-2.5 text-emerald-300 text-xs sm:text-sm font-bold">
              <Flashlight className="w-5 h-5 shrink-0" />
              <span>اقترب من أي مولّد لشحنه (+40 نقطة)</span>
            </div>
          )}

          <TouchJoystick
            onMove={handleJoyMove}
            disabled={!isGuard && Boolean(myRunner?.caught)}
            accent={isGuard ? 'amber' : 'emerald'}
            label={isGuard ? 'تحريك وتوجيه الحارس' : 'تحريك المتسلل'}
          />
        </div>

        <div className="md:col-span-6 grid grid-cols-3 sm:grid-cols-5 gap-2 sm:gap-2.5">
          {players.map((p) => {
            const theme = PLAYER_COLOR_MAP[p.color];
            const pts = state.scoresThisGame[p.id] ?? 0;
            const runner = state.runners.find((r) => r.playerId === p.id);
            const pIsGuard = p.id === state.guardId;
            return (
              <div
                key={p.id}
                className={`p-3 rounded-xl border text-center space-y-1 ${
                  pIsGuard
                    ? 'bg-rose-500/10 border-rose-400/60'
                    : runner?.caught
                    ? 'bg-slate-950/60 border-slate-800 opacity-60'
                    : 'bg-slate-900 border-slate-800'
                }`}
              >
                <p className="text-xs font-semibold text-slate-200 truncate">{p.name}</p>
                <p className={`font-mono-tabular text-base font-extrabold ${theme.text}`}>
                  {pts >= 0 ? `+${pts}` : pts}
                </p>
                <p className="text-[11px] text-slate-400">
                  {pIsGuard ? 'الحارس' : runner?.caught ? 'مكشوف' : 'متسلل'}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
