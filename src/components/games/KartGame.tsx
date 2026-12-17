import { useEffect, useRef } from 'react';
import { Flame, Flag, Zap } from 'lucide-react';
import type { ClientMessage, KartItemType, KartState, Player } from '../../shared/types';
import { PLAYER_COLOR_MAP } from '../../utils/playerTheme';
import { PlayerAvatar } from '../PlayerAvatar';
import { TouchJoystick } from '../TouchJoystick';
import { OnScreenControls } from '../OnScreenControls';
import { soundFX } from '../../utils/sound';
import { createMoveInputDispatcher, syncCanvasSize } from '../../utils/canvasTouch';

interface KartGameProps {
  state: KartState;
  players: Player[];
  youId: string;
  send: (msg: ClientMessage) => void;
}

const WORLD_W = 800;
const WORLD_H = 500;

const HEX_BY_COLOR: Record<Player['color'], string> = {
  amber: '#f59e0b',
  emerald: '#10b981',
  sky: '#38bdf8',
  rose: '#f43f5e',
  violet: '#a78bfa',
};

const ITEM_LABELS: Record<KartItemType, string> = {
  TURBO: 'توربو خارق!',
  OIL: 'بقعة زيت!',
  SHOCK: 'صدمة كهربائية!',
};

const CHECKPOINTS = [
  { x: 130, y: 250 },
  { x: 400, y: 92 },
  { x: 670, y: 250 },
  { x: 400, y: 408 },
];

