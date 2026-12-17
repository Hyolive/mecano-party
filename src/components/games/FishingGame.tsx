import React, { useEffect, useRef } from 'react';
import { Anchor, Crosshair, Fish, ShieldAlert } from 'lucide-react';
import type { ClientMessage, FishingState, Player } from '../../shared/types';
import { PLAYER_COLOR_MAP } from '../../utils/playerTheme';
import { PlayerAvatar } from '../PlayerAvatar';
import { TouchJoystick } from '../TouchJoystick';
import { OnScreenControls } from '../OnScreenControls';
import { soundFX } from '../../utils/sound';
import { syncCanvasSize } from '../../utils/canvasTouch';

interface FishingGameProps {
  state: FishingState;
  players: Player[];
  youId: string;
  send: (msg: ClientMessage) => void;
}

const WORLD_W = 800;
const WORLD_H = 480;

const FISH_PALETTES = [
  { body: '#f59e0b', fin: '#b45309', belly: '#fde68a' },
  { body: '#10b981', fin: '#047857', belly: '#a7f3d0' },
  { body: '#38bdf8', fin: '#0369a1', belly: '#bae6fd' },
  { body: '#fb7185', fin: '#be123c', belly: '#fecdd3' },
];

interface Ripple {
  x: number;
  y: number;
  age: number;
  maxAge: number;
  color: string;
}

interface Bubble {
  x: number;
  y: number;
  r: number;
  speed: number;
  wobble: number;
}

