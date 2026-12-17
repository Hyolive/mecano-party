import { useEffect, useRef, useState } from 'react';
import { Wrench, Zap } from 'lucide-react';
import type { ClientMessage, KitchenPartType, KitchenState, Player } from '../../shared/types';
import { PLAYER_COLOR_MAP } from '../../utils/playerTheme';
import { PlayerAvatar } from '../PlayerAvatar';
import { TouchJoystick } from '../TouchJoystick';
import { OnScreenControls } from '../OnScreenControls';
import { soundFX } from '../../utils/sound';
import { createMoveInputDispatcher, syncCanvasSize } from '../../utils/canvasTouch';

interface KitchenGameProps {
  state: KitchenState;
  players: Player[];
  youId: string;
  send: (msg: ClientMessage) => void;
}

const WORLD_W = 800;
const WORLD_H = 500;

const PART_STYLE: Record<KitchenPartType, { label: string; color: string; bg: string }> = {
  gear: { label: 'ترس ذهبي', color: '#fbbf24', bg: 'bg-amber-400/15 border-amber-400 text-amber-300' },
  battery: { label: 'بطارية زرقاء', color: '#38bdf8', bg: 'bg-sky-400/15 border-sky-400 text-sky-300' },
  core: { label: 'نواة طاقة', color: '#fb7185', bg: 'bg-rose-400/15 border-rose-400 text-rose-300' },
};

const HEX_BY_COLOR: Record<Player['color'], string> = {
  amber: '#f59e0b',
  emerald: '#10b981',
  sky: '#38bdf8',
  rose: '#f43f5e',
  violet: '#a78bfa',
};

