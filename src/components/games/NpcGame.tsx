import { useEffect, useRef } from 'react';
import { Armchair, Footprints, Hand, Music2, Skull, Zap } from 'lucide-react';
import type { ClientMessage, NpcAction, NpcObjective, NpcState, Player } from '../../shared/types';
import { PLAYER_COLOR_MAP } from '../../utils/playerTheme';
import { OnScreenControls } from '../OnScreenControls';
import { TouchJoystick } from '../TouchJoystick';
import { createMoveInputDispatcher, syncCanvasSize } from '../../utils/canvasTouch';
import { soundFX } from '../../utils/sound';

interface NpcGameProps {
  state: NpcState;
  players: Player[];
  youId: string;
  send: (msg: ClientMessage) => void;
}

const WORLD_W = 800;
const WORLD_H = 480;
const OUTFITS = ['#d97706', '#059669', '#0284c7', '#e11d48', '#7c3aed'];

const ACTIONS: { id: NpcAction; label: string; Icon: typeof Footprints }[] = [
  { id: 'WALK', label: 'مشي', Icon: Footprints },
  { id: 'RUN', label: 'ركض', Icon: Zap },
  { id: 'DANCE', label: 'رقص', Icon: Music2 },
  { id: 'SIT', label: 'جلوس', Icon: Armchair },
];

const OBJECTIVE_LABELS: Record<NpcObjective['kind'], string> = {
  COLLECT: 'اجمع الأغراض المضيئة',
  DANCE: 'ارقص بين المارة',
  RUN: 'اركض بين المارة',
  SIT: 'اجلس مثل أحد المارة',
  WALK: 'تمشّ بهدوء بين المارة',
};

