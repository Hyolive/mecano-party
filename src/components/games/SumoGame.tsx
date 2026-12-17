import { useEffect, useRef, useState } from 'react';
import { Snowflake, Zap } from 'lucide-react';
import type { ClientMessage, Player, SumoState } from '../../shared/types';
import { PLAYER_COLOR_MAP } from '../../utils/playerTheme';
import { PlayerAvatar } from '../PlayerAvatar';
import { TouchJoystick } from '../TouchJoystick';
import { OnScreenControls } from '../OnScreenControls';
import { soundFX } from '../../utils/sound';
import { createMoveInputDispatcher, syncCanvasSize } from '../../utils/canvasTouch';

interface SumoGameProps {
  state: SumoState;
  players: Player[];
  youId: string;
  send: (msg: ClientMessage) => void;
}

const WORLD_W = 800;
const WORLD_H = 520;
const TILE_SIZE = 72;
const ORIGIN_X = 148;
const ORIGIN_Y = 80;

const HEX_BY_COLOR: Record<Player['color'], string> = {
  amber: '#f59e0b',
  emerald: '#10b981',
  sky: '#38bdf8',
  rose: '#f43f5e',
  violet: '#a78bfa',
};

interface FallAnim {
  x: number;
  y: number;
  age: number;
  color: string;
}

