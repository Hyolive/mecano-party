import React, { useEffect, useRef } from 'react';
import { Crosshair, Footprints, Skull } from 'lucide-react';
import type { ClientMessage, CrowdState, Player } from '../../shared/types';
import { PLAYER_COLOR_MAP } from '../../utils/playerTheme';
import { PlayerAvatar } from '../PlayerAvatar';
import { TouchJoystick } from '../TouchJoystick';
import { OnScreenControls } from '../OnScreenControls';
import { soundFX } from '../../utils/sound';
import {
  createMoveInputDispatcher,
  syncCanvasSize,
  useCanvasPointerController,
} from '../../utils/canvasTouch';

interface CrowdGameProps {
  state: CrowdState;
  players: Player[];
  youId: string;
  send: (msg: ClientMessage) => void;
}

const WORLD_W = 800;
const WORLD_H = 480;

const OUTFIT_PALETTES = [
  { coat: '#d97706', hat: '#78350f', pants: '#1e293b' },
  { coat: '#059669', hat: '#064e3b', pants: '#334155' },
  { coat: '#0284c7', hat: '#0c4a6e', pants: '#1e293b' },
  { coat: '#e11d48', hat: '#881337', pants: '#334155' },
  { coat: '#7c3aed', hat: '#4c1d95', pants: '#1e293b' },
];

interface ShotWave {
  x: number;
  y: number;
  age: number;
  color: string;
}