export function KartGame({ state, players, youId, send }: KartGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  const playersRef = useRef(players);
  playersRef.current = players;

  const youIdRef = useRef(youId);
  youIdRef.current = youId;

  const sendRef = useRef(send);
  sendRef.current = send;

  const smoothKartsRef = useRef<Map<string, { x: number; y: number; angle: number }>>(new Map());
  const keysRef = useRef<Set<string>>(new Set());
  const joyRef = useRef({ dx: 0, dy: 0 });
  const lastInputSentRef = useRef({ dx: 0, dy: 0 });
  const prevScoreRef = useRef(0);
  const lastShockIdRef = useRef(0);
  const shockWaveAgeRef = useRef<{ x: number; y: number; age: number } | null>(null);

  useEffect(() => {
    const myPts = state.scores[youId] ?? 0;
    if (myPts > prevScoreRef.current) {
      soundFX.playCoin();
    }
    prevScoreRef.current = myPts;
  }, [state.scores, youId]);

  useEffect(() => {
    if (state.lastShock && state.lastShock.shockId !== lastShockIdRef.current) {
      lastShockIdRef.current = state.lastShock.shockId;
      shockWaveAgeRef.current = { x: state.lastShock.x, y: state.lastShock.y, age: 0 };
      soundFX.playZap();
    }
  }, [state.lastShock]);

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
        sendRef.current({ type: 'game:kartUseItem' });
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

    const draw = (nowPerf: number) => {
      const t = (nowPerf - startPerf) / 1000;
      const nowEpoch = Date.now();
      const dpr = syncCanvasSize(canvas, WORLD_W, WORLD_H);

      ctx.save();
      ctx.scale(dpr, dpr);

      const st = stateRef.current;

      // 1. Stadium Outer Grass + Asphalt Circuit
      ctx.fillStyle = '#064e3b';
      ctx.fillRect(0, 0, WORLD_W, WORLD_H);

      // Asphalt surface
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = '#e11d48';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.roundRect(42, 36, WORLD_W - 84, WORLD_H - 72, 64);
      ctx.fill();
      ctx.stroke();

      // Dashed racing centerline
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.16)';
      ctx.lineWidth = 2;
      ctx.setLineDash([16, 14]);
      ctx.beginPath();
      ctx.roundRect(124, 102, WORLD_W - 248, WORLD_H - 204, 48);
      ctx.stroke();
      ctx.setLineDash([]);

      // Central Island
      ctx.fillStyle = '#065f46';
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.roundRect(205, 165, 390, 170, 28);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.font = '800 22px Cairo, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('حلبة الأبطال', 400, 256);

      // Finish line at bottom (x=400, y=335..464)
      for (let row = 0; row < 8; row++) {
        for (let col = 0; col < 2; col++) {
          ctx.fillStyle = (row + col) % 2 === 0 ? '#f8fafc' : '#0f172a';
          ctx.fillRect(390 + col * 10, 340 + row * 15, 10, 15);
        }
      }

      // Highlight player's NEXT checkpoint beacon
      const myKart = st.karts.find((k) => k.playerId === youIdRef.current);
      if (myKart) {
        const cp = CHECKPOINTS[myKart.nextCheckpoint];
        ctx.save();
        ctx.beginPath();
        ctx.arc(cp.x, cp.y, 34 + Math.sin(t * 7) * 4, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.75)';
        ctx.lineWidth = 3;
        ctx.setLineDash([6, 4]);
        ctx.stroke();
        ctx.restore();
      }

      // 2. Oil Slicks
      for (const oil of st.oilSlicks) {
        ctx.fillStyle = '#020617';
        ctx.beginPath();
        ctx.ellipse(oil.x, oil.y, 20, 14, 0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      // 3. Mystery Crates
      for (const c of st.crates) {
        if (!c.active) continue;
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.rotate(Math.sin(t * 3 + c.id) * 0.14);
        ctx.fillStyle = '#7c3aed';
        ctx.strokeStyle = '#ddd6fe';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(-13, -13, 26, 26, 5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fef08a';
        ctx.font = '800 15px Cairo, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('?', 0, 5);
        ctx.restore();
      }

      // 4. Coins
      for (const cn of st.coins) {
        if (!cn.active) continue;
        ctx.save();
        ctx.translate(cn.x, cn.y);
        ctx.scale(0.85 + Math.sin(t * 6 + cn.id) * 0.15, 1);
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(0, 0, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fef3c7';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      }

      // 5. Shock wave effect
      if (shockWaveAgeRef.current) {
        const sw = shockWaveAgeRef.current;
        sw.age += 1;
        if (sw.age > 24) {
          shockWaveAgeRef.current = null;
        } else {
          const prog = sw.age / 24;
          ctx.beginPath();
          ctx.arc(sw.x, sw.y, 20 + prog * 110, 0, Math.PI * 2);
          ctx.strokeStyle = '#38bdf8';
          ctx.globalAlpha = 1 - prog;
          ctx.lineWidth = 4;
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
      }

      // 6. Karts
      for (const k of st.karts) {
        let sm = smoothKartsRef.current.get(k.playerId);
        if (!sm) {
          sm = { x: k.x, y: k.y, angle: k.angle };
          smoothKartsRef.current.set(k.playerId, sm);
        } else {
          sm.x += (k.x - sm.x) * 0.48;
          sm.y += (k.y - sm.y) * 0.48;
          const diff = Math.atan2(Math.sin(k.angle - sm.angle), Math.cos(k.angle - sm.angle));
          sm.angle += diff * 0.45;
        }

        const pl = playersRef.current.find((p) => p.id === k.playerId);
        const hex = pl ? HEX_BY_COLOR[pl.color] : '#94a3b8';
        const isMe = k.playerId === youIdRef.current;
        const spun = nowEpoch < k.spunOutUntil;
        const turbo = nowEpoch < k.turboUntil;
        const drawAngle = spun ? sm.angle + t * 18 : sm.angle;

        ctx.save();
        ctx.translate(sm.x, sm.y);

        ctx.save();
        ctx.rotate(drawAngle);

        // Turbo exhaust flame
        if (turbo) {
          ctx.fillStyle = '#fb923c';
          ctx.beginPath();
          ctx.moveTo(-16, -6);
          ctx.lineTo(-30 - Math.random() * 8, 0);
          ctx.lineTo(-16, 6);
          ctx.closePath();
          ctx.fill();
        }

        // Wheels
        ctx.fillStyle = '#020617';
        ctx.fillRect(-13, -14, 9, 5);
        ctx.fillRect(4, -14, 9, 5);
        ctx.fillRect(-13, 9, 9, 5);
        ctx.fillRect(4, 9, 9, 5);

        // Kart chassis
        ctx.fillStyle = hex;
        ctx.strokeStyle = isMe ? '#ffffff' : '#0f172a';
        ctx.lineWidth = isMe ? 2.5 : 1.5;
        ctx.beginPath();
        ctx.roundRect(-16, -10, 32, 20, 6);
        ctx.fill();
        ctx.stroke();

        // Driver helmet
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.arc(-2, 0, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        if (pl) {
          ctx.fillStyle = '#f8fafc';
          ctx.font = '700 11px Cairo, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(isMe ? `${pl.name} (أنت)` : pl.name, 0, -20);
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

  const myKart = state.karts.find((k) => k.playerId === youId);
  const secondsLeft = Math.ceil(state.timeLeftMs / 1000);

  return (
    <div className="max-w-5xl mx-auto px-2.5 sm:px-6 py-2.5 sm:py-5 space-y-2.5 sm:space-y-4 pb-36 md:pb-24">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3 sm:p-5 flex flex-row items-center justify-between gap-3 sm:gap-4">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center text-amber-300 shrink-0">
            <Flag className="w-5 h-5 sm:w-6 sm:h-6" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-semibold text-amber-400 truncate">
              اتبع الحلقة الخضراء · لفاتك:{' '}
              <span className="font-mono-tabular">{myKart?.laps ?? 0}</span>
            </p>
            <h2 className="font-display text-base sm:text-2xl font-extrabold text-slate-50 truncate">
              سباق العربات المُلغّمة
            </h2>
          </div>
        </div>

        <div className="text-center px-3 py-1.5 sm:px-4 sm:py-2 rounded-xl bg-slate-950 border border-slate-800 shrink-0">
          <p className="text-[10px] sm:text-[11px] text-slate-400">الوقت</p>
          <p className="font-mono-tabular text-lg sm:text-2xl font-bold text-slate-100">{secondsLeft}s</p>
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
        label="قيادة العربة"
        action={
          <button
            type="button"
            disabled={!myKart?.heldItem}
            onContextMenu={(e) => e.preventDefault()}
            onPointerDown={(e) => {
              e.preventDefault();
              if (!myKart?.heldItem) return;
              soundFX.playDash();
              send({ type: 'game:kartUseItem' });
            }}
            className={`w-[72px] h-[72px] rounded-full font-display font-extrabold text-[10px] leading-tight flex flex-col items-center justify-center gap-0.5 select-none touch-manipulation px-1 text-center ${
              myKart?.heldItem
                ? 'bg-violet-500 text-slate-50 shadow-[0_4px_0_#4c1d95] active:translate-y-0.5'
                : 'bg-slate-800 text-slate-500'
            }`}
          >
            {myKart?.heldItem === 'TURBO' ? <Flame className="w-5 h-5" /> : <Zap className="w-5 h-5" />}
            <span>{myKart?.heldItem ? ITEM_LABELS[myKart.heldItem] : 'صندوق'}</span>
          </button>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 sm:gap-4 items-center">
        <div className="hidden md:flex desktop-controls-card md:col-span-6 bg-slate-900 border border-slate-800 rounded-2xl p-3 sm:p-4 items-center justify-between gap-3">
          <button
            type="button"
            disabled={!myKart?.heldItem}
            onContextMenu={(e) => e.preventDefault()}
            onPointerDown={(e) => {
              e.preventDefault();
              if (!myKart?.heldItem) return;
              soundFX.playDash();
              send({ type: 'game:kartUseItem' });
            }}
            className={`flex-1 sm:flex-initial min-h-[58px] px-4 sm:px-5 py-3.5 rounded-xl font-display font-bold text-sm inline-flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap select-none touch-manipulation ${
              myKart?.heldItem
                ? 'bg-violet-500 text-slate-50 shadow-[0_4px_0_#4c1d95] active:translate-y-0.5 active:shadow-none hover:bg-violet-400'
                : 'bg-slate-800 text-slate-500 cursor-not-allowed'
            }`}
          >
            {myKart?.heldItem === 'TURBO' ? <Flame className="w-4 h-4" /> : <Zap className="w-4 h-4" />}
            <span>{myKart?.heldItem ? ITEM_LABELS[myKart.heldItem] : 'التقط صندوق (?) '}</span>
          </button>

          <TouchJoystick onMove={handleJoyMove} accent="amber" label="قيادة العربة" />
        </div>

        <div className="md:col-span-6 grid grid-cols-3 sm:grid-cols-5 gap-2 sm:gap-2.5">
          {players.map((p) => {
            const theme = PLAYER_COLOR_MAP[p.color];
            const k = state.karts.find((x) => x.playerId === p.id);
            const pts = state.scores[p.id] ?? 0;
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
                <p className="text-[10px] text-slate-400">لفات: {k?.laps ?? 0}</p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