export function FishingGame({ state, players, youId, send }: FishingGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  const isFisher = state.fisherId === youId;
  const isFisherRef = useRef(isFisher);
  isFisherRef.current = isFisher;

  const youIdRef = useRef(youId);
  youIdRef.current = youId;

  const sendRef = useRef(send);
  sendRef.current = send;

  // Smoothed display positions for 60fps canvas interpolation
  const smoothFishesRef = useRef<
    Map<string, { x: number; y: number; angle: number; speed: number }>
  >(new Map());
  const smoothAimRef = useRef({ x: 400, y: 240 });
  const ripplesRef = useRef<Ripple[]>([]);
  const bubblesRef = useRef<Bubble[]>(
    Array.from({ length: 24 }, () => ({
      x: Math.random() * WORLD_W,
      y: Math.random() * WORLD_H,
      r: 1.5 + Math.random() * 3.5,
      speed: 0.35 + Math.random() * 0.55,
      wobble: Math.random() * Math.PI * 2,
    }))
  );

  const lastCastIdRef = useRef<number>(0);
  const lastAimSentAtRef = useRef<number>(0);
  const lastInputSentRef = useRef({ dx: 0, dy: 0 });
  const keysRef = useRef<Set<string>>(new Set());
  const joyRef = useRef({ dx: 0, dy: 0 });
  const touchAimRef = useRef<{ active: boolean; pointerId: number | null }>({
    active: false,
    pointerId: null,
  });
  const touchSwimRef = useRef<{
    active: boolean;
    pointerId: number | null;
    originX: number;
    originY: number;
    worldOriginX: number;
    worldOriginY: number;
    nx: number;
    ny: number;
  }>({
    active: false,
    pointerId: null,
    originX: 0,
    originY: 0,
    worldOriginX: 0,
    worldOriginY: 0,
    nx: 0,
    ny: 0,
  });

  // Trigger splash ripples & sound when a cast resolves
  useEffect(() => {
    if (!state.lastCast || state.lastCast.castId === lastCastIdRef.current) return;
    lastCastIdRef.current = state.lastCast.castId;
    const { x, y, outcome } = state.lastCast;
    const color =
      outcome === 'PLAYER' ? '#34d399' : outcome === 'NPC' ? '#fbbf24' : '#38bdf8';

    ripplesRef.current.push(
      { x, y, age: 0, maxAge: 42, color },
      { x, y, age: -8, maxAge: 48, color: '#e0f2fe' }
    );

    if (outcome === 'PLAYER') {
      soundFX.playSuccess();
    } else if (outcome === 'NPC') {
      soundFX.playWarn();
    } else {
      soundFX.playSplash();
    }
  }, [state.lastCast]);

  // Reset smoothed map & input state on new turn or role switch
  useEffect(() => {
    smoothFishesRef.current.clear();
    ripplesRef.current = [];
    touchAimRef.current = { active: false, pointerId: null };
    touchSwimRef.current = {
      active: false,
      pointerId: null,
      originX: 0,
      originY: 0,
      worldOriginX: 0,
      worldOriginY: 0,
      nx: 0,
      ny: 0,
    };
    joyRef.current = { dx: 0, dy: 0 };
    lastInputSentRef.current = { dx: 0, dy: 0 };
  }, [state.turnIndex, isFisher]);

  // Keyboard controls for swimming fish
  useEffect(() => {
    const computeAndSend = () => {
      if (isFisherRef.current) return;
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
    const startTime = performance.now();

    const draw = (nowPerf: number) => {
      const t = (nowPerf - startTime) / 1000;
      const dpr = syncCanvasSize(canvas, WORLD_W, WORLD_H);

      ctx.save();
      ctx.scale(dpr, dpr);

      const st = stateRef.current;

      // 1. Deep pond gradient water
      const waterGrad = ctx.createLinearGradient(0, 0, 0, WORLD_H);
      waterGrad.addColorStop(0, '#0b3b54');
      waterGrad.addColorStop(0.55, '#072638');
      waterGrad.addColorStop(1, '#041622');
      ctx.fillStyle = waterGrad;
      ctx.fillRect(0, 0, WORLD_W, WORLD_H);

      // 2. Animated underwater caustic light shafts
      ctx.save();
      for (let i = 0; i < 6; i++) {
        const shift = Math.sin(t * 0.7 + i * 1.4) * 28;
        const xBase = 80 + i * 130 + shift;
        const beamGrad = ctx.createLinearGradient(xBase, 0, xBase + 40, WORLD_H);
        beamGrad.addColorStop(0, 'rgba(125, 211, 252, 0.10)');
        beamGrad.addColorStop(1, 'rgba(125, 211, 252, 0)');
        ctx.fillStyle = beamGrad;
        ctx.beginPath();
        ctx.moveTo(xBase - 18, 0);
        ctx.lineTo(xBase + 34, 0);
        ctx.lineTo(xBase + 105, WORLD_H);
        ctx.lineTo(xBase + 12, WORLD_H);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // 3. Seabed sand & swaying kelp
      ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
      ctx.fillRect(0, WORLD_H - 36, WORLD_W, 36);
      for (let k = 0; k < 14; k++) {
        const kx = 35 + k * 56;
        const kh = 28 + (k % 3) * 14;
        const sway = Math.sin(t * 1.8 + k * 0.9) * 8;
        ctx.strokeStyle = k % 2 === 0 ? 'rgba(16, 185, 129, 0.35)' : 'rgba(20, 184, 166, 0.28)';
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(kx, WORLD_H);
        ctx.quadraticCurveTo(kx + sway * 0.6, WORLD_H - kh * 0.55, kx + sway, WORLD_H - kh);
        ctx.stroke();
      }

      // 4. Rising ambient bubbles
      for (const b of bubblesRef.current) {
        b.y -= b.speed;
        b.x += Math.sin(t * 2 + b.wobble) * 0.25;
        if (b.y < -10) {
          b.y = WORLD_H + 8;
          b.x = Math.random() * WORLD_W;
        }
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.28)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // 5. Swim boundary subtle frame
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.18)';
      ctx.lineWidth = 2;
      ctx.strokeRect(24, 28, WORLD_W - 48, WORLD_H - 56);

      // 6. Interpolate and render uncaught fish
      for (const f of st.fishes) {
        if (f.caught) continue;

        let sm = smoothFishesRef.current.get(f.id);
        if (!sm) {
          sm = { x: f.x, y: f.y, angle: f.angle, speed: Math.hypot(f.vx, f.vy) };
          smoothFishesRef.current.set(f.id, sm);
        } else {
          sm.x += (f.x - sm.x) * 0.34;
          sm.y += (f.y - sm.y) * 0.34;
          const aDiff = Math.atan2(Math.sin(f.angle - sm.angle), Math.cos(f.angle - sm.angle));
          sm.angle += aDiff * 0.3;
          const targetSpd = Math.hypot(f.vx, f.vy);
          sm.speed += (targetSpd - sm.speed) * 0.25;
        }

        const isMe = f.playerId === youIdRef.current;
        const pal = FISH_PALETTES[f.variant % FISH_PALETTES.length];
        const tailWag = Math.sin(t * (7 + sm.speed * 2.5) + (f.variant * 1.3)) * 0.42;

        ctx.save();
        ctx.translate(sm.x, sm.y);

        // Subtle marker ONLY visible to the player controlling this fish
        if (isMe) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(0, 0, 27 + Math.sin(t * 4) * 2, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
          ctx.lineWidth = 2;
          ctx.setLineDash([5, 4]);
          ctx.stroke();
          ctx.restore();

          ctx.fillStyle = '#fde68a';
          ctx.font = '700 11px Cairo, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('أنت', 0, -32);
        }

        ctx.rotate(sm.angle);

        // Soft shadow
        ctx.fillStyle = 'rgba(2, 6, 23, 0.32)';
        ctx.beginPath();
        ctx.ellipse(-2, 6, 17, 8, 0, 0, Math.PI * 2);
        ctx.fill();

        // Wagging tail fin
        ctx.save();
        ctx.translate(-14, 0);
        ctx.rotate(tailWag);
        ctx.fillStyle = pal.fin;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-13, -9);
        ctx.lineTo(-10, 0);
        ctx.lineTo(-13, 9);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        // Side fins
        ctx.fillStyle = pal.fin;
        ctx.beginPath();
        ctx.ellipse(-1, -9, 6, 3.2, -0.45, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(-1, 9, 6, 3.2, 0.45, 0, Math.PI * 2);
        ctx.fill();

        // Streamlined body
        ctx.fillStyle = pal.body;
        ctx.beginPath();
        ctx.ellipse(0, 0, 17, 9.5, 0, 0, Math.PI * 2);
        ctx.fill();

        // Belly highlight
        ctx.fillStyle = pal.belly;
        ctx.globalAlpha = 0.65;
        ctx.beginPath();
        ctx.ellipse(2, 2.5, 11, 4.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;

        // Eye
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(9, -3, 3.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(10.1, -3, 1.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      }

      // 7. Cast splash ripples
      for (let i = ripplesRef.current.length - 1; i >= 0; i--) {
        const rp = ripplesRef.current[i];
        rp.age += 1;
        if (rp.age >= rp.maxAge) {
          ripplesRef.current.splice(i, 1);
          continue;
        }
        if (rp.age < 0) continue;
        const prog = rp.age / rp.maxAge;
        const rad = 10 + prog * 54;
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rad, 0, Math.PI * 2);
        ctx.strokeStyle = rp.color;
        ctx.globalAlpha = 1 - prog;
        ctx.lineWidth = 3 * (1 - prog) + 0.5;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // 8. Fisher aiming hook & fishing line
      if (!touchAimRef.current.active) {
        smoothAimRef.current.x += (st.aimX - smoothAimRef.current.x) * 0.35;
        smoothAimRef.current.y += (st.aimY - smoothAimRef.current.y) * 0.35;
      }
      const ax = smoothAimRef.current.x;
      const ay = smoothAimRef.current.y;

      // Fishing line from top edge
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(WORLD_W / 2, 0);
      ctx.quadraticCurveTo((WORLD_W / 2 + ax) / 2, ay * 0.45, ax, ay);
      ctx.stroke();

      // Catch zone ring
      ctx.beginPath();
      ctx.arc(ax, ay, 44, 0, Math.PI * 2);
      ctx.strokeStyle = isFisherRef.current ? 'rgba(244, 63, 94, 0.85)' : 'rgba(248, 113, 113, 0.38)';
      ctx.lineWidth = touchAimRef.current.active ? 2.5 : 2;
      ctx.setLineDash([7, 5]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Crisp aiming crosshair ticks for fisher (helps visibility under a finger on mobile)
      if (isFisherRef.current) {
        ctx.strokeStyle = 'rgba(244, 63, 94, 0.7)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(ax - 52, ay);
        ctx.lineTo(ax - 36, ay);
        ctx.moveTo(ax + 36, ay);
        ctx.lineTo(ax + 52, ay);
        ctx.moveTo(ax, ay - 52);
        ctx.lineTo(ax, ay - 36);
        ctx.moveTo(ax, ay + 36);
        ctx.lineTo(ax, ay + 52);
        ctx.stroke();
      }

      // Bobber / Hook center
      ctx.beginPath();
      ctx.arc(ax, ay, 7, 0, Math.PI * 2);
      ctx.fillStyle = '#f43f5e';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(ax, ay, 7, Math.PI, Math.PI * 2);
      ctx.fillStyle = '#f8fafc';
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(ax, ay, 7, 0, Math.PI * 2);
      ctx.stroke();

      // 9. Virtual touch-drag indicator when swimming directly on pond
      if (touchSwimRef.current.active && !isFisherRef.current) {
        const sw = touchSwimRef.current;
        ctx.save();
        ctx.beginPath();
        ctx.arc(sw.worldOriginX, sw.worldOriginY, 28, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.55)';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(sw.worldOriginX + sw.nx * 20, sw.worldOriginY + sw.ny * 20, 10, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(52, 211, 153, 0.75)';
        ctx.fill();
        ctx.restore();
      }

      ctx.restore();
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const toWorldCoords = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 400, y: 240 };
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return { x: 400, y: 240 };
    const x = ((clientX - rect.left) / rect.width) * WORLD_W;
    const y = ((clientY - rect.top) / rect.height) * WORLD_H;
    return {
      x: Math.max(40, Math.min(WORLD_W - 40, x)),
      y: Math.max(40, Math.min(WORLD_H - 40, y)),
    };
  };

  const sendMoveInput = (dx: number, dy: number) => {
    const isStop = dx === 0 && dy === 0;
    if (
      isStop &&
      (lastInputSentRef.current.dx !== 0 || lastInputSentRef.current.dy !== 0)
    ) {
      lastInputSentRef.current = { dx: 0, dy: 0 };
      send({ type: 'game:moveInput', dx: 0, dy: 0 });
      return;
    }
    if (
      Math.abs(dx - lastInputSentRef.current.dx) > 0.02 ||
      Math.abs(dy - lastInputSentRef.current.dy) > 0.02
    ) {
      lastInputSentRef.current = { dx, dy };
      send({ type: 'game:moveInput', dx, dy });
    }
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    if (isFisher) {
      if (state.attemptsLeft <= 0) return;
      const { x, y } = toWorldCoords(e.clientX, e.clientY);
      smoothAimRef.current = { x, y };
      if (e.pointerType === 'mouse') {
        send({ type: 'game:fishingAim', x, y });
        send({ type: 'game:fishingCast', x, y });
        return;
      }
      touchAimRef.current = { active: true, pointerId: e.pointerId };
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore pointer capture errors on synthetic events
      }
      send({ type: 'game:fishingAim', x, y });
      return;
    }

    if (myFish?.caught) return;
    const { x, y } = toWorldCoords(e.clientX, e.clientY);
    touchSwimRef.current = {
      active: true,
      pointerId: e.pointerId,
      originX: e.clientX,
      originY: e.clientY,
      worldOriginX: x,
      worldOriginY: y,
      nx: 0,
      ny: 0,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore pointer capture errors on synthetic events
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (isFisher) {
      const isTouchAim =
        touchAimRef.current.active && touchAimRef.current.pointerId === e.pointerId;
      if (e.pointerType !== 'mouse' && !isTouchAim) return;
      const { x, y } = toWorldCoords(e.clientX, e.clientY);
      if (isTouchAim) {
        smoothAimRef.current = { x, y };
      }
      const now = performance.now();
      if (now - lastAimSentAtRef.current < 45) return;
      lastAimSentAtRef.current = now;
      send({ type: 'game:fishingAim', x, y });
      return;
    }

    if (touchSwimRef.current.active && touchSwimRef.current.pointerId === e.pointerId) {
      const rawX = e.clientX - touchSwimRef.current.originX;
      const rawY = e.clientY - touchSwimRef.current.originY;
      const dist = Math.hypot(rawX, rawY);
      const maxDrag = 36;
      if (dist < 4) {
        touchSwimRef.current.nx = 0;
        touchSwimRef.current.ny = 0;
        joyRef.current = { dx: 0, dy: 0 };
        sendMoveInput(0, 0);
        return;
      }
      const clamped = Math.min(maxDrag, dist);
      const nx = (rawX / dist) * (clamped / maxDrag);
      const ny = (rawY / dist) * (clamped / maxDrag);
      touchSwimRef.current.nx = nx;
      touchSwimRef.current.ny = ny;
      joyRef.current = { dx: nx, dy: ny };
      sendMoveInput(nx, ny);
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (
      isFisher &&
      touchAimRef.current.active &&
      touchAimRef.current.pointerId === e.pointerId
    ) {
      touchAimRef.current = { active: false, pointerId: null };
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }
      if (state.attemptsLeft <= 0) return;
      const { x, y } = toWorldCoords(e.clientX, e.clientY);
      smoothAimRef.current = { x, y };
      send({ type: 'game:fishingAim', x, y });
      send({ type: 'game:fishingCast', x, y });
      return;
    }

    if (touchSwimRef.current.active && touchSwimRef.current.pointerId === e.pointerId) {
      touchSwimRef.current = {
        active: false,
        pointerId: null,
        originX: 0,
        originY: 0,
        worldOriginX: 0,
        worldOriginY: 0,
        nx: 0,
        ny: 0,
      };
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }
      joyRef.current = { dx: 0, dy: 0 };
      sendMoveInput(0, 0);
    }
  };

  const handleCanvasPointerCancel = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (touchAimRef.current.pointerId === e.pointerId) {
      touchAimRef.current = { active: false, pointerId: null };
    }
    if (touchSwimRef.current.pointerId === e.pointerId) {
      touchSwimRef.current = {
        active: false,
        pointerId: null,
        originX: 0,
        originY: 0,
        worldOriginX: 0,
        worldOriginY: 0,
        nx: 0,
        ny: 0,
      };
      joyRef.current = { dx: 0, dy: 0 };
      sendMoveInput(0, 0);
    }
  };

  const handleJoyMove = (nx: number, ny: number) => {
    if (isFisher) return;
    joyRef.current = { dx: nx, dy: ny };
    sendMoveInput(nx, ny);
  };

  const fisher = players.find((p) => p.id === state.fisherId);
  const myFish = state.fishes.find((f) => f.playerId === youId);
  const secondsLeft = Math.ceil(state.timeLeftMs / 1000);

  return (
    <div className="max-w-5xl mx-auto px-2.5 sm:px-6 py-2 sm:py-5 space-y-2 sm:space-y-4 pb-36 md:pb-24">
      {/* Top Role & Attempts Header */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-2.5 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          {fisher && (
            <PlayerAvatar avatar={fisher.avatar} color={fisher.color} size="sm" isBot={fisher.isBot} />
          )}
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-semibold text-amber-400">
              الدور <span className="font-mono-tabular">{state.turnIndex + 1}</span> من{' '}
              <span className="font-mono-tabular">{state.totalTurns}</span> ·{' '}
              {isFisher ? 'أنت الصياد الآن!' : myFish?.caught ? 'تم اصطيادك!' : 'أنت سمكة متنكرة!'}
            </p>
            <h2 className="font-display text-sm sm:text-xl font-extrabold text-slate-50 leading-snug">
              {isFisher
                ? 'المس أو اسحب للتصويب ثم ارفع إصبعك للرمي (+50 نقطة)'
                : myFish?.caught
                ? 'انتظر انتهاء دور الصياد…'
                : `${fisher?.name ?? 'الصياد'} يراقب البركة — اندمج مع أسماك الـ NPC!`}
            </h2>
          </div>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-2 sm:gap-4 shrink-0">
          {/* 5 Hook Attempts */}
          <div className="px-2.5 py-1 sm:px-3.5 sm:py-2 rounded-xl bg-slate-950 border border-slate-800 flex sm:block items-center gap-2">
            <p className="text-[10px] sm:text-[11px] text-slate-400 sm:mb-1">محاولات الصياد</p>
            <div dir="ltr" className="flex items-center gap-1 sm:gap-1.5">
              {Array.from({ length: 5 }).map((_, i) => (
                <Anchor
                  key={i}
                  className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${
                    i < state.attemptsLeft ? 'text-rose-400' : 'text-slate-700'
                  }`}
                />
              ))}
            </div>
          </div>

          <div className="text-center px-2.5 py-1 sm:px-3.5 sm:py-2 rounded-xl bg-slate-950 border border-slate-800 flex sm:block items-center gap-1.5">
            <p className="text-[10px] sm:text-[11px] text-slate-400">الوقت</p>
            <p className="font-mono-tabular text-base sm:text-xl font-bold text-slate-100">{secondsLeft}s</p>
          </div>
        </div>
      </div>

      {/* Pond Canvas Engine */}
      <div className="relative rounded-2xl overflow-hidden border-2 border-slate-800 bg-slate-950 w-full aspect-[5/3] max-h-[50dvh] max-w-[calc(50dvh*5/3)] md:max-h-none md:max-w-full touch-canvas-fit mx-auto">
        <canvas
          ref={canvasRef}
          onContextMenu={(e) => e.preventDefault()}
          onPointerDown={handleCanvasPointerDown}
          onPointerMove={handleCanvasPointerMove}
          onPointerUp={handleCanvasPointerUp}
          onPointerCancel={handleCanvasPointerCancel}
          className={`w-full h-full block touch-none select-none ${
            isFisher ? 'cursor-crosshair' : 'cursor-default'
          }`}
        />

        {/* Last Cast Outcome Banner */}
        {state.lastCast && (
          <div
            className={`absolute top-2.5 left-1/2 -translate-x-1/2 px-3 sm:px-4 py-1 sm:py-2 rounded-xl border text-[11px] sm:text-sm font-bold pointer-events-none whitespace-nowrap ${
              state.lastCast.outcome === 'PLAYER'
                ? 'bg-emerald-950/90 border-emerald-400 text-emerald-200'
                : state.lastCast.outcome === 'NPC'
                ? 'bg-amber-950/90 border-amber-400 text-amber-200'
                : 'bg-slate-950/90 border-slate-600 text-slate-200'
            }`}
          >
            {state.lastCast.outcome === 'PLAYER'
              ? `صيد موفق! اصطاد ${state.lastCast.caughtName} (+50 نقطة)`
              : state.lastCast.outcome === 'NPC'
              ? 'إنها سمكة آلية (NPC) — 0 نقاط!'
              : 'ضربة في الماء بدون سمك!'}
          </div>
        )}
      </div>

      <OnScreenControls
        showJoystick={!isFisher && !myFish?.caught}
        onMove={handleJoyMove}
        accent="emerald"
        label="تحريك السمكة"
      />

      {/* Controls + Live Scores */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 sm:gap-4 items-center">
        <div className="hidden md:flex desktop-controls-card md:col-span-5 bg-slate-900 border border-slate-800 rounded-2xl p-3 sm:p-4 items-center justify-between gap-3 sm:gap-4">
          {isFisher ? (
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-rose-500/15 border border-rose-400/40 flex items-center justify-center text-rose-300 shrink-0">
                <Crosshair className="w-6 h-6" />
              </div>
              <div>
                <p className="font-display font-bold text-sm text-slate-100">أنت الصياد</p>
                <p className="text-xs text-slate-400">
                  راقب حركة الأسماك التي تغيّر مسارها بشكل مريب واضغط عليها لرمي السنارة!
                </p>
              </div>
            </div>
          ) : myFish?.caught ? (
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-rose-500/15 border border-rose-400/40 flex items-center justify-center text-rose-300 shrink-0">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <div>
                <p className="font-display font-bold text-sm text-rose-200">وقعت في السنارة!</p>
                <p className="text-xs text-slate-400">
                  تبقى من الدور {secondsLeft} ثانية، وبعدها تتبادلون الأدوار.
                </p>
              </div>
            </div>
          ) : (
            <>
              <div>
                <p className="font-display font-bold text-sm text-slate-100 flex items-center gap-1.5">
                  <Fish className="w-4 h-4 text-emerald-400" />
                  <span>التحكم بسمكتك</span>
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  اسحب العصا للسباحة بهدوء كأنك سمكة آلية.
                </p>
              </div>
              <TouchJoystick onMove={handleJoyMove} accent="emerald" label="تحريك السمكة" />
            </>
          )}
        </div>

        <div className="md:col-span-7 grid grid-cols-3 sm:grid-cols-5 gap-2 sm:gap-2.5">
          {players.map((p) => {
            const theme = PLAYER_COLOR_MAP[p.color];
            const pts = state.scoresThisGame[p.id] ?? 0;
            const fishObj = state.fishes.find((f) => f.playerId === p.id);
            const pIsFisher = p.id === state.fisherId;
            return (
              <div
                key={p.id}
                className={`p-3 rounded-xl border text-center space-y-1 ${
                  pIsFisher
                    ? 'bg-rose-500/10 border-rose-400/60'
                    : fishObj?.caught
                    ? 'bg-slate-950/60 border-slate-800 opacity-60'
                    : 'bg-slate-900 border-slate-800'
                }`}
              >
                <p className="text-xs font-semibold text-slate-200 truncate">
                  {p.name}
                  {p.id === youId ? ' (أنت)' : ''}
                </p>
                <p className={`font-mono-tabular text-base font-extrabold ${theme.text}`}>
                  {pts >= 0 ? `+${pts}` : pts}
                </p>
                <p className="text-[11px] text-slate-400">
                  {pIsFisher ? 'الصياد' : fishObj?.caught ? 'تم اصطياده' : 'يسبح'}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