export function SumoGame({ state, players, youId, send }: SumoGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  const playersRef = useRef(players);
  playersRef.current = players;

  const youIdRef = useRef(youId);
  youIdRef.current = youId;

  const sendRef = useRef(send);
  sendRef.current = send;

  const smoothBotsRef = useRef<
    Map<string, { x: number; y: number; vx: number; vy: number; angle: number; wasAlive: boolean }>
  >(new Map());
  const fallAnimsRef = useRef<FallAnim[]>([]);

  const keysRef = useRef<Set<string>>(new Set());
  const joyRef = useRef({ dx: 0, dy: 0 });
  const lastInputSentRef = useRef({ dx: 0, dy: 0 });
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const iv = setInterval(() => setNowMs(Date.now()), 80);
    return () => clearInterval(iv);
  }, []);

  // Detect falls to play sound & spawn splash
  useEffect(() => {
    for (const bot of state.bots) {
      const prev = smoothBotsRef.current.get(bot.playerId);
      if (prev && prev.wasAlive && !bot.alive) {
        prev.wasAlive = false;
        soundFX.playFall();
        const pl = playersRef.current.find((p) => p.id === bot.playerId);
        fallAnimsRef.current.push({
          x: bot.x,
          y: bot.y,
          age: 0,
          color: pl ? HEX_BY_COLOR[pl.color] : '#94a3b8',
        });
      }
    }
  }, [state.bots]);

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

    const draw = (nowPerf: number) => {
      const t = (nowPerf - startPerf) / 1000;
      const dpr = syncCanvasSize(canvas, WORLD_W, WORLD_H);

      ctx.save();
      ctx.scale(dpr, dpr);

      const st = stateRef.current;

      // 1. Deep Glacial Abyss backdrop
      const abyssGrad = ctx.createRadialGradient(400, 260, 60, 400, 260, 460);
      abyssGrad.addColorStop(0, '#0c233b');
      abyssGrad.addColorStop(1, '#020617');
      ctx.fillStyle = abyssGrad;
      ctx.fillRect(0, 0, WORLD_W, WORLD_H);

      // Subtle abyss rings
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
      ctx.lineWidth = 2;
      for (let r = 180; r <= 360; r += 60) {
        ctx.beginPath();
        ctx.arc(400, 260, r, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 2. Ice Tiles Grid
      for (const tile of st.tiles) {
        if (tile.status === 'GONE') continue;
        const tx = ORIGIN_X + tile.col * TILE_SIZE;
        const ty = ORIGIN_Y + tile.row * TILE_SIZE;
        const isCracking = tile.status === 'CRACKING';
        const wobbleX = isCracking ? Math.sin(t * 36 + tile.id) * 2.2 : 0;
        const wobbleY = isCracking ? Math.cos(t * 30 + tile.id) * 1.5 : 0;

        ctx.save();
        ctx.translate(tx + wobbleX, ty + wobbleY);

        // 3D depth edge under tile
        ctx.fillStyle = isCracking ? '#7c2d12' : '#0369a1';
        ctx.beginPath();
        ctx.roundRect(3, 8, TILE_SIZE - 6, TILE_SIZE - 4, 8);
        ctx.fill();

        // Top icy surface
        ctx.fillStyle = isCracking
          ? Math.sin(t * 16) > 0
            ? '#fb923c'
            : '#f97316'
          : '#bae6fd';
        ctx.beginPath();
        ctx.roundRect(3, 3, TILE_SIZE - 6, TILE_SIZE - 8, 8);
        ctx.fill();

        // Inner frost sheen
        ctx.strokeStyle = isCracking ? '#fef08a' : '#e0f2fe';
        ctx.lineWidth = 2;
        ctx.strokeRect(7, 7, TILE_SIZE - 14, TILE_SIZE - 16);

        // Crack lines when warning
        if (isCracking) {
          ctx.strokeStyle = '#7c2d12';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(14, 12);
          ctx.lineTo(36, 34);
          ctx.lineTo(28, 56);
          ctx.moveTo(36, 34);
          ctx.lineTo(56, 22);
          ctx.stroke();
        }

        ctx.restore();
      }

      // 3. Fall animations
      for (let i = fallAnimsRef.current.length - 1; i >= 0; i--) {
        const fa = fallAnimsRef.current[i];
        fa.age += 1;
        if (fa.age > 32) {
          fallAnimsRef.current.splice(i, 1);
          continue;
        }
        const prog = fa.age / 32;
        ctx.save();
        ctx.globalAlpha = 1 - prog;
        ctx.translate(fa.x, fa.y + prog * 35);
        ctx.scale(1 - prog * 0.75, 1 - prog * 0.75);
        ctx.fillStyle = fa.color;
        ctx.beginPath();
        ctx.arc(0, 0, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 4. Alive Sumo Bots
      for (const bot of st.bots) {
        let sm = smoothBotsRef.current.get(bot.playerId);
        if (!sm) {
          sm = {
            x: bot.x,
            y: bot.y,
            vx: bot.vx,
            vy: bot.vy,
            angle: bot.angle,
            wasAlive: bot.alive,
          };
          smoothBotsRef.current.set(bot.playerId, sm);
        } else {
          sm.x += (bot.x - sm.x) * 0.42;
          sm.y += (bot.y - sm.y) * 0.42;
          sm.vx = bot.vx;
          sm.vy = bot.vy;
          const diff = Math.atan2(Math.sin(bot.angle - sm.angle), Math.cos(bot.angle - sm.angle));
          sm.angle += diff * 0.35;
          sm.wasAlive = bot.alive;
        }

        if (!bot.alive) continue;

        const pl = playersRef.current.find((p) => p.id === bot.playerId);
        const hex = pl ? HEX_BY_COLOR[pl.color] : '#94a3b8';
        const isMe = bot.playerId === youIdRef.current;

        ctx.save();
        ctx.translate(sm.x, sm.y);

        // Shadow
        ctx.fillStyle = 'rgba(2, 6, 23, 0.35)';
        ctx.beginPath();
        ctx.ellipse(0, 6, 20, 12, 0, 0, Math.PI * 2);
        ctx.fill();

        // Sumo Bumper Ring
        ctx.beginPath();
        ctx.arc(0, 0, 20, 0, Math.PI * 2);
        ctx.fillStyle = '#0f172a';
        ctx.fill();
        ctx.lineWidth = isMe ? 4.5 : 3;
        ctx.strokeStyle = hex;
        ctx.stroke();

        // Direction arrow
        ctx.save();
        ctx.rotate(sm.angle);
        ctx.fillStyle = hex;
        ctx.beginPath();
        ctx.moveTo(19, 0);
        ctx.lineTo(9, -7);
        ctx.lineTo(9, 7);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        // Inner core
        ctx.beginPath();
        ctx.arc(0, 0, 10, 0, Math.PI * 2);
        ctx.fillStyle = hex;
        ctx.fill();

        if (pl) {
          ctx.fillStyle = '#f8fafc';
          ctx.font = '700 11px Cairo, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(isMe ? `${pl.name} (أنت)` : pl.name, 0, -27);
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

  const myBot = state.bots.find((b) => b.playerId === youId);
  const dashReady = myBot ? nowMs >= myBot.dashCooldownUntil && myBot.alive : false;
  const dashWait = myBot ? Math.max(0, (myBot.dashCooldownUntil - nowMs) / 1000).toFixed(1) : '0';
  const secondsLeft = Math.ceil(state.timeLeftMs / 1000);

  return (
    <div className="max-w-5xl mx-auto px-2.5 sm:px-6 py-2.5 sm:py-5 space-y-2.5 sm:space-y-4 pb-36 md:pb-24">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3 sm:p-5 flex flex-row items-center justify-between gap-3 sm:gap-4">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-sky-500/15 border border-sky-400/40 flex items-center justify-center text-sky-300 shrink-0">
            <Snowflake className="w-5 h-5 sm:w-6 sm:h-6" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-semibold text-sky-400 truncate">
              أرضية زلقة · اهرب من البرتقالي وادفع خصومك!
            </p>
            <h2 className="font-display text-base sm:text-2xl font-extrabold text-slate-50 truncate">
              سومو الجليد المتكسر
            </h2>
          </div>
        </div>

        <div className="text-center px-3 py-1.5 sm:px-4 sm:py-2 rounded-xl bg-slate-950 border border-slate-800 shrink-0">
          <p className="text-[10px] sm:text-[11px] text-slate-400">الوقت</p>
          <p className="font-mono-tabular text-lg sm:text-2xl font-bold text-slate-100">{secondsLeft}s</p>
        </div>
      </div>

      <div className="rounded-2xl overflow-hidden border-2 border-slate-800 bg-slate-950 w-full aspect-[20/13] max-h-[50dvh] max-w-[calc(50dvh*20/13)] md:max-h-none md:max-w-full touch-canvas-fit-20-13 mx-auto">
        <canvas
          ref={canvasRef}
          onContextMenu={(e) => e.preventDefault()}
          className="w-full h-full block touch-none select-none"
        />
      </div>

      <OnScreenControls
        showJoystick
        onMove={handleJoyMove}
        disabled={!myBot?.alive}
        accent="sky"
        label="تحريك لاعب السومو"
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
                ? 'bg-sky-400 text-slate-950 shadow-[0_4px_0_#0369a1] active:translate-y-0.5'
                : 'bg-slate-800 text-slate-500'
            }`}
          >
            <Zap className="w-5 h-5" />
            <span>{myBot?.alive ? (dashReady ? 'دفع' : `${dashWait}ث`) : 'سقط'}</span>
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
                ? 'bg-sky-400 text-slate-950 shadow-[0_4px_0_#0369a1] active:translate-y-0.5 active:shadow-none hover:bg-sky-300'
                : 'bg-slate-800 text-slate-500 cursor-not-allowed'
            }`}
          >
            <Zap className="w-4 h-4" />
            <span>{myBot?.alive ? (dashReady ? 'اندفاع الدفع' : `شحن ${dashWait}ث`) : 'سقطت!'}</span>
          </button>

          <TouchJoystick
            onMove={handleJoyMove}
            disabled={!myBot?.alive}
            accent="sky"
            label="تحريك لاعب السومو"
          />
        </div>

        <div className="md:col-span-6 grid grid-cols-3 sm:grid-cols-5 gap-2 sm:gap-2.5">
          {players.map((p) => {
            const theme = PLAYER_COLOR_MAP[p.color];
            const bot = state.bots.find((b) => b.playerId === p.id);
            const pts = state.scores[p.id] ?? 0;
            return (
              <div
                key={p.id}
                className={`p-3 rounded-xl border flex flex-col items-center text-center gap-1 ${
                  !bot?.alive
                    ? 'bg-slate-950/60 border-slate-800 opacity-55'
                    : p.id === youId
                    ? 'bg-slate-900 border-sky-400/60'
                    : 'bg-slate-900/70 border-slate-800'
                }`}
              >
                <PlayerAvatar avatar={p.avatar} color={p.color} size="sm" isBot={p.isBot} />
                <p className="text-xs font-semibold text-slate-200 truncate w-full">{p.name}</p>
                <p className={`font-mono-tabular text-sm font-extrabold ${theme.text}`}>{pts}</p>
                <p className="text-[10px] text-slate-400">{bot?.alive ? 'صامد' : 'سقط'}</p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
