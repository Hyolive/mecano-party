import React, { useEffect, useRef } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Disc3, Music, Sparkles } from 'lucide-react';
import type { ClientMessage, DanceDirection, DanceState, Player } from '../../shared/types';
import { PLAYER_COLOR_MAP } from '../../utils/playerTheme';
import { PlayerAvatar } from '../PlayerAvatar';
import { TouchJoystick } from '../TouchJoystick';
import { OnScreenControls } from '../OnScreenControls';
import { soundFX } from '../../utils/sound';

interface DanceGameProps {
  state: DanceState;
  players: Player[];
  youId: string;
  send: (msg: ClientMessage) => void;
}

const WORLD_W = 800;
const WORLD_H = 480;

const SHIRT_PALETTES = ['#f59e0b', '#10b981', '#38bdf8', '#f43f5e', '#a78bfa'];

const DIR_LABELS: Record<DanceDirection, string> = {
  UP: 'أعلى',
  DOWN: 'أسفل',
  LEFT: 'يسار',
  RIGHT: 'يمين',
};

interface CatchRipple {
  x: number;
  y: number;
  age: number;
  color: string;
}

export function DanceGame({ state, players, youId, send }: DanceGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  const youIdRef = useRef(youId);
  youIdRef.current = youId;

  const isDj = state.djId === youId;
  const isDjRef = useRef(isDj);
  isDjRef.current = isDj;

  const sendRef = useRef(send);
  sendRef.current = send;

  const smoothDancersRef = useRef<Map<string, { x: number; y: number; bob: number }>>(new Map());
  const smoothAimRef = useRef({ x: 400, y: 240 });
  const ripplesRef = useRef<CatchRipple[]>([]);
  const lastCatchIdRef = useRef(0);
  const lastBeatIdRef = useRef(0);
  const lastAimSentAtRef = useRef(0);

  useEffect(() => {
    smoothDancersRef.current.clear();
    ripplesRef.current = [];
  }, [state.turnIndex]);

  useEffect(() => {
    if (state.beatId !== lastBeatIdRef.current) {
      lastBeatIdRef.current = state.beatId;
      soundFX.playPad(state.beatId % 4);
    }
  }, [state.beatId]);

  useEffect(() => {
    if (!state.lastCatch || state.lastCatch.catchId === lastCatchIdRef.current) return;
    lastCatchIdRef.current = state.lastCatch.catchId;
    const { x, y, outcome } = state.lastCatch;
    ripplesRef.current.push({
      x,
      y,
      age: 0,
      color: outcome === 'PLAYER' ? '#34d399' : outcome === 'NPC' ? '#fb7185' : '#94a3b8',
    });
    soundFX.playShot();
    if (outcome === 'PLAYER') {
      setTimeout(() => soundFX.playSuccess(), 80);
    } else if (outcome === 'NPC') {
      setTimeout(() => soundFX.playError(), 80);
    }
  }, [state.lastCatch]);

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
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== WORLD_W * dpr || canvas.height !== WORLD_H * dpr) {
        canvas.width = WORLD_W * dpr;
        canvas.height = WORLD_H * dpr;
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      const st = stateRef.current;

      // 1. Neon Disco Dancefloor
      ctx.fillStyle = '#090d1e';
      ctx.fillRect(0, 0, WORLD_W, WORLD_H);

      const tileColors = [
        'rgba(167, 139, 250, 0.14)',
        'rgba(56, 189, 248, 0.14)',
        'rgba(244, 63, 94, 0.12)',
        'rgba(16, 185, 129, 0.12)',
      ];
      for (let gx = 40; gx < WORLD_W - 40; gx += 60) {
        for (let gy = 45; gy < WORLD_H - 45; gy += 60) {
          const idx = (Math.floor(gx / 60) + Math.floor(gy / 60) + st.beatId) % tileColors.length;
          ctx.fillStyle = tileColors[idx];
          ctx.fillRect(gx + 2, gy + 2, 56, 56);
        }
      }

      // Stage spotlight rings
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.14)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(400, 240, 145 + Math.sin(t * 4) * 6, 0, Math.PI * 2);
      ctx.stroke();

      // 2. Depth-sorted dancers
      const sorted = [...st.dancers].sort((a, b) => a.y - b.y);
      for (const d of sorted) {
        let sm = smoothDancersRef.current.get(d.id);
        if (!sm) {
          sm = { x: d.x, y: d.y, bob: Math.random() * 6 };
          smoothDancersRef.current.set(d.id, sm);
        } else {
          sm.x += (d.x - sm.x) * 0.38;
          sm.y += (d.y - sm.y) * 0.38;
          sm.bob += 0.18;
        }

        if (d.eliminated) {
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

        const isMe = d.playerId === youIdRef.current;
        const stumbled = nowEpoch < d.stumbledUntil;
        const shirt = SHIRT_PALETTES[d.variant % SHIRT_PALETTES.length];
        const poseOx = d.pose === 'LEFT' ? -6 : d.pose === 'RIGHT' ? 6 : 0;
        const poseOy = d.pose === 'UP' ? -6 : d.pose === 'DOWN' ? 5 : Math.sin(sm.bob) * 1.5;

        ctx.save();
        ctx.translate(sm.x + poseOx, sm.y + poseOy);

        if (isMe) {
          ctx.beginPath();
          ctx.arc(0, 0, 22, 0, Math.PI * 2);
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 2;
          ctx.setLineDash([4, 3]);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = '#fde68a';
          ctx.font = '700 11px Cairo, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('أنت', 0, -25);
        }

        // Stumble warning ring (visible clue for DJ!)
        if (stumbled) {
          ctx.beginPath();
          ctx.arc(0, 0, 20, 0, Math.PI * 2);
          ctx.strokeStyle = '#fb7185';
          ctx.lineWidth = 2.5;
          ctx.stroke();
          ctx.fillStyle = '#fda4af';
          ctx.font = '700 10px Cairo, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('تعثّر!', 0, -22);
        }

        // Shadow
        ctx.fillStyle = 'rgba(2, 6, 23, 0.45)';
        ctx.beginPath();
        ctx.ellipse(0, 13, 12, 5, 0, 0, Math.PI * 2);
        ctx.fill();

        // Arms striking pose
        ctx.strokeStyle = shirt;
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        if (d.pose === 'UP') {
          ctx.moveTo(-9, 0);
          ctx.lineTo(-14, -14);
          ctx.moveTo(9, 0);
          ctx.lineTo(14, -14);
        } else if (d.pose === 'DOWN') {
          ctx.moveTo(-9, 0);
          ctx.lineTo(-14, 10);
          ctx.moveTo(9, 0);
          ctx.lineTo(14, 10);
        } else if (d.pose === 'LEFT') {
          ctx.moveTo(-9, 0);
          ctx.lineTo(-18, -4);
          ctx.moveTo(9, 0);
          ctx.lineTo(3, 8);
        } else if (d.pose === 'RIGHT') {
          ctx.moveTo(9, 0);
          ctx.lineTo(18, -4);
          ctx.moveTo(-9, 0);
          ctx.lineTo(-3, 8);
        } else {
          ctx.moveTo(-9, 0);
          ctx.lineTo(-13, 6);
          ctx.moveTo(9, 0);
          ctx.lineTo(13, 6);
        }
        ctx.stroke();

        // Body
        ctx.fillStyle = stumbled ? '#e11d48' : shirt;
        ctx.beginPath();
        ctx.roundRect(-9, -6, 18, 15, 5);
        ctx.fill();

        // Head
        ctx.fillStyle = '#fde68a';
        ctx.beginPath();
        ctx.arc(0, -10, 6.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      }

      // 3. Spotlight catch ripples
      for (let i = ripplesRef.current.length - 1; i >= 0; i--) {
        const rp = ripplesRef.current[i];
        rp.age += 1;
        if (rp.age > 30) {
          ripplesRef.current.splice(i, 1);
          continue;
        }
        const prog = rp.age / 30;
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, 10 + prog * 36, 0, Math.PI * 2);
        ctx.strokeStyle = rp.color;
        ctx.globalAlpha = 1 - prog;
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // 4. DJ Spotlight Reticle
      smoothAimRef.current.x += (st.aimX - smoothAimRef.current.x) * 0.42;
      smoothAimRef.current.y += (st.aimY - smoothAimRef.current.y) * 0.42;
      ctx.save();
      ctx.translate(smoothAimRef.current.x, smoothAimRef.current.y);
      ctx.beginPath();
      ctx.arc(0, 0, 32, 0, Math.PI * 2);
      ctx.fillStyle = isDjRef.current ? 'rgba(251, 191, 36, 0.16)' : 'rgba(251, 191, 36, 0.08)';
      ctx.fill();
      ctx.strokeStyle = isDjRef.current ? '#fbbf24' : 'rgba(251, 191, 36, 0.45)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();

      ctx.restore();
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const toWorld = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 400, y: 240 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.max(30, Math.min(WORLD_W - 30, ((clientX - rect.left) / rect.width) * WORLD_W)),
      y: Math.max(30, Math.min(WORLD_H - 30, ((clientY - rect.top) / rect.height) * WORLD_H)),
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDj) return;
    const now = performance.now();
    if (now - lastAimSentAtRef.current < 55) return;
    lastAimSentAtRef.current = now;
    const { x, y } = toWorld(e.clientX, e.clientY);
    send({ type: 'game:danceAim', x, y });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDj || state.attemptsLeft <= 0) return;
    e.preventDefault();
    const { x, y } = toWorld(e.clientX, e.clientY);
    smoothAimRef.current = { x, y };
    send({ type: 'game:danceAim', x, y });
    send({ type: 'game:danceCatch', x, y });
  };

  const handleJoyMove = (nx: number, ny: number) => {
    if (isDj) return;
    send({ type: 'game:moveInput', dx: nx, dy: ny });
  };

  const triggerStep = (dir: DanceDirection) => {
    if (isDj || myDancer?.eliminated) return;
    if (dir === state.beatDir && state.beatActive) {
      soundFX.playSuccess();
    } else {
      soundFX.playError();
    }
    send({ type: 'game:danceStep', dir });
  };

  const dj = players.find((p) => p.id === state.djId);
  const myDancer = state.dancers.find((d) => d.playerId === youId);
  const secondsLeft = Math.ceil(state.timeLeftMs / 1000);

  return (
    <div className="max-w-5xl mx-auto px-2.5 sm:px-6 py-2.5 sm:py-5 space-y-2.5 sm:space-y-4 pb-44 md:pb-24">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4">
        <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
          {dj && <PlayerAvatar avatar={dj.avatar} color={dj.color} size="sm" isBot={dj.isBot} />}
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-semibold text-amber-400">
              الدور <span className="font-mono-tabular">{state.turnIndex + 1}</span> من{' '}
              <span className="font-mono-tabular">{state.totalTurns}</span> ·{' '}
              {isDj
                ? 'أنت منسق الحفل (DJ)!'
                : myDancer?.eliminated
                ? 'تم كشفك!'
                : 'راقص متخفٍ وسط الـ 18 NPC!'}
            </p>
            <h2 className="font-display text-base sm:text-xl font-extrabold text-slate-50 truncate">
              {isDj
                ? 'راقب من يتعثر أو يتحرك بغرابة واضغط لصيده (+55)!'
                : myDancer?.eliminated
                ? 'تم رصدك — انتظر الدور التالي…'
                : `نفّذ السهم المطلوب بسرعة: ${DIR_LABELS[state.beatDir]}`}
            </h2>
          </div>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-2.5 sm:gap-4 shrink-0">
          <div className="px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl bg-slate-950 border border-slate-800">
            <p className="text-[10px] sm:text-[11px] text-slate-400 mb-0.5">كشافات الصيد</p>
            <div dir="ltr" className="flex items-center gap-1.5">
              {Array.from({ length: 5 }).map((_, i) => (
                <Sparkles
                  key={i}
                  className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${i < state.attemptsLeft ? 'text-amber-400' : 'text-slate-700'}`}
                />
              ))}
            </div>
          </div>

          <div className="text-center px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl bg-slate-950 border border-slate-800">
            <p className="text-[10px] sm:text-[11px] text-slate-400">الوقت</p>
            <p className="font-mono-tabular text-lg sm:text-xl font-bold text-slate-100">{secondsLeft}s</p>
          </div>
        </div>
      </div>

      {/* Beat Prompt Bar */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl px-4 py-2.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-violet-300">
          <Music className="w-4 h-4" />
          <span>حركة الإيقاع الحالية:</span>
        </div>
        <div
          className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-lg font-display font-extrabold text-sm sm:text-base ${
            state.beatActive
              ? 'bg-amber-400 text-slate-950'
              : 'bg-slate-800 text-slate-400'
          }`}
        >
          {state.beatDir === 'UP' && <ArrowUp className="w-5 h-5" />}
          {state.beatDir === 'DOWN' && <ArrowDown className="w-5 h-5" />}
          {state.beatDir === 'LEFT' && <ArrowLeft className="w-5 h-5" />}
          {state.beatDir === 'RIGHT' && <ArrowRight className="w-5 h-5" />}
          <span>{DIR_LABELS[state.beatDir]}</span>
        </div>
      </div>

      <div className="relative rounded-2xl overflow-hidden border-2 border-slate-800 bg-slate-950">
        <canvas
          ref={canvasRef}
          onContextMenu={(e) => e.preventDefault()}
          onPointerMove={handlePointerMove}
          onPointerDown={handlePointerDown}
          className={`w-full aspect-[5/3] max-h-[46dvh] md:max-h-none block touch-none select-none ${isDj ? 'cursor-crosshair' : 'cursor-default'}`}
        />

        {state.lastCatch && (
          <div
            className={`absolute top-3 left-1/2 -translate-x-1/2 px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl border text-[11px] sm:text-sm font-bold pointer-events-none whitespace-nowrap ${
              state.lastCatch.outcome === 'PLAYER'
                ? 'bg-emerald-950/90 border-emerald-400 text-emerald-200'
                : state.lastCatch.outcome === 'NPC'
                ? 'bg-rose-950/90 border-rose-400 text-rose-200'
                : 'bg-slate-950/90 border-slate-600 text-slate-200'
            }`}
          >
            {state.lastCatch.outcome === 'PLAYER'
              ? `تم رصد ${state.lastCatch.targetName}! (+55 نقطة)`
              : state.lastCatch.outcome === 'NPC'
              ? 'هذا راقص آلي (NPC)! -10 نقاط'
              : 'ضربة في الفراغ!'}
          </div>
        )}
      </div>

      <OnScreenControls
        showJoystick={!isDj && !myDancer?.eliminated}
        onMove={handleJoyMove}
        disabled={Boolean(myDancer?.eliminated)}
        accent="emerald"
        label="تغيير الموقع"
      >
        {!isDj && !myDancer?.eliminated ? (
          <div dir="ltr" className="grid grid-cols-4 gap-2">
            {(
              [
                { dir: 'LEFT' as DanceDirection, Icon: ArrowLeft },
                { dir: 'UP' as DanceDirection, Icon: ArrowUp },
                { dir: 'DOWN' as DanceDirection, Icon: ArrowDown },
                { dir: 'RIGHT' as DanceDirection, Icon: ArrowRight },
              ]
            ).map(({ dir, Icon }) => {
              const isTarget = state.beatActive && state.beatDir === dir;
              return (
                <button
                  key={dir}
                  type="button"
                  onContextMenu={(e) => e.preventDefault()}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    triggerStep(dir);
                  }}
                  className={`min-h-[52px] rounded-xl font-bold flex items-center justify-center border-2 select-none touch-manipulation ${
                    isTarget
                      ? 'bg-amber-400 text-slate-950 border-amber-200'
                      : 'bg-slate-800 text-slate-200 border-slate-700'
                  }`}
                >
                  <Icon className="w-6 h-6" />
                </button>
              );
            })}
          </div>
        ) : null}
      </OnScreenControls>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 sm:gap-4 items-center">
        <div className="hidden md:block md:col-span-6 bg-slate-900 border border-slate-800 rounded-2xl p-3 sm:p-4">
          {isDj ? (
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center text-amber-300 shrink-0">
                <Disc3 className="w-6 h-6" />
              </div>
              <div>
                <p className="font-display font-bold text-sm text-slate-100">منصة الـ DJ</p>
                <p className="text-xs text-slate-400">
                  كل راقص يفشل في الإيقاع يظهر حوله تنبيه «تعثّر!» — اقتنصه فوراً!
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3">
              <div dir="ltr" className="grid grid-cols-4 gap-2 flex-1">
                {(
                  [
                    { dir: 'LEFT' as DanceDirection, Icon: ArrowLeft },
                    { dir: 'UP' as DanceDirection, Icon: ArrowUp },
                    { dir: 'DOWN' as DanceDirection, Icon: ArrowDown },
                    { dir: 'RIGHT' as DanceDirection, Icon: ArrowRight },
                  ]
                ).map(({ dir, Icon }) => {
                  const isTarget = state.beatActive && state.beatDir === dir;
                  return (
                    <button
                      key={dir}
                      type="button"
                      disabled={Boolean(myDancer?.eliminated)}
                      onContextMenu={(e) => e.preventDefault()}
                      onPointerDown={(e) => {
                        e.preventDefault();
                        triggerStep(dir);
                      }}
                      className={`min-h-[58px] rounded-xl font-bold flex items-center justify-center border-2 transition-all select-none touch-manipulation cursor-pointer ${
                        isTarget
                          ? 'bg-amber-400 text-slate-950 border-amber-200 shadow-[0_4px_0_#92400e] active:translate-y-0.5 active:shadow-none'
                          : 'bg-slate-800 text-slate-200 border-slate-700 hover:border-slate-500 active:scale-95'
                      }`}
                    >
                      <Icon className="w-6 h-6" />
                    </button>
                  );
                })}
              </div>

              <TouchJoystick
                onMove={handleJoyMove}
                disabled={Boolean(myDancer?.eliminated)}
                accent="emerald"
                label="تغيير الموقع"
              />
            </div>
          )}
        </div>

        <div className="md:col-span-6 grid grid-cols-3 sm:grid-cols-5 gap-2 sm:gap-2.5">
          {players.map((p) => {
            const theme = PLAYER_COLOR_MAP[p.color];
            const pts = state.scoresThisGame[p.id] ?? 0;
            const d = state.dancers.find((x) => x.playerId === p.id);
            const pIsDj = p.id === state.djId;
            return (
              <div
                key={p.id}
                className={`p-3 rounded-xl border text-center space-y-1 ${
                  pIsDj
                    ? 'bg-amber-500/10 border-amber-400/60'
                    : d?.eliminated
                    ? 'bg-slate-950/60 border-slate-800 opacity-60'
                    : 'bg-slate-900 border-slate-800'
                }`}
              >
                <p className="text-xs font-semibold text-slate-200 truncate">{p.name}</p>
                <p className={`font-mono-tabular text-base font-extrabold ${theme.text}`}>
                  {pts >= 0 ? `+${pts}` : pts}
                </p>
                <p className="text-[11px] text-slate-400">
                  {pIsDj ? 'المنسق' : d?.eliminated ? 'مكشوف' : 'يرقص'}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
