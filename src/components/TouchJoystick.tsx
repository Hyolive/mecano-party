import React, { useCallback, useEffect, useRef, useState } from 'react';

interface TouchJoystickProps {
  onMove: (dx: number, dy: number) => void;
  disabled?: boolean;
  accent?: 'amber' | 'emerald' | 'sky';
  label?: string;
  size?: 'md' | 'lg';
}

const ACCENT_STYLES = {
  amber: {
    knob: 'bg-amber-400 border-amber-200 shadow-[0_0_16px_rgba(251,191,36,0.35)]',
    knobActive: 'bg-amber-300 border-white scale-105 shadow-[0_0_22px_rgba(251,191,36,0.65)]',
    ring: 'border-amber-400/50',
  },
  emerald: {
    knob: 'bg-emerald-400 border-emerald-200 shadow-[0_0_16px_rgba(52,211,153,0.35)]',
    knobActive: 'bg-emerald-300 border-white scale-105 shadow-[0_0_22px_rgba(52,211,153,0.65)]',
    ring: 'border-emerald-400/50',
  },
  sky: {
    knob: 'bg-sky-400 border-sky-200 shadow-[0_0_16px_rgba(56,189,248,0.35)]',
    knobActive: 'bg-sky-300 border-white scale-105 shadow-[0_0_22px_rgba(56,189,248,0.65)]',
    ring: 'border-sky-400/50',
  },
};

export function TouchJoystick({
  onMove,
  disabled = false,
  accent = 'amber',
  label = 'عصا التحكم باللمس',
  size = 'md',
}: TouchJoystickProps) {
  const [active, setActive] = useState(false);
  const activePointerIdRef = useRef<number | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const knobRef = useRef<HTMLDivElement | null>(null);
  const lastEmitRef = useRef<{ dx: number; dy: number; at: number }>({ dx: 0, dy: 0, at: 0 });
  const onMoveRef = useRef(onMove);
  onMoveRef.current = onMove;
  const style = ACCENT_STYLES[accent];

  const setKnobTransform = useCallback((x: number, y: number) => {
    if (knobRef.current) {
      knobRef.current.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    }
  }, []);

  const emitMove = useCallback((dx: number, dy: number, force = false) => {
    const isStop = dx === 0 && dy === 0;
    const now = performance.now();
    const prev = lastEmitRef.current;
    if (isStop) {
      if (prev.dx !== 0 || prev.dy !== 0 || force) {
        lastEmitRef.current = { dx: 0, dy: 0, at: now };
        onMoveRef.current(0, 0);
      }
      return;
    }
    if (!force && now - prev.at < 30) return;
    if (force || Math.abs(dx - prev.dx) > 0.025 || Math.abs(dy - prev.dy) > 0.025) {
      lastEmitRef.current = { dx, dy, at: now };
      onMoveRef.current(dx, dy);
    }
  }, []);

  const reset = useCallback(() => {
    activePointerIdRef.current = null;
    setActive(false);
    setKnobTransform(0, 0);
    emitMove(0, 0, true);
  }, [emitMove, setKnobTransform]);

  const updateFromPointer = useCallback((el: HTMLDivElement, clientX: number, clientY: number) => {
    const rect = el.getBoundingClientRect();
    const maxR = rect.width * 0.36;
    if (maxR <= 0) return;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const rawX = clientX - cx;
    const rawY = clientY - cy;
    const dist = Math.hypot(rawX, rawY);
    if (dist < 4) {
      setKnobTransform(0, 0);
      emitMove(0, 0);
      return;
    }
    const clamped = Math.min(maxR, dist);
    const nx = (rawX / dist) * (clamped / maxR);
    const ny = (rawY / dist) * (clamped / maxR);
    setKnobTransform((rawX / dist) * clamped, (rawY / dist) * clamped);
    emitMove(nx, ny);
  }, [emitMove, setKnobTransform]);

  useEffect(() => {
    if (disabled && activePointerIdRef.current !== null) {
      reset();
    }
  }, [disabled, reset]);

  useEffect(() => {
    if (!active) return;

    const onWinMove = (e: PointerEvent) => {
      if (disabled || activePointerIdRef.current !== e.pointerId || !rootRef.current) return;
      if (e.target === rootRef.current) return;
      updateFromPointer(rootRef.current, e.clientX, e.clientY);
    };

    const onWinEnd = (e: PointerEvent) => {
      if (activePointerIdRef.current === e.pointerId) {
        reset();
      }
    };

    window.addEventListener('pointermove', onWinMove);
    window.addEventListener('pointerup', onWinEnd);
    window.addEventListener('pointercancel', onWinEnd);
    return () => {
      window.removeEventListener('pointermove', onWinMove);
      window.removeEventListener('pointerup', onWinEnd);
      window.removeEventListener('pointercancel', onWinEnd);
    };
  }, [active, disabled, reset, updateFromPointer]);

  return (
    <div
      ref={rootRef}
      role="application"
      aria-label={label}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        if (disabled) return;
        e.preventDefault();
        activePointerIdRef.current = e.pointerId;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Ignore pointer capture errors on synthetic events
        }
        setActive(true);
        updateFromPointer(e.currentTarget, e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (disabled || activePointerIdRef.current !== e.pointerId) return;
        e.preventDefault();
        updateFromPointer(e.currentTarget, e.clientX, e.clientY);
      }}
      onPointerUp={(e) => {
        if (activePointerIdRef.current === e.pointerId) {
          reset();
        }
      }}
      onPointerCancel={(e) => {
        if (activePointerIdRef.current === e.pointerId) {
          reset();
        }
      }}
      onLostPointerCapture={() => {
        if (activePointerIdRef.current !== null) {
          reset();
        }
      }}
      className={`relative ${
        size === 'lg' ? 'w-32 h-32' : 'w-28 h-28 sm:w-24 sm:h-24'
      } rounded-full bg-slate-950 border-2 shrink-0 touch-none select-none flex items-center justify-center transition-colors ${
        disabled
          ? 'opacity-40 border-slate-800 cursor-not-allowed'
          : active
          ? `${style.ring} cursor-grabbing`
          : 'border-slate-700 cursor-grab'
      }`}
    >
      {/* Directional guide ring & crosshairs */}
      <div className="absolute inset-2.5 rounded-full border border-dashed border-slate-800 pointer-events-none" />
      <div className="absolute w-full h-px bg-slate-800/70 pointer-events-none" />
      <div className="absolute h-full w-px bg-slate-800/70 pointer-events-none" />

      {/* Movable thumb knob */}
      <div
        ref={knobRef}
        className={`${
          size === 'lg' ? 'w-14 h-14' : 'w-11 h-11 sm:w-10 sm:h-10'
        } rounded-full border-2 pointer-events-none will-change-transform ${
          active ? style.knobActive : style.knob
        }`}
        style={{ transform: 'translate3d(0px, 0px, 0)' }}
      />
    </div>
  );
}
