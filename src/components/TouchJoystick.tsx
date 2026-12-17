import React, { useRef, useState } from 'react';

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
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [active, setActive] = useState(false);
  const activePointerIdRef = useRef<number | null>(null);
  const style = ACCENT_STYLES[accent];

  const reset = () => {
    activePointerIdRef.current = null;
    setActive(false);
    setKnob({ x: 0, y: 0 });
    onMove(0, 0);
  };

  const updateFromPointer = (el: HTMLDivElement, clientX: number, clientY: number) => {
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;
    const rawX = clientX - cx;
    const rawY = clientY - cy;
    const dist = Math.hypot(rawX, rawY);
    if (dist < 4) {
      setKnob({ x: 0, y: 0 });
      onMove(0, 0);
      return;
    }
    const clamped = Math.min(maxR, dist);
    const nx = (rawX / dist) * (clamped / maxR);
    const ny = (rawY / dist) * (clamped / maxR);
    setKnob({ x: (rawX / dist) * clamped, y: (rawY / dist) * clamped });
    onMove(nx, ny);
  };

  return (
    <div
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
        className={`${
          size === 'lg' ? 'w-14 h-14' : 'w-11 h-11 sm:w-10 sm:h-10'
        } rounded-full border-2 pointer-events-none transition-transform duration-75 ${
          active ? style.knobActive : style.knob
        }`}
        style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
      />
    </div>
  );
}
