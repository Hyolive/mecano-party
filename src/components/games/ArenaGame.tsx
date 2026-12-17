import { useEffect, useRef } from 'react';
import { Cog, Navigation } from 'lucide-react';
import type { ArenaState, ClientMessage, Player } from '../../shared/types';
import { PLAYER_COLOR_MAP } from '../../utils/playerTheme';
import { PlayerAvatar } from '../PlayerAvatar';
import { TouchJoystick } from '../TouchJoystick';
import { OnScreenControls } from '../OnScreenControls';
import { soundFX } from '../../utils/sound';
import { createMoveInputDispatcher, syncCanvasSize } from '../../utils/canvasTouch';

interface ArenaGameProps {
  state: ArenaState;
  players: Player[];
  youId: string;
  send: (msg: ClientMessage) => void;
}

const WORLD_W = 800;
const WORLD_H = 520;
const ARENA_CX = 400;
const ARENA_CY = 260;
const ARENA_R = 232;

const HEX_BY_COLOR: Record<Player['color'], string> = {
  amber: '#f59e0b',
  emerald: '#10b981',
  sky: '#38bdf8',
  rose: '#f43f5e',
  violet: '#a78bfa',
};

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
}

export function ArenaGame({ state, players, youId, send }: ArenaGameProps) {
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
    Map<string, { x: number; y: number; angle: number; vx: number; vy: number }>
  >(new Map());
  const smoothSawsRef = useRef<{ x: number; y: number }[]>([
    { x: ARENA_CX + 112, y: ARENA_CY },
    { x: ARENA_CX - 112, y: ARENA_CY },
  ]);
  const sparksRef = useRef<Spark[]>([]);

  const prevScoreRef = useRef<number>(state.scores[youId] ?? 0);
  const prevHitUntilRef = useRef<number>(0);

  const keysRef = useRef<Set<string>>(new Set());
  const joyRef = useRef({ dx: 0, dy: 0 });
  const lastInputSentRef = useRef({ dx: 0, dy: 0 });

  // Sound & spark feedback on score changes / sawblade hits
  useEffect(() => {
    const myScore = state.scores[youId] ?? 0;
    const myBot = state.bots.find((b) => b.playerId === youId);
    if (myScore > prevScoreRef.current) {
      soundFX.playCoin();
      if (myBot) {
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          sparksRef.current.push({
            x: myBot.x,
            y: myBot.y,
            vx: Math.cos(a) * (2 + Math.random() * 2.5),
            vy: Math.sin(a) * (2 + Math.random() * 2.5),
            life: 0,
            maxLife: 22,
            color: '#fbbf24',
          });
        }
      }
    }
    prevScoreRef.current = myScore;

    if (myBot && myBot.hitFlashUntil > prevHitUntilRef.current) {
      prevHitUntilRef.current = myBot.hitFlashUntil;
      soundFX.playZap();
      for (let i = 0; i < 16; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 2.5 + Math.random() * 4;
        sparksRef.current.push({
          x: myBot.x,
          y: myBot.y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          life: 0,
          maxLife: 26,
          color: '#fb7185',
        });
      }
    }
  }, [state.scores, state.bots, youId]);

  // Keyboard movement (WASD / Arrow keys)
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
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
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

  // 60fps Canvas Render Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const startPerf = performance.now();

    const drawGear = (x: number, y: number, r: number, rot: number, fill: string, stroke: string) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.fillStyle = fill;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2;
      ctx.beginPath();
      const teeth = 8;
      for (let i = 0; i < teeth * 2; i++) {
        const a = (i / (teeth * 2)) * Math.PI * 2;
        const rad = i % 2 === 0 ? r : r * 0.72;
        if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
        else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2);
      ctx.fillStyle = '#0f172a';
      ctx.fill();
      ctx.restore();
    };

    const draw = (nowPerf: number) => {
      const t = (nowPerf - startPerf) / 1000;
      const nowEpoch = Date.now();
      const dpr = syncCanvasSize(canvas, WORLD_W, WORLD_H);

      ctx.save();
      ctx.scale(dpr, dpr);

      const st = stateRef.current;

      // 1. Industrial Pit Background
      ctx.fillStyle = '#020617';
      ctx.fillRect(0, 0, WORLD_W, WORLD_H);

      // Circular Arena Plate
      ctx.save();
      ctx.beginPath();
      ctx.arc(ARENA_CX, ARENA_CY, ARENA_R, 0, Math.PI * 2);
      const floorGrad = ctx.createRadialGradient(ARENA_CX, ARENA_CY, 20, ARENA_CX, ARENA_CY, ARENA_R);
      floorGrad.addColorStop(0, '#1e293b');
      floorGrad.addColorStop(0.75, '#0f172a');
      floorGrad.addColorStop(1, '#090d16');
      ctx.fillStyle = floorGrad;
      ctx.fill();
      ctx.clip();

      // Grid lines on arena plate
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
      ctx.lineWidth = 1;
      for (let gx = ARENA_CX - ARENA_R; gx <= ARENA_CX + ARENA_R; gx += 40) {
        ctx.beginPath();
        ctx.moveTo(gx, ARENA_CY - ARENA_R);
        ctx.lineTo(gx, ARENA_CY + ARENA_R);
        ctx.stroke();
      }
      for (let gy = ARENA_CY - ARENA_R; gy <= ARENA_CY + ARENA_R; gy += 40) {
        ctx.beginPath();
        ctx.moveTo(ARENA_CX - ARENA_R, gy);
        ctx.lineTo(ARENA_CX + ARENA_R, gy);
        ctx.stroke();
      }

      // Orbit track ring for sawblades
      ctx.beginPath();
      ctx.arc(ARENA_CX, ARENA_CY, 112, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.18)';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 8]);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.restore();

      // Hazard border ring
      ctx.beginPath();
      ctx.arc(ARENA_CX, ARENA_CY, ARENA_R, 0, Math.PI * 2);
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 6;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(ARENA_CX, ARENA_CY, ARENA_R + 6, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.25)';
      ctx.lineWidth = 4;
      ctx.stroke();

      // 2. Golden Gear Pickups
      for (const g of st.gears) {
        const pulse = 1 + Math.sin(t * 5 + g.id) * 0.08;
        ctx.save();
        ctx.beginPath();
        ctx.arc(g.x, g.y, 19 * pulse, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(251, 191, 36, 0.14)';
        ctx.fill();
        ctx.restore();
        drawGear(g.x, g.y, 14 * pulse, t * 2.2 + g.id, '#fbbf24', '#fef3c7');
      }

      // 3. Orbiting Sawblades
      st.saws.forEach((saw, idx) => {
        const sm = smoothSawsRef.current[idx] ?? { x: saw.x, y: saw.y };
        sm.x += (saw.x - sm.x) * 0.4;
        sm.y += (saw.y - sm.y) * 0.4;
        smoothSawsRef.current[idx] = sm;

        ctx.save();
        ctx.translate(sm.x, sm.y);

        // Red hazard aura
        ctx.beginPath();
        ctx.arc(0, 0, saw.radius + 7, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(244, 63, 94, 0.18)';
        ctx.fill();

        // Spinning saw teeth
        ctx.rotate(t * 9 * (idx % 2 === 0 ? 1 : -1));
        ctx.fillStyle = '#e2e8f0';
        ctx.strokeStyle = '#f43f5e';
        ctx.lineWidth = 2;
        const teeth = 12;
        ctx.beginPath();
        for (let i = 0; i < teeth * 2; i++) {
          const a = (i / (teeth * 2)) * Math.PI * 2;
          const r = i % 2 === 0 ? saw.radius : saw.radius * 0.72;
          if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(0, 0, 8, 0, Math.PI * 2);
        ctx.fillStyle = '#e11d48';
        ctx.fill();
        ctx.restore();
      });

      // 4. Motorized Player Bots
      for (const bot of st.bots) {
        let sm = smoothBotsRef.current.get(bot.playerId);
        if (!sm) {
          sm = { x: bot.x, y: bot.y, angle: bot.angle, vx: bot.vx, vy: bot.vy };
          smoothBotsRef.current.set(bot.playerId, sm);
        } else {
          sm.x += (bot.x - sm.x) * 0.42;
          sm.y += (bot.y - sm.y) * 0.42;
          const diff = Math.atan2(Math.sin(bot.angle - sm.angle), Math.cos(bot.angle - sm.angle));
          sm.angle += diff * 0.35;
          sm.vx = bot.vx;
          sm.vy = bot.vy;
        }

        const pl = playersRef.current.find((p) => p.id === bot.playerId);
        const baseHex = pl ? HEX_BY_COLOR[pl.color] : '#94a3b8';
        const isMe = bot.playerId === youIdRef.current;
        const hitFlash = nowEpoch < bot.hitFlashUntil;
        const speed = Math.hypot(sm.vx, sm.vy);

        ctx.save();
        ctx.translate(sm.x, sm.y);

        // Motion thruster streak
        if (speed > 1.2) {
          ctx.save();
          ctx.rotate(sm.angle);
          const thrustGrad = ctx.createLinearGradient(-16, 0, -34, 0);
          thrustGrad.addColorStop(0, baseHex);
          thrustGrad.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = thrustGrad;
          ctx.beginPath();
          ctx.moveTo(-14, -7);
          ctx.lineTo(-34 - speed * 1.5, 0);
          ctx.lineTo(-14, 7);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }

        // Outer bumper ring
        ctx.beginPath();
        ctx.arc(0, 0, 22, 0, Math.PI * 2);
        ctx.fillStyle = hitFlash ? '#f43f5e' : '#0f172a';
        ctx.fill();
        ctx.lineWidth = isMe ? 4.5 : 3;
        ctx.strokeStyle = hitFlash ? '#fecdd3' : baseHex;
        ctx.stroke();

        // Directional nose indicator
        ctx.save();
        ctx.rotate(sm.angle);
        ctx.fillStyle = baseHex;
        ctx.beginPath();
        ctx.moveTo(21, 0);
        ctx.lineTo(11, -7);
        ctx.lineTo(11, 7);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        // Center core & player tag
        ctx.beginPath();
        ctx.arc(0, 0, 12, 0, Math.PI * 2);
        ctx.fillStyle = baseHex;
        ctx.fill();

        if (pl) {
          ctx.fillStyle = '#f8fafc';
          ctx.font = '700 11px Cairo, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(isMe ? `${pl.name} (أنت)` : pl.name, 0, -29);
        }

        ctx.restore();
      }

      // 5. Sparks
      for (let i = sparksRef.current.length - 1; i >= 0; i--) {
        const sp = sparksRef.current[i];
        sp.x += sp.vx;
        sp.y += sp.vy;
        sp.vx *= 0.92;
        sp.vy *= 0.92;
        sp.life += 1;
        if (sp.life >= sp.maxLife) {
          sparksRef.current.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = 1 - sp.life / sp.maxLife;
        ctx.fillStyle = sp.color;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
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

  const secondsLeft = Math.ceil(state.timeLeftMs / 1000);

  return (
    <div className="max-w-5xl mx-auto px-2.5 sm:px-6 py-2.5 sm:py-5 space-y-2.5 sm:space-y-4 pb-36 md:pb-24">
      {/* Header */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3 sm:p-5 flex flex-row items-center justify-between gap-3 sm:gap-4">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-amber-400/15 border border-amber-400/40 flex items-center justify-center text-amber-300 shrink-0">
            <Cog className="w-5 h-5 sm:w-6 sm:h-6" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-semibold text-amber-400 truncate">
              فيزياء تصادمية · تروس (+20) ومناشير (-15)
            </p>
            <h2 className="font-display text-base sm:text-2xl font-extrabold text-slate-50 truncate">
              حلبة التروس التصادمية
            </h2>
          </div>
        </div>

        <div className="text-center px-3 py-1.5 sm:px-4 sm:py-2 rounded-xl bg-slate-950 border border-slate-800 shrink-0">
          <p className="text-[10px] sm:text-[11px] text-slate-400">الوقت</p>
          <p className="font-mono-tabular text-lg sm:text-2xl font-bold text-slate-100">{secondsLeft}s</p>
        </div>
      </div>

      {/* 60fps Arena Canvas */}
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
        accent="amber"
        label="تحريك المركبة"
      />

      {/* Virtual Joystick + Live Standings */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 sm:gap-4 items-center">
        <div className="hidden md:flex desktop-controls-card md:col-span-5 bg-slate-900 border border-slate-800 rounded-2xl p-3 sm:p-4 items-center justify-between gap-3 sm:gap-4">
          <div>
            <p className="font-display font-bold text-sm text-slate-100 flex items-center gap-1.5">
              <Navigation className="w-4 h-4 text-amber-400" />
              <span>التحكم بالمركبة</span>
            </p>
            <p className="text-xs text-slate-400 mt-1">
              اسحب العصا للدفع والتصادم بقوة.
            </p>
          </div>
          <TouchJoystick onMove={handleJoyMove} accent="amber" label="تحريك المركبة" />
        </div>

        <div className="md:col-span-7 grid grid-cols-3 sm:grid-cols-5 gap-2 sm:gap-2.5">
          {players.map((p) => {
            const theme = PLAYER_COLOR_MAP[p.color];
            const pts = state.scores[p.id] ?? 0;
            return (
              <div
                key={p.id}
                className={`p-3 rounded-xl border flex flex-col items-center text-center gap-1.5 ${
                  p.id === youId
                    ? 'bg-slate-900 border-amber-400/60'
                    : 'bg-slate-900/70 border-slate-800'
                }`}
              >
                <PlayerAvatar avatar={p.avatar} color={p.color} size="sm" isBot={p.isBot} />
                <p className="text-xs font-semibold text-slate-200 truncate w-full">
                  {p.name}
                  {p.id === youId ? ' (أنت)' : ''}
                </p>
                <p className={`font-mono-tabular text-base font-extrabold ${theme.text}`}>
                  {pts}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