export function NpcGame({ state, players, youId, send }: NpcGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;
  const youIdRef = useRef(youId);
  youIdRef.current = youId;
  const sendRef = useRef(send);
  sendRef.current = send;
  const moveDispatchRef = useRef<ReturnType<typeof createMoveInputDispatcher> | null>(null);
  const keysRef = useRef(new Set<string>());
  const joyRef = useRef({ dx: 0, dy: 0 });
  const smoothPeopleRef = useRef(new Map<string, { x: number; y: number; phase: number }>());
  if (!moveDispatchRef.current) {
    moveDispatchRef.current = createMoveInputDispatcher((msg) => sendRef.current(msg));
  }

  const me = state.people.find((person) => person.playerId === youId);
  const eliminated = Boolean(me?.eliminated);
  const objective = state.objectivesByPlayer[youId];
  const remainingSurvivors = state.people.filter(
    (person) => !person.isNpc && person.playerId !== state.killerId && !person.eliminated
  ).length;

  useEffect(() => {
    const computeAndSend = () => {
      if (stateRef.current.ended || stateRef.current.people.find((person) => person.playerId === youIdRef.current)?.eliminated) {
        moveDispatchRef.current?.sendMove(0, 0);
        return;
      }
      let dx = joyRef.current.dx;
      let dy = joyRef.current.dy;
      const keys = keysRef.current;
      if (keys.has('ArrowLeft') || keys.has('KeyA')) dx -= 1;
      if (keys.has('ArrowRight') || keys.has('KeyD')) dx += 1;
      if (keys.has('ArrowUp') || keys.has('KeyW')) dy -= 1;
      if (keys.has('ArrowDown') || keys.has('KeyS')) dy += 1;
      const length = Math.hypot(dx, dy);
      if (length > 1) {
        dx /= length;
        dy /= length;
      }
      moveDispatchRef.current?.sendMove(dx, dy);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
        event.preventDefault();
      }
      keysRef.current.add(event.code);
      computeAndSend();
    };
    const onKeyUp = (event: KeyboardEvent) => {
      keysRef.current.delete(event.code);
      computeAndSend();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      moveDispatchRef.current?.sendMove(0, 0);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let rafId = 0;
    const startedAt = performance.now();

    const draw = (now: number) => {
      const t = (now - startedAt) / 1000;
      const dpr = syncCanvasSize(canvas, WORLD_W, WORLD_H);
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.fillStyle = '#26323b';
      ctx.fillRect(0, 0, WORLD_W, WORLD_H);

      ctx.fillStyle = '#475569';
      ctx.fillRect(0, 0, WORLD_W, 38);
      ctx.fillRect(0, WORLD_H - 38, WORLD_W, 38);
      ctx.fillStyle = '#334155';
      ctx.fillRect(0, 38, WORLD_W, WORLD_H - 76);

      ctx.strokeStyle = 'rgba(203, 213, 225, 0.1)';
      ctx.lineWidth = 2;
      for (let x = 0; x <= WORLD_W; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, 38);
        ctx.lineTo(x, WORLD_H - 38);
        ctx.stroke();
      }
      for (let y = 38; y <= WORLD_H - 38; y += 64) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(WORLD_W, y);
        ctx.stroke();
      }

      const shopColors = ['#0f766e', '#7c2d12', '#1d4ed8', '#6b21a8'];
      for (let i = 0; i < 4; i++) {
        const x = 70 + i * 190;
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(x, 46, 112, 31);
        ctx.fillStyle = shopColors[i] ?? '#0f766e';
        ctx.fillRect(x + 5, 50, 102, 21);
        ctx.fillStyle = 'rgba(226, 232, 240, 0.16)';
        ctx.fillRect(x + 11, 55, 24, 11);
        ctx.fillRect(x + 47, 55, 24, 11);
        ctx.fillRect(x + 83, 55, 17, 11);
      }

      for (const item of stateRef.current.items) {
        if (!item.active) continue;
        const pulse = 11 + Math.sin(t * 4 + item.id) * 2;
        ctx.beginPath();
        ctx.arc(item.x, item.y, pulse + 7, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(250, 204, 21, 0.13)';
        ctx.fill();
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.roundRect(item.x - 7, item.y - 7, 14, 14, 4);
        ctx.fill();
        ctx.fillStyle = '#713f12';
        ctx.fillRect(item.x - 3, item.y - 2, 6, 4);
      }

      const sortedPeople = [...stateRef.current.people].sort((a, b) => a.y - b.y);
      for (const person of sortedPeople) {
        let smooth = smoothPeopleRef.current.get(person.id);
        if (!smooth) {
          smooth = { x: person.x, y: person.y, phase: Math.random() * Math.PI * 2 };
          smoothPeopleRef.current.set(person.id, smooth);
        } else {
          smooth.x += (person.x - smooth.x) * 0.34;
          smooth.y += (person.y - smooth.y) * 0.34;
          if (Math.hypot(person.vx, person.vy) > 0.15) smooth.phase += 0.25;
        }
        const isMe = person.playerId === youIdRef.current;
        const moving = Math.hypot(person.vx, person.vy) > 0.15;
        const stride = moving ? Math.sin(smooth.phase) * (person.action === 'RUN' ? 5 : 3) : 0;
        const color = OUTFITS[person.variant % OUTFITS.length] ?? '#d97706';

        if (person.eliminated) {
          ctx.save();
          ctx.translate(smooth.x, smooth.y);
          ctx.fillStyle = 'rgba(15, 23, 42, 0.7)';
          ctx.beginPath();
          ctx.ellipse(0, 7, 14, 7, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#fb7185';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(-7, 0);
          ctx.lineTo(7, 12);
          ctx.moveTo(7, 0);
          ctx.lineTo(-7, 12);
          ctx.stroke();
          ctx.restore();
          continue;
        }

        ctx.save();
        ctx.translate(smooth.x, smooth.y);
        if (isMe) {
          ctx.beginPath();
          ctx.ellipse(0, 0, 19, 24, 0, 0, Math.PI * 2);
          ctx.strokeStyle = stateRef.current.isKiller ? '#fb7185' : '#facc15';
          ctx.lineWidth = 2;
          ctx.setLineDash([4, 3]);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        ctx.fillStyle = 'rgba(2, 6, 23, 0.4)';
        ctx.beginPath();
        ctx.ellipse(0, 10, 10, 4, 0, 0, Math.PI * 2);
        ctx.fill();

        const seated = person.action === 'SIT';
        const dancing = person.action === 'DANCE';
        ctx.fillStyle = color;
        if (seated) {
          ctx.fillRect(-8, -2, 16, 8);
          ctx.fillStyle = '#64748b';
          ctx.fillRect(-10, 7, 20, 3);
          ctx.fillRect(-8, 7, 3, 8);
          ctx.fillRect(5, 7, 3, 8);
        } else {
          ctx.fillRect(-5, 3 + stride * 0.45, 4, 9);
          ctx.fillRect(1, 3 - stride * 0.45, 4, 9);
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.roundRect(-8, -8, 16, 15, 5);
          ctx.fill();
          ctx.fillStyle = '#fde68a';
          ctx.beginPath();
          ctx.arc(0, -11, 6, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(-6, -17, 12, 3);
          if (dancing) {
            ctx.strokeStyle = '#fde68a';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(-7, -4);
            ctx.lineTo(-13, -12 + Math.sin(t * 8 + person.variant) * 4);
            ctx.moveTo(7, -4);
            ctx.lineTo(13, -12 - Math.sin(t * 8 + person.variant) * 4);
            ctx.stroke();
          }
        }

        if (person.action === 'RUN') {
          ctx.strokeStyle = 'rgba(226, 232, 240, 0.5)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(-12, -3);
          ctx.lineTo(-18, -3);
          ctx.moveTo(-11, 2);
          ctx.lineTo(-16, 2);
          ctx.stroke();
        }
        if (isMe) {
          ctx.fillStyle = '#f8fafc';
          ctx.font = '700 10px Cairo, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('أنت', 0, -26);
          if (stateRef.current.isKiller) {
            ctx.strokeStyle = '#fecdd3';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(10, -9);
            ctx.lineTo(15, -16);
            ctx.moveTo(8, -8);
            ctx.lineTo(13, -5);
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      const lastKill = stateRef.current.lastKill;
      if (lastKill && Date.now() - lastKill.createdAt < 1800) {
        const progress = (Date.now() - lastKill.createdAt) / 1800;
        ctx.beginPath();
        ctx.arc(lastKill.x, lastKill.y, 10 + progress * 30, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(251, 113, 133, ${0.5 * (1 - progress)})`;
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      ctx.restore();
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const handleMove = (dx: number, dy: number) => {
    joyRef.current = { dx, dy };
    moveDispatchRef.current?.sendMove(dx, dy);
  };

  const chooseAction = (action: NpcAction) => {
    if (eliminated || state.ended) return;
    soundFX.playClick();
    send({ type: 'game:npcAction', action });
  };

  const attack = () => {
    if (!state.isKiller || !state.attackReady || state.ended) return;
    soundFX.playZap();
    send({ type: 'game:npcAttack' });
  };

  const actionButtons = (
    <div className="grid grid-cols-4 gap-1.5">
      {ACTIONS.map(({ id, label, Icon }) => (
        <button
          key={id}
          type="button"
          disabled={eliminated || state.ended}
          onClick={() => chooseAction(id)}
          className="min-h-12 rounded-lg border border-slate-700 bg-slate-950/90 px-1.5 text-[10px] font-semibold text-slate-100 active:bg-emerald-500/30 disabled:opacity-40 sm:px-2 sm:text-xs"
        >
          <Icon className="mx-auto mb-0.5 h-4 w-4 text-emerald-300" />
          {label}
        </button>
      ))}
    </div>
  );

  const attackButton = (
    <button
      type="button"
      disabled={!state.attackReady || state.ended}
      onClick={attack}
      className="flex min-h-14 min-w-20 flex-col items-center justify-center rounded-xl border border-rose-400/50 bg-rose-500/20 px-3 text-xs font-extrabold text-rose-100 active:bg-rose-500/40 disabled:opacity-40"
    >
      <Hand className="mb-1 h-5 w-5" />
      {state.attackReady ? 'ضربة' : 'اقترب'}
    </button>
  );

  return (
    <div className="mx-auto max-w-5xl space-y-3 px-2.5 py-3 pb-56 sm:px-6 sm:py-5 md:pb-8">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900 p-3 sm:p-5">
        <div>
          <p className="text-xs font-semibold text-amber-300">
            {state.ended
              ? state.winner === 'KILLER'
                ? 'انتهت اللعبة · فاز القاتل'
                : 'انتهت اللعبة · نجح الناجون'
              : state.isKiller
                ? 'دورك: القاتل · اندمج في الحشد'
                : eliminated
                  ? 'تمت إقصاؤك · تابع نهاية الجولة'
                  : 'أنت واحد من المارة · أنجز هدفك السري'}
          </p>
          <h1 className="mt-1 font-display text-lg font-extrabold text-slate-50 sm:text-2xl">
            {state.ended
              ? state.winner === 'KILLER'
                ? 'القائد الخفي حسم المطاردة'
                : 'الناجون أكملوا أهدافهم'
              : state.isKiller
                ? `اقترب من اللاعبين بهدوء · ${remainingSurvivors} باقون`
                : objective
                  ? `${OBJECTIVE_LABELS[objective.kind]} (${objective.progress}/${objective.target})`
                  : 'قلّد حركة المارة ولا تلفت الانتباه'}
          </h1>
          {!state.ended && state.isKiller && (
            <p className="mt-1 text-xs text-slate-400">
              استخدم زر «ضربة» عندما تقترب كثيراً من أحد اللاعبين.
            </p>
          )}
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-center">
          <p className="text-[10px] text-slate-400">الناجون</p>
          <p className="font-mono-tabular text-xl font-extrabold text-emerald-300">
            {remainingSurvivors}
          </p>
        </div>
      </header>

      <div className="mx-auto w-full max-w-[calc(50dvh*5/3)] overflow-hidden rounded-2xl border-2 border-slate-800 bg-slate-950 aspect-[5/3] touch-canvas-fit md:max-w-full">
        <canvas
          ref={canvasRef}
          aria-label="ساحة لعبة NPC"
          className="block h-full w-full select-none touch-none"
        />
      </div>

      {state.ended && (
        <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-3 text-center text-sm font-bold text-emerald-100">
          {state.isKiller
            ? state.winner === 'KILLER'
              ? 'لقد فزت بالمطاردة!'
              : 'أكمل الناجون أهدافهم.'
            : state.winner === 'CROWD'
              ? 'فزت مع الناجين!'
              : 'فاز القاتل هذه الجولة.'}
        </div>
      )}

      <OnScreenControls
        showJoystick={!eliminated && !state.ended}
        onMove={handleMove}
        accent="emerald"
        label="تحريك شخصيتك بين المارة"
        action={state.isKiller && !eliminated && !state.ended ? attackButton : undefined}
      >
        {eliminated || state.ended ? (
          <div className="rounded-lg border border-slate-700 bg-slate-900/95 p-3 text-center text-xs text-slate-300">
            <Skull className="mx-auto mb-1 h-4 w-4 text-rose-300" />
            {state.ended ? 'انتهت المطاردة' : 'تنتظر نهاية اللعبة'}
          </div>
        ) : (
          actionButtons
        )}
      </OnScreenControls>

      <section className="hidden items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900 p-4 md:flex">
        <div className="flex-1">
          <p className="mb-2 text-xs font-semibold text-slate-300">
            {state.isKiller ? 'حافظ على تنكرك وتحرّك قرب اللاعبين' : 'أزرار تقليد المارة'}
          </p>
          {actionButtons}
          {objective && (
            <p className="mt-2 text-xs text-emerald-300">
              مهمتك: {OBJECTIVE_LABELS[objective.kind]} · {objective.progress}/{objective.target}
            </p>
          )}
        </div>
        {!eliminated && !state.ended && (
          <TouchJoystick
            onMove={handleMove}
            accent="emerald"
            label="تحريك شخصيتك بين المارة"
          />
        )}
        {state.isKiller && !eliminated && !state.ended && attackButton}
      </section>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-5">
        {players.map((player) => {
          const color = PLAYER_COLOR_MAP[player.color];
          const person = state.people.find((candidate) => candidate.playerId === player.id);
          const isYou = player.id === youId;
          return (
            <div
              key={player.id}
              className={`rounded-xl border p-2 text-center ${
                person?.eliminated
                  ? 'border-slate-800 bg-slate-950/70 opacity-60'
                  : isYou
                    ? 'border-amber-400/60 bg-amber-400/5'
                    : 'border-slate-800 bg-slate-900'
              }`}
            >
              <p className={`truncate text-xs font-bold ${color.text}`}>
                {player.name}{isYou ? ' (أنت)' : ''}
              </p>
              <p className="mt-1 text-[10px] text-slate-400">
                {person?.eliminated ? 'أُقصي' : isYou && state.isKiller ? 'القاتل' : 'بين المارة'}
              </p>
              <p className="font-mono-tabular text-xs font-bold text-slate-200">
                {isYou || state.ended ? state.scores[player.id] ?? 0 : '—'}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
