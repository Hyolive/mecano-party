import React, { useEffect, useRef, useState } from 'react';
import { Eye, Gem, ScanLine, Shield } from 'lucide-react';
import type { ClientMessage, MuseumState, Player } from '../../shared/types';
import { PLAYER_COLOR_MAP } from '../../utils/playerTheme';
import { PlayerAvatar } from '../PlayerAvatar';
import { TouchJoystick } from '../TouchJoystick';
import { OnScreenControls } from '../OnScreenControls';
import { soundFX } from '../../utils/sound';

interface MuseumGameProps {
  state: MuseumState;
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

interface ScanPulse {
  x: number;
  y: number;
  age: number;
  hit: boolean;
}

export function MuseumGame({ state, players, youId, send }: MuseumGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  const playersRef = useRef(players);
  playersRef.current = players;

  const youIdRef = useRef(youId);
  youIdRef.current = youId;

  const isChief = state.chiefId === youId;
  const isChiefRef = useRef(isChief);
  isChiefRef.current = isChief;

  const sendRef = useRef(send);
  sendRef.current = send;

  const smoothThievesRef = useRef<Map<string, { x: number; y: number }>>(new Map());
  const smoothAimRef = useRef({ x: 400, y: 260 });
  const pulsesRef = useRef<ScanPulse[]>([]);
  const lastScanIdRef = useRef(0);
  const prevDiamondTotalRef = useRef(0);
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
    smoothThievesRef.current.clear();
    pulsesRef.current = [];
    prevDiamondTotalRef.current = 0;
  }, [state.turnIndex]);

  useEffect(() => {
    const totalDiamonds = state.thieves.reduce((sum, th) => sum + th.diamonds, 0);
    if (totalDiamonds > prevDiamondTotalRef.current) {
      prevDiamondTotalRef.current = totalDiamonds;
      soundFX.playCoin();
    }
  }, [state.thieves]);

  useEffect(() => {
    if (!state.lastScan || state.lastScan.scanId === lastScanIdRef.current) return;
    lastScanIdRef.current = state.lastScan.scanId;
    pulsesRef.current.push({
      x: state.lastScan.x,
      y: state.lastScan.y,
      age: 0,
      hit: Boolean(state.lastScan.hitName),
    });
    soundFX.playZap();
    if (state.lastScan.hitName) {
      setTimeout(() => soundFX.playSuccess(), 80);
    }
  }, [state.lastScan]);

  useEffect(() => {
    const computeAndSend = () => {
      if (isChiefRef.current) return;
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
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== WORLD_W * dpr || canvas.height !== WORLD_H * dpr) {
        canvas.width = WORLD_W * dpr;
        canvas.height = WORLD_H * dpr;
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      const st = stateRef.current;

      // 1. Marble Museum Floor
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, WORLD_W, WORLD_H);

      for (let x = 0; x < WORLD_W; x += 64) {
        for (let y = 0; y < WORLD_H; y += 64) {
          ctx.fillStyle = (x / 64 + y / 64) % 2 === 0 ? '#111c33' : '#0c1526';
          ctx.fillRect(x, y, 64, 64);
        }
      }

      // Velvet museum ropes & border frame
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.25)';
      ctx.lineWidth = 4;
      ctx.strokeRect(18, 18, WORLD_W - 36, WORLD_H - 36);

      // 2. Security Camera Sweeping Cones from top & bottom wall mounts
      smoothAimRef.current.x += (st.aimX - smoothAimRef.current.x) * 0.35;
      smoothAimRef.current.y += (st.aimY - smoothAimRef.current.y) * 0.35;
      const ax = smoothAimRef.current.x;
      const ay = smoothAimRef.current.y;

      const camMounts = [
        { x: 400, y: 22 },
        { x: 400, y: WORLD_H - 22 },
      ];
      for (const cam of camMounts) {
        const ang = Math.atan2(ay - cam.y, ax - cam.x);
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(cam.x, cam.y);
        ctx.arc(cam.x, cam.y, 440, ang - 0.22, ang + 0.22);
        ctx.closePath();
        ctx.fillStyle = 'rgba(244, 63, 94, 0.08)';
        ctx.fill();
        ctx.restore();

        // Camera dome icon
        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.arc(cam.x, cam.y, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f43f5e';
        ctx.beginPath();
        ctx.arc(cam.x, cam.y, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // 3. Jewel Pedestals
      for (const ped of st.pedestals) {
        ctx.save();
        ctx.translate(ped.x, ped.y);

        // Pedestal base
        ctx.fillStyle = '#1e293b';
        ctx.strokeStyle = ped.active ? '#38bdf8' : '#334155';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(-22, -22, 44, 44, 8);
        ctx.fill();
        ctx.stroke();

        if (ped.active) {
          const pulse = 1 + Math.sin(t * 5 + ped.id) * 0.1;
          ctx.scale(pulse, pulse);
          ctx.fillStyle = '#38bdf8';
          ctx.beginPath();
          ctx.moveTo(0, -13);
          ctx.lineTo(12, 0);
          ctx.lineTo(0, 13);
          ctx.lineTo(-12, 0);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = '#e0f2fe';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        } else {
          ctx.fillStyle = '#475569';
          ctx.font = '700 10px Cairo, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('مسروق', 0, 4);
        }
        ctx.restore();
      }

      // 4. Marble Cover Statues (safe hideouts)
      for (const s of st.statues) {
        ctx.save();
        ctx.translate(s.x, s.y);

        // Safe zone ring
        ctx.beginPath();
        ctx.arc(0, 0, s.radius + 14, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(16, 185, 129, 0.09)';
        ctx.fill();
        ctx.setLineDash([5, 5]);
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.45)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.setLineDash([]);

        // Statue plinth
        ctx.fillStyle = '#334155';
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, s.radius * 0.68, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#cbd5e1';
        ctx.font = '700 11px Cairo, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('تمثال مخبأ', 0, 4);
        ctx.restore();
      }

      // 5. Thieves (skip hidden thieves masked at -999 for Chief)
      for (const th of st.thieves) {
        if (th.x < 0 || th.y < 0) continue;
        let sm = smoothThievesRef.current.get(th.playerId);
        if (!sm) {
          sm = { x: th.x, y: th.y };
          smoothThievesRef.current.set(th.playerId, sm);
        } else {
          sm.x += (th.x - sm.x) * 0.42;
          sm.y += (th.y - sm.y) * 0.42;
        }

        const pl = playersRef.current.find((p) => p.id === th.playerId);
        const hex = pl ? HEX_BY_COLOR[pl.color] : '#94a3b8';
        const isMe = th.playerId === youIdRef.current;

        ctx.save();
        ctx.translate(sm.x, sm.y);
        ctx.globalAlpha = th.caught ? 0.35 : th.hidden ? 0.65 : 1;

        ctx.beginPath();
        ctx.arc(0, 0, 15, 0, Math.PI * 2);
        ctx.fillStyle = th.caught ? '#e11d48' : hex;
        ctx.fill();
        ctx.lineWidth = isMe ? 3 : 2;
        ctx.strokeStyle = th.hidden ? '#34d399' : '#f8fafc';
        ctx.stroke();

        // Thief mask visor
        ctx.fillStyle = '#020617';
        ctx.fillRect(-9, -6, 18, 6);

        if (pl) {
          ctx.fillStyle = '#f8fafc';
          ctx.font = '700 11px Cairo, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(isMe ? `${pl.name} (أنت)` : pl.name, 0, -21);
        }
        ctx.restore();
      }

      // 6. Laser lockdown pulses
      for (let i = pulsesRef.current.length - 1; i >= 0; i--) {
        const p = pulsesRef.current[i];
        p.age += 1;
        if (p.age > 28) {
          pulsesRef.current.splice(i, 1);
          continue;
        }
        const prog = p.age / 28;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 12 + prog * 48, 0, Math.PI * 2);
        ctx.strokeStyle = p.hit ? '#34d399' : '#f43f5e';
        ctx.globalAlpha = 1 - prog;
        ctx.lineWidth = 3.5;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // 7. Chief Security Laser Reticle
      ctx.save();
      ctx.translate(ax, ay);
      ctx.strokeStyle = isChiefRef.current ? 'rgba(244, 63, 94, 0.9)' : 'rgba(244, 63, 94, 0.4)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 56, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-14, 0);
      ctx.lineTo(14, 0);
      ctx.moveTo(0, -14);
      ctx.lineTo(0, 14);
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
      x: Math.max(25, Math.min(WORLD_W - 25, ((clientX - rect.left) / rect.width) * WORLD_W)),
      y: Math.max(25, Math.min(WORLD_H - 25, ((clientY - rect.top) / rect.height) * WORLD_H)),
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isChief) return;
    const now = performance.now();
    if (now - lastAimSentAtRef.current < 50) return;
    lastAimSentAtRef.current = now;
    const { x, y } = toWorld(e.clientX, e.clientY);
    send({ type: 'game:museumAim', x, y });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isChief || state.scansLeft <= 0 || nowMs < state.scanCooldownUntil) return;
    e.preventDefault();
    const { x, y } = toWorld(e.clientX, e.clientY);
    smoothAimRef.current = { x, y };
    send({ type: 'game:museumAim', x, y });
    send({ type: 'game:museumScan', x, y });
  };

  const handleJoyMove = (nx: number, ny: number) => {
    if (isChief) return;
    joyRef.current = { dx: nx, dy: ny };
    send({ type: 'game:moveInput', dx: nx, dy: ny });
  };

  const chief = players.find((p) => p.id === state.chiefId);
  const myThief = state.thieves.find((th) => th.playerId === youId);
  const secondsLeft = Math.ceil(state.timeLeftMs / 1000);

  return (
    <div className="max-w-5xl mx-auto px-2.5 sm:px-6 py-2.5 sm:py-5 space-y-2.5 sm:space-y-4 pb-36 md:pb-24">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4">
        <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
          {chief && <PlayerAvatar avatar={chief.avatar} color={chief.color} size="sm" isBot={chief.isBot} />}
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-semibold text-amber-400">
              الدور <span className="font-mono-tabular">{state.turnIndex + 1}</span> من{' '}
              <span className="font-mono-tabular">{state.totalTurns}</span> ·{' '}
              {isChief
                ? 'أنت قائد الأمن!'
                : myThief?.caught
                ? 'تم القبض عليك!'
                : myThief?.hidden
                ? 'مختبئ خلف التمثال!'
                : 'مكشوف في القاعة — اسرق أو اختبئ!'}
            </p>
            <h2 className="font-display text-base sm:text-xl font-extrabold text-slate-50 truncate">
              {isChief
                ? 'راقب المنصات واضغط لإطلاق المسح الليزري (+55 نقطة)!'
                : myThief?.caught
                ? 'تم توقيفك — سينتقل الدور قريباً…'
                : 'اسرق الألماس الأزرق (+35) واختبئ خلف التماثيل الخضراء!'}
            </h2>
          </div>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-2.5 sm:gap-4 shrink-0">
          <div className="px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl bg-slate-950 border border-slate-800">
            <p className="text-[10px] sm:text-[11px] text-slate-400 mb-0.5">نبضات الإغلاق</p>
            <div dir="ltr" className="flex items-center gap-1.5">
              {Array.from({ length: 5 }).map((_, i) => (
                <ScanLine
                  key={i}
                  className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${i < state.scansLeft ? 'text-rose-400' : 'text-slate-700'}`}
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

      <div className="relative rounded-2xl overflow-hidden border-2 border-slate-800 bg-slate-950">
        <canvas
          ref={canvasRef}
          onContextMenu={(e) => e.preventDefault()}
          onPointerMove={handlePointerMove}
          onPointerDown={handlePointerDown}
          className={`w-full aspect-[5/3] max-h-[52dvh] md:max-h-none block touch-none select-none ${isChief ? 'cursor-crosshair' : 'cursor-default'}`}
        />

        {state.lastScan?.hitName && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl border bg-emerald-950/90 border-emerald-400 text-emerald-200 text-[11px] sm:text-sm font-bold pointer-events-none whitespace-nowrap">
            قبض القائد على {state.lastScan.hitName}! (+55 نقطة)
          </div>
        )}
      </div>

      <OnScreenControls
        showJoystick={!isChief && !myThief?.caught}
        onMove={handleJoyMove}
        disabled={Boolean(myThief?.caught)}
        accent="emerald"
        label="تحريك اللص"
      />

      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 sm:gap-4 items-center">
        <div className="hidden md:flex md:col-span-5 bg-slate-900 border border-slate-800 rounded-2xl p-3 sm:p-4 items-center justify-between gap-3">
          {isChief ? (
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-rose-500/15 border border-rose-400/40 flex items-center justify-center text-rose-300 shrink-0">
                <Eye className="w-6 h-6" />
              </div>
              <div>
                <p className="font-display font-bold text-sm text-slate-100">غرفة المراقبة</p>
                <p className="text-xs text-slate-400">
                  اللصوص خلف التماثيل غير مرئيين — اصطدهم فور تحركهم!
                </p>
              </div>
            </div>
          ) : (
            <>
              <div className="space-y-1">
                <p className="font-display font-bold text-sm text-slate-100 flex items-center gap-1.5">
                  {myThief?.hidden ? (
                    <Shield className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <Gem className="w-4 h-4 text-sky-400" />
                  )}
                  <span>{myThief?.hidden ? 'أنت مخفي تماماً' : 'تحرك بحذر!'}</span>
                </p>
                <p className="text-xs text-slate-400">
                  الماس المسروق: <span className="font-mono-tabular text-sky-300 font-bold">{myThief?.diamonds ?? 0}</span>
                </p>
              </div>
              <TouchJoystick
                onMove={handleJoyMove}
                disabled={Boolean(myThief?.caught)}
                accent="emerald"
                label="تحريك اللص"
              />
            </>
          )}
        </div>

        <div className="md:col-span-7 grid grid-cols-3 sm:grid-cols-5 gap-2 sm:gap-2.5">
          {players.map((p) => {
            const theme = PLAYER_COLOR_MAP[p.color];
            const pts = state.scoresThisGame[p.id] ?? 0;
            const th = state.thieves.find((x) => x.playerId === p.id);
            const pIsChief = p.id === state.chiefId;
            return (
              <div
                key={p.id}
                className={`p-3 rounded-xl border text-center space-y-1 ${
                  pIsChief
                    ? 'bg-rose-500/10 border-rose-400/60'
                    : th?.caught
                    ? 'bg-slate-950/60 border-slate-800 opacity-60'
                    : 'bg-slate-900 border-slate-800'
                }`}
              >
                <p className="text-xs font-semibold text-slate-200 truncate">{p.name}</p>
                <p className={`font-mono-tabular text-base font-extrabold ${theme.text}`}>
                  {pts >= 0 ? `+${pts}` : pts}
                </p>
                <p className="text-[11px] text-slate-400">
                  {pIsChief ? 'الأمن' : th?.caught ? 'مقبوض' : 'لص حر'}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