export function KitchenGame({ state, players, youId, send }: KitchenGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  const playersRef = useRef(players);
  playersRef.current = players;

  const youIdRef = useRef(youId);
  youIdRef.current = youId;

  const sendRef = useRef(send);
  sendRef.current = send;

  const smoothWorkersRef = useRef<
    Map<string, { x: number; y: number; angle: number; carrying: KitchenPartType | null }>
  >(new Map());
  const prevScoreRef = useRef<number>(state.scores[youId] ?? 0);
  const prevCarryingRef = useRef<KitchenPartType | null>(null);

  const keysRef = useRef<Set<string>>(new Set());
  const joyRef = useRef({ dx: 0, dy: 0 });
  const lastInputSentRef = useRef({ dx: 0, dy: 0 });
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const iv = setInterval(() => setNowMs(Date.now()), 80);
    return () => clearInterval(iv);
  }, []);

  useEffect(() => {
    const myWorker = state.workers.find((w) => w.playerId === youId);
    const myScore = state.scores[youId] ?? 0;
    if (myScore > prevScoreRef.current) {
      soundFX.playOrder();
    }
    prevScoreRef.current = myScore;

    if (myWorker) {
      if (!prevCarryingRef.current && myWorker.carrying) {
        soundFX.playCoin();
      }
      prevCarryingRef.current = myWorker.carrying;
    }
  }, [state.scores, state.workers, youId]);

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
      if (e.code === 'Space' && !e.repeat) {
        soundFX.playDash();
        sendRef.current({ type: 'game:arenaDash' });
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

    let rafId = 0;
    const startPerf = performance.now();

    const drawPartIcon = (x: number, y: number, part: KitchenPartType, scale = 1) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(scale, scale);
      const col = PART_STYLE[part].color;

      if (part === 'gear') {
        ctx.fillStyle = col;
        ctx.beginPath();
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          const r = i % 2 === 0 ? 14 : 9.5;
          if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (part === 'battery') {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.roundRect(-9, -12, 18, 24, 3);
        ctx.fill();
        ctx.fillStyle = '#e0f2fe';
        ctx.fillRect(-4, -15, 8, 4);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(-5, -5, 10, 10);
      } else {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(0, -14);
        ctx.lineTo(13, 0);
        ctx.lineTo(0, 14);
        ctx.lineTo(-13, 0);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffe4e6';
        ctx.beginPath();
        ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    const draw = (nowPerf: number) => {
      const t = (nowPerf - startPerf) / 1000;
      const nowEpoch = Date.now();
      const dpr = syncCanvasSize(canvas, WORLD_W, WORLD_H);

      ctx.save();
      ctx.scale(dpr, dpr);

      const st = stateRef.current;

      // 1. Workshop Floor
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, WORLD_W, WORLD_H);

      ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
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

      // 2. Two Animated Conveyor Belts
      const belts = [
        { y: 110, dir: 1 },
        { y: 390, dir: -1 },
      ];
      for (const b of belts) {
        ctx.fillStyle = '#1e293b';
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(95, b.y - 26, 610, 52, 16);
        ctx.fill();
        ctx.stroke();

        // Moving belt chevrons
        const offset = ((t * 42 * b.dir) % 36 + 36) % 36;
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
        ctx.lineWidth = 2;
        for (let cx = 115 + offset; cx < 685; cx += 36) {
          ctx.beginPath();
          ctx.moveTo(cx - 6 * b.dir, b.y - 12);
          ctx.lineTo(cx + 6 * b.dir, b.y);
          ctx.lineTo(cx - 6 * b.dir, b.y + 12);
          ctx.stroke();
        }
      }

      // 3. Central Assembly Station
      ctx.beginPath();
      ctx.arc(400, 250, 52 + Math.sin(t * 4) * 3, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(16, 185, 129, 0.14)';
      ctx.fill();
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.fillStyle = '#064e3b';
      ctx.beginPath();
      ctx.arc(400, 250, 34, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#a7f3d0';
      ctx.font = '700 13px Cairo, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('التسليم', 400, 254);

      // 4. Conveyor Belt Items
      for (const item of st.beltItems) {
        drawPartIcon(item.x, item.y, item.part, 1);
      }

      // 5. Workers
      for (const w of st.workers) {
        let sm = smoothWorkersRef.current.get(w.playerId);
        if (!sm) {
          sm = { x: w.x, y: w.y, angle: w.angle, carrying: w.carrying };
          smoothWorkersRef.current.set(w.playerId, sm);
        } else {
          sm.x += (w.x - sm.x) * 0.42;
          sm.y += (w.y - sm.y) * 0.42;
          const diff = Math.atan2(Math.sin(w.angle - sm.angle), Math.cos(w.angle - sm.angle));
          sm.angle += diff * 0.35;
          sm.carrying = w.carrying;
        }

        const pl = playersRef.current.find((p) => p.id === w.playerId);
        const hex = pl ? HEX_BY_COLOR[pl.color] : '#94a3b8';
        const isMe = w.playerId === youIdRef.current;
        const stunned = nowEpoch < w.stunnedUntil;

        ctx.save();
        ctx.translate(sm.x, sm.y);

        // Shadow
        ctx.fillStyle = 'rgba(2, 6, 23, 0.45)';
        ctx.beginPath();
        ctx.ellipse(0, 7, 19, 10, 0, 0, Math.PI * 2);
        ctx.fill();

        // Worker chassis
        ctx.beginPath();
        ctx.arc(0, 0, 19, 0, Math.PI * 2);
        ctx.fillStyle = stunned ? '#881337' : '#1e293b';
        ctx.fill();
        ctx.lineWidth = isMe ? 4 : 2.5;
        ctx.strokeStyle = stunned ? '#fb7185' : hex;
        ctx.stroke();

        // Hardhat / Core
        ctx.beginPath();
        ctx.arc(0, 0, 10, 0, Math.PI * 2);
        ctx.fillStyle = hex;
        ctx.fill();

        // Carried Part above head
        if (sm.carrying) {
          drawPartIcon(0, -28, sm.carrying, 0.82);
        }

        if (pl) {
          ctx.fillStyle = '#f8fafc';
          ctx.font = '700 11px Cairo, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(isMe ? `${pl.name} (أنت)` : pl.name, 0, 32);
        }

        ctx.restore();
      }

      ctx.restore();
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const moveDispatchRef = useRef<ReturnType<typeof createMoveInputDispatcher> | null>(null);
  if (!moveDispatchRef.current) {
    moveDispatchRef.current = createMoveInputDispatcher((msg) => sendRef.current(msg));
  }

  const handleJoyMove = (nx: number, ny: number) => {
    joyRef.current = { dx: nx, dy: ny };
    moveDispatchRef.current?.sendMove(nx, ny);
  };

  const myWorker = state.workers.find((w) => w.playerId === youId);
  const dashReady = myWorker ? nowMs >= myWorker.dashCooldownUntil && nowMs >= myWorker.stunnedUntil : false;
  const dashWait = myWorker ? Math.max(0, (myWorker.dashCooldownUntil - nowMs) / 1000).toFixed(1) : '0';
  const secondsLeft = Math.ceil(state.timeLeftMs / 1000);

  return (
    <div className="max-w-5xl mx-auto px-2.5 sm:px-6 py-2.5 sm:py-5 space-y-2.5 sm:space-y-4 pb-36 md:pb-24">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4">
        <div className="flex items-center gap-2.5 sm:gap-3">
          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-amber-400/15 border border-amber-400/40 flex items-center justify-center text-amber-300 shrink-0">
            <Wrench className="w-5 h-5 sm:w-6 sm:h-6" />
          </div>
          <div>
            <p className="text-[11px] sm:text-xs font-semibold text-amber-400">
              التقط القطع للمركز (+45) · ادفع خصمك لإسقاط قطعته!
            </p>
            <h2 className="font-display text-base sm:text-2xl font-extrabold text-slate-50">
              ورشة التجميع السريعة
            </h2>
          </div>
        </div>

        {/* Your Active Recipe */}
        <div className="flex items-center justify-between sm:justify-end gap-2 sm:gap-3 shrink-0">
          {myWorker && (
            <div className="px-2.5 py-1.5 sm:px-3.5 sm:py-2 rounded-xl bg-slate-950 border border-slate-800 flex items-center gap-1.5 sm:gap-2 flex-wrap">
              <span className="text-[11px] sm:text-xs text-slate-400">طلبك:</span>
              {myWorker.orderParts.map((part, idx) => {
                const done = idx < myWorker.orderProgress;
                const active = idx === myWorker.orderProgress;
                return (
                  <span
                    key={idx}
                    className={`px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-lg border text-[11px] sm:text-xs font-bold ${
                      done
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300 line-through'
                        : active
                        ? PART_STYLE[part].bg
                        : 'bg-slate-900 border-slate-700 text-slate-400'
                    }`}
                  >
                    {PART_STYLE[part].label}
                  </span>
                );
              })}
            </div>
          )}

          <div className="text-center px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl bg-slate-950 border border-slate-800 shrink-0">
            <p className="text-[10px] sm:text-[11px] text-slate-400">الوقت</p>
            <p className="font-mono-tabular text-lg sm:text-xl font-bold text-slate-100">{secondsLeft}s</p>
          </div>
        </div>
      </div>

      <div className="rounded-2xl overflow-hidden border-2 border-slate-800 bg-slate-950 w-full aspect-[8/5] max-h-[50dvh] max-w-[calc(50dvh*8/5)] md:max-h-none md:max-w-full touch-canvas-fit-8-5 mx-auto">
        <canvas
          ref={canvasRef}
          onContextMenu={(e) => e.preventDefault()}
          className="w-full h-full block touch-none select-none"
        />
      </div>

      <OnScreenControls
        showJoystick
        onMove={handleJoyMove}
        accent="amber"
        label="تحريك العامل"
        action={
          <button
            type="button"
            disabled={!dashReady}
            onContextMenu={(e) => e.preventDefault()}
            onPointerDown={(e) => {
              e.preventDefault();
              if (!dashReady) return;
              soundFX.playDash();
              send({ type: 'game:arenaDash' });
            }}
            className={`w-[72px] h-[72px] rounded-full font-display font-extrabold text-[11px] flex flex-col items-center justify-center gap-0.5 select-none touch-manipulation ${
              dashReady
                ? 'bg-amber-400 text-slate-950 shadow-[0_4px_0_#92400e] active:translate-y-0.5'
                : 'bg-slate-800 text-slate-500'
            }`}
          >
            <Zap className="w-5 h-5" />
            <span>{dashReady ? 'اندفاع' : `${dashWait}ث`}</span>
          </button>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 sm:gap-4 items-center">
        <div className="hidden md:flex desktop-controls-card md:col-span-6 bg-slate-900 border border-slate-800 rounded-2xl p-3 sm:p-4 items-center justify-between gap-3">
          <button
            type="button"
            disabled={!dashReady}
            onContextMenu={(e) => e.preventDefault()}
            onPointerDown={(e) => {
              e.preventDefault();
              if (!dashReady) return;
              soundFX.playDash();
              send({ type: 'game:arenaDash' });
            }}
            className={`flex-1 sm:flex-initial min-h-[56px] px-4 sm:px-5 py-3.5 sm:py-4 rounded-xl font-display font-bold text-sm inline-flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap select-none touch-manipulation ${
              dashReady
                ? 'bg-amber-400 text-slate-950 shadow-[0_4px_0_#92400e] active:translate-y-0.5 active:shadow-none hover:bg-amber-300'
                : 'bg-slate-800 text-slate-500 cursor-not-allowed'
            }`}
          >
            <Zap className="w-4 h-4" />
            <span>{dashReady ? 'اندفاع وتخريب' : `شحن ${dashWait}ث`}</span>
          </button>

          <TouchJoystick onMove={handleJoyMove} accent="amber" label="تحريك العامل" />
        </div>

        <div className="md:col-span-6 grid grid-cols-3 sm:grid-cols-5 gap-2 sm:gap-2.5">
          {players.map((p) => {
            const theme = PLAYER_COLOR_MAP[p.color];
            const pts = state.scores[p.id] ?? 0;
            const done = state.ordersCompleted[p.id] ?? 0;
            return (
              <div
                key={p.id}
                className={`p-3 rounded-xl border flex flex-col items-center text-center gap-1 ${
                  p.id === youId ? 'bg-slate-900 border-amber-400/60' : 'bg-slate-900/70 border-slate-800'
                }`}
              >
                <PlayerAvatar avatar={p.avatar} color={p.color} size="sm" isBot={p.isBot} />
                <p className="text-xs font-semibold text-slate-200 truncate w-full">{p.name}</p>
                <p className={`font-mono-tabular text-sm font-extrabold ${theme.text}`}>{pts}</p>
                <p className="text-[10px] text-slate-400">{done} طلب</p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