export function CrowdGame({ state, players, youId, send }: CrowdGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  const isSniper = state.sniperId === youId;
  const isSniperRef = useRef(isSniper);
  isSniperRef.current = isSniper;

  const youIdRef = useRef(youId);
  youIdRef.current = youId;

  const sendRef = useRef(send);
  sendRef.current = send;

  const smoothPeopleRef = useRef<
    Map<string, { x: number; y: number; facing: number; phase: number; moving: boolean }>
  >(new Map());
  const smoothAimRef = useRef({ x: 400, y: 240 });
  const wavesRef = useRef<ShotWave[]>([]);
  const lastShotIdRef = useRef(0);
  const lastInputSentRef = useRef({ dx: 0, dy: 0 });
  const keysRef = useRef<Set<string>>(new Set());
  const joyRef = useRef({ dx: 0, dy: 0 });

  const moveDispatchRef = useRef<ReturnType<typeof createMoveInputDispatcher> | null>(null);
  if (!moveDispatchRef.current) {
    moveDispatchRef.current = createMoveInputDispatcher((msg) => sendRef.current(msg));
  }

  const myPersonEarly = state.people.find((p) => p.playerId === youId);
  const { touchAimActiveRef, handlers: canvasHandlers } = useCanvasPointerController({
    canvasRef,
    worldW: WORLD_W,
    worldH: WORLD_H,
    padX: 30,
    padY: 30,
    isAimer: isSniper,
    canAct: state.attemptsLeft > 0,
    canMove: !isSniper && !myPersonEarly?.eliminated,
    smoothAimRef,
    onAim: (x, y) => sendRef.current({ type: 'game:crowdAim', x, y }),
    onAct: (x, y) => sendRef.current({ type: 'game:crowdShoot', x, y }),
    onMove: (dx, dy) => {
      joyRef.current = { dx, dy };
      moveDispatchRef.current?.sendMove(dx, dy);
    },
    resetKey: state.turnIndex,
  });

  useEffect(() => {
    if (!state.lastShot || state.lastShot.shotId === lastShotIdRef.current) return;
    lastShotIdRef.current = state.lastShot.shotId;
    const { x, y, outcome } = state.lastShot;
    wavesRef.current.push({
      x,
      y,
      age: 0,
      color: outcome === 'PLAYER' ? '#34d399' : outcome === 'NPC' ? '#fb7185' : '#94a3b8',
    });
    soundFX.playShot();
    if (outcome === 'PLAYER') {
      setTimeout(() => soundFX.playSuccess(), 90);
    } else if (outcome === 'NPC') {
      setTimeout(() => soundFX.playError(), 90);
    }
  }, [state.lastShot]);

  useEffect(() => {
    smoothPeopleRef.current.clear();
    wavesRef.current = [];
  }, [state.turnIndex]);

  useEffect(() => {
    const computeAndSend = () => {
      if (isSniperRef.current) return;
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

      // 1. Cobblestone plaza surface
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(0, 0, WORLD_W, WORLD_H);

      ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
      ctx.lineWidth = 1;
      for (let x = 0; x <= WORLD_W; x += 40) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, WORLD_H);
        ctx.stroke();
      }
      for (let y = 0; y <= WORLD_H; y += 40) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(WORLD_W, y);
        ctx.stroke();
      }

      // Crosswalk bands
      ctx.fillStyle = 'rgba(226, 232, 240, 0.07)';
      for (let s = 0; s < 10; s++) {
        ctx.fillRect(75 + s * 68, 22, 36, 16);
        ctx.fillRect(75 + s * 68, WORLD_H - 38, 36, 16);
      }

      // Central plaza fountain decoration
      ctx.beginPath();
      ctx.arc(400, 240, 52, 0, Math.PI * 2);
      ctx.fillStyle = '#0f172a';
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#475569';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(400, 240, 42, 0, Math.PI * 2);
      ctx.fillStyle = '#0c4a6e';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(400, 240, 14 + Math.sin(t * 4) * 3, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.5)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Park benches
      const benches = [
        { x: 145, y: 120 },
        { x: 655, y: 120 },
        { x: 145, y: 360 },
        { x: 655, y: 360 },
      ];
      for (const b of benches) {
        ctx.fillStyle = '#78350f';
        ctx.fillRect(b.x - 24, b.y - 8, 48, 16);
        ctx.strokeStyle = '#451a03';
        ctx.lineWidth = 2;
        ctx.strokeRect(b.x - 24, b.y - 8, 48, 16);
      }

      const objectiveColors = {
        CASE: '#fbbf24',
        KEY: '#38bdf8',
        PARCEL: '#34d399',
        GEM: '#c084fc',
      };
      const objectiveMarks = { CASE: 'C', KEY: 'K', PARCEL: 'P', GEM: 'G' };
      for (const objective of st.objectives) {
        if (!objective.active) continue;
        const color = objectiveColors[objective.kind];
        ctx.save();
        ctx.translate(objective.x, objective.y);
        ctx.beginPath();
        ctx.arc(0, 0, 15 + Math.sin(t * 4 + objective.id) * 2, 0, Math.PI * 2);
        ctx.fillStyle = `${color}33`;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(0, 0, 10, 0, Math.PI * 2);
        ctx.fillStyle = '#0f172a';
        ctx.fill();
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = color;
        ctx.font = '700 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(objectiveMarks[objective.kind], 0, 0);
        ctx.restore();
      }

      for (const pulse of st.pickupPulses) {
        const elapsed = Math.max(0, Date.now() - pulse.createdAt);
        const progress = (elapsed % 900) / 900;
        ctx.beginPath();
        ctx.arc(pulse.x, pulse.y, 12 + progress * 36, 0, Math.PI * 2);
        ctx.strokeStyle = '#22d3ee';
        ctx.globalAlpha = 1 - progress;
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // 2. Depth-sort pedestrians by Y coordinate
      const sortedPeople = [...st.people].sort((a, b) => a.y - b.y);
      for (const p of sortedPeople) {
        let sm = smoothPeopleRef.current.get(p.id);
        if (!sm) {
          sm = { x: p.x, y: p.y, facing: p.facing, phase: Math.random() * 6, moving: !p.paused };
          smoothPeopleRef.current.set(p.id, sm);
        } else {
          sm.x += (p.x - sm.x) * 0.36;
          sm.y += (p.y - sm.y) * 0.36;
          const diff = Math.atan2(Math.sin(p.facing - sm.facing), Math.cos(p.facing - sm.facing));
          sm.facing += diff * 0.3;
          sm.moving = !p.paused;
          if (sm.moving) sm.phase += 0.25;
        }

        if (p.eliminated) {
          ctx.save();
          ctx.translate(sm.x, sm.y);
          ctx.strokeStyle = '#f43f5e';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(-8, -8);
          ctx.lineTo(8, 8);
          ctx.moveTo(8, -8);
          ctx.lineTo(-8, 8);
          ctx.stroke();
          ctx.restore();
          continue;
        }

        const isMe = p.playerId === youIdRef.current;
        const pal = OUTFIT_PALETTES[p.variant % OUTFIT_PALETTES.length];
        const stride = sm.moving ? Math.sin(sm.phase) * 4.5 : 0;

        ctx.save();
        ctx.translate(sm.x, sm.y);

        if (isMe) {
          ctx.beginPath();
          ctx.arc(0, 0, 21 + Math.sin(t * 4) * 1.5, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.9)';
          ctx.lineWidth = 2;
          ctx.setLineDash([4, 3]);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = '#fde68a';
          ctx.font = '700 11px Cairo, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('أنت', 0, -24);
        }

        // Shadow
        ctx.fillStyle = 'rgba(2, 6, 23, 0.45)';
        ctx.beginPath();
        ctx.ellipse(0, 12, 11, 5, 0, 0, Math.PI * 2);
        ctx.fill();

        // Walking legs
        ctx.fillStyle = pal.pants;
        ctx.fillRect(-5, 4 + stride * 0.5, 4, 8);
        ctx.fillRect(1, 4 - stride * 0.5, 4, 8);

        // Coat / Shoulders
        ctx.fillStyle = pal.coat;
        ctx.beginPath();
        ctx.roundRect(-9, -7, 18, 14, 5);
        ctx.fill();

        // Head & Hat
        ctx.fillStyle = '#fde68a';
        ctx.beginPath();
        ctx.arc(0, -10, 6.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = pal.hat;
        ctx.beginPath();
        ctx.ellipse(0, -14, 8, 3.5, 0, 0, Math.PI * 2);
        ctx.fill();

        // Facing indicator dot
        const lookX = Math.cos(sm.facing) * 3.5;
        const lookY = Math.sin(sm.facing) * 2.5 - 10;
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(lookX, lookY, 1.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      }

      // 3. Shot impact ripples
      for (let i = wavesRef.current.length - 1; i >= 0; i--) {
        const w = wavesRef.current[i];
        w.age += 1;
        if (w.age > 34) {
          wavesRef.current.splice(i, 1);
          continue;
        }
        const prog = w.age / 34;
        ctx.beginPath();
        ctx.arc(w.x, w.y, 8 + prog * 38, 0, Math.PI * 2);
        ctx.strokeStyle = w.color;
        ctx.globalAlpha = 1 - prog;
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // 4. Sniper Crosshair
      if (!touchAimActiveRef.current.active) {
        smoothAimRef.current.x += (st.aimX - smoothAimRef.current.x) * 0.4;
        smoothAimRef.current.y += (st.aimY - smoothAimRef.current.y) * 0.4;
      }
      const ax = smoothAimRef.current.x;
      const ay = smoothAimRef.current.y;

      ctx.save();
      ctx.translate(ax, ay);
      ctx.strokeStyle = isSniperRef.current ? 'rgba(244, 63, 94, 0.92)' : 'rgba(248, 113, 113, 0.42)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 28, 0, Math.PI * 2);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(-36, 0);
      ctx.lineTo(-10, 0);
      ctx.moveTo(10, 0);
      ctx.lineTo(36, 0);
      ctx.moveTo(0, -36);
      ctx.lineTo(0, -10);
      ctx.moveTo(0, 10);
      ctx.lineTo(0, 36);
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

  const handleJoyMove = (nx: number, ny: number) => {
    if (isSniper) return;
    joyRef.current = { dx: nx, dy: ny };
    moveDispatchRef.current?.sendMove(nx, ny);
  };

  const sniper = players.find((p) => p.id === state.sniperId);
  const myPerson = state.people.find((p) => p.playerId === youId);
  const myObjectiveCount = state.objectivesByPlayer[youId] ?? 0;

  return (
    <div className="max-w-5xl mx-auto px-2.5 sm:px-6 py-2.5 sm:py-5 space-y-2.5 sm:space-y-4 pb-36 md:pb-24">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4">
        <div className="flex items-center gap-3">
          {sniper && <PlayerAvatar avatar={sniper.avatar} color={sniper.color} size="sm" isBot={sniper.isBot} />}
          <div>
            <p className="text-xs font-semibold text-amber-400">
              الدور <span className="font-mono-tabular">{state.turnIndex + 1}</span> من{' '}
              <span className="font-mono-tabular">{state.totalTurns}</span> ·{' '}
              {isSniper ? 'أنت القناص!' : myPerson?.eliminated ? 'تم كشفك!' : 'أنت متخفٍ في الزحام!'}
            </p>
            <h2 className="font-display text-base sm:text-xl font-extrabold text-slate-50">
              {isSniper
                ? 'اكتشف اللاعبين وسط 40 NPC بـ 10 طلقات'
                : myPerson?.eliminated
                ? 'تم قنصك — راقب بقية الجولة…'
                : `${sniper?.name ?? 'القناص'} يبحث عنك — اجمع الأهداف وتصرّف كأحد المارة!`}
            </h2>
          </div>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-2.5 sm:gap-4 shrink-0">
          {isSniper ? (
            <div className="px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl bg-slate-950 border border-slate-800">
              <p className="text-[10px] sm:text-[11px] text-slate-400 mb-0.5 sm:mb-1">الطلقات المتبقية</p>
              <div dir="ltr" className="flex items-center gap-1.5">
                {Array.from({ length: state.maxAttempts }).map((_, i) => (
                  <Crosshair
                    key={i}
                    className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${i < state.attemptsLeft ? 'text-rose-400' : 'text-slate-700'}`}
                  />
                ))}
              </div>
            </div>
          ) : (
            <div className="px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl bg-slate-950 border border-slate-800">
              <p className="text-[10px] sm:text-[11px] text-slate-400 mb-0.5 sm:mb-1">الأهداف المجمعة</p>
              <p className="font-mono-tabular text-lg sm:text-xl font-bold text-emerald-300">
                {myObjectiveCount}/{state.objectivesTarget}
              </p>
            </div>
          )}

          {isSniper && (
            <div className="text-center px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl bg-slate-950 border border-slate-800">
              <p className="text-[10px] sm:text-[11px] text-slate-400">إشارات حديثة</p>
              <p className="font-mono-tabular text-lg sm:text-xl font-bold text-cyan-300">
                {state.pickupPulses.length}
              </p>
            </div>
          )}
        </div>
      </div>

      <div className="relative rounded-2xl overflow-hidden border-2 border-slate-800 bg-slate-950 w-full aspect-[5/3] max-h-[50dvh] max-w-[calc(50dvh*5/3)] md:max-h-none md:max-w-full touch-canvas-fit mx-auto">
        <canvas
          ref={canvasRef}
          onContextMenu={(e) => e.preventDefault()}
          {...canvasHandlers}
          className={`w-full h-full block touch-none select-none ${isSniper ? 'cursor-crosshair' : 'cursor-default'}`}
        />

        {state.lastShot && (
          <div
            className={`absolute top-3 left-1/2 -translate-x-1/2 px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl border text-[11px] sm:text-sm font-bold pointer-events-none whitespace-nowrap ${
              state.lastShot.outcome === 'PLAYER'
                ? 'bg-emerald-950/90 border-emerald-400 text-emerald-200'
                : state.lastShot.outcome === 'NPC'
                ? 'bg-rose-950/90 border-rose-400 text-rose-200'
                : 'bg-slate-950/90 border-slate-600 text-slate-200'
            }`}
          >
            {state.lastShot.outcome === 'PLAYER'
              ? `إصابة دقيقة! تم قنص ${state.lastShot.targetName} (+55 نقطة)`
              : state.lastShot.outcome === 'NPC'
              ? 'أصبت مدنياً آلياً (NPC) — -10 نقاط!'
              : 'طلقة في الفراغ!'}
          </div>
        )}
      </div>

      <OnScreenControls
        showJoystick={!isSniper && !myPerson?.eliminated}
        onMove={handleJoyMove}
        accent="emerald"
        label="تحريك الشخصية"
      />

      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 sm:gap-4 items-center">
        <div className="hidden md:flex desktop-controls-card md:col-span-5 bg-slate-900 border border-slate-800 rounded-2xl p-3 sm:p-4 items-center justify-between gap-3 sm:gap-4">
          {isSniper ? (
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-rose-500/15 border border-rose-400/40 flex items-center justify-center text-rose-300 shrink-0">
                <Crosshair className="w-6 h-6" />
              </div>
              <div>
                <p className="font-display font-bold text-sm text-slate-100">عدسة القناص</p>
                <p className="text-xs text-slate-400">
                  راقب من يتحرك بتردد أو يتبع مساراً غير طبيعي واضغط لقنصه!
                </p>
              </div>
            </div>
          ) : myPerson?.eliminated ? (
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-rose-500/15 border border-rose-400/40 flex items-center justify-center text-rose-300 shrink-0">
                <Skull className="w-6 h-6" />
              </div>
              <div>
                <p className="font-display font-bold text-sm text-rose-200">تم كشف تنكرك!</p>
                <p className="text-xs text-slate-400">انتظر انتهاء مهمة المتخفين أو نفاد طلقات القناص.</p>
              </div>
            </div>
          ) : (
            <>
              <div>
                <p className="font-display font-bold text-sm text-slate-100 flex items-center gap-1.5">
                  <Footprints className="w-4 h-4 text-emerald-400" />
                  <span>مهمتك: جمع {state.objectivesTarget} أهداف</span>
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  اقترب من الرموز المضيئة؛ كل غرض تجمعه يرسل إشارة للقناص!
                </p>
              </div>
              <TouchJoystick onMove={handleJoyMove} accent="emerald" label="تحريك الشخصية" />
            </>
          )}
        </div>

        <div className="md:col-span-7 grid grid-cols-3 sm:grid-cols-5 gap-2 sm:gap-2.5">
          {players.map((p) => {
            const theme = PLAYER_COLOR_MAP[p.color];
            const pts = state.scoresThisGame[p.id] ?? 0;
            const person = state.people.find((x) => x.playerId === p.id);
            const pIsSniper = p.id === state.sniperId;
            return (
              <div
                key={p.id}
                className={`p-3 rounded-xl border text-center space-y-1 ${
                  pIsSniper
                    ? 'bg-rose-500/10 border-rose-400/60'
                    : person?.eliminated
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
                  {pIsSniper ? 'القناص' : person?.eliminated ? 'مكشوف' : 'متخفٍ'}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
