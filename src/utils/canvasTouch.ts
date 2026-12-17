import type React from 'react';
import { useEffect, useRef } from 'react';
import type { ClientMessage } from '../shared/types';

/**
 * Caps DPR at 1.5 on coarse touch devices to keep 60fps smooth on mobile GPUs,
 * and 2.0 on desktop displays.
 */
export function getCanvasDpr(): number {
  if (typeof window === 'undefined') return 1;
  const raw = window.devicePixelRatio || 1;
  const isCoarse =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
  return Math.min(raw, isCoarse ? 1.5 : 2);
}

/**
 * Resizes a canvas backing store only when integer dimensions change,
 * preventing 60fps GPU reallocation on devices with fractional DPR.
 */
export function syncCanvasSize(
  canvas: HTMLCanvasElement,
  worldW: number,
  worldH: number
): number {
  const dpr = getCanvasDpr();
  const targetW = Math.round(worldW * dpr);
  const targetH = Math.round(worldH * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
  return dpr;
}

/**
 * Converts viewport pointer coordinates to clamped world coordinates.
 */
export function clientToWorld(
  canvas: HTMLCanvasElement | null,
  clientX: number,
  clientY: number,
  worldW: number,
  worldH: number,
  padX = 24,
  padY = 24
): { x: number; y: number } {
  if (!canvas) return { x: worldW / 2, y: worldH / 2 };
  const rect = canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return { x: worldW / 2, y: worldH / 2 };
  const x = ((clientX - rect.left) / rect.width) * worldW;
  const y = ((clientY - rect.top) / rect.height) * worldH;
  return {
    x: Math.max(padX, Math.min(worldW - padX, x)),
    y: Math.max(padY, Math.min(worldH - padY, y)),
  };
}

/**
 * Throttles and deduplicates directional moveInput packets (instant on stop).
 */
export function createMoveInputDispatcher(send: (msg: ClientMessage) => void) {
  let lastDx = 0;
  let lastDy = 0;
  let lastSentAt = 0;

  return {
    sendMove(dx: number, dy: number) {
      const isStop = dx === 0 && dy === 0;
      if (isStop) {
        if (lastDx !== 0 || lastDy !== 0) {
          lastDx = 0;
          lastDy = 0;
          lastSentAt = performance.now();
          send({ type: 'game:moveInput', dx: 0, dy: 0 });
        }
        return;
      }

      const now = performance.now();
      if (now - lastSentAt < 30) return;
      if (Math.abs(dx - lastDx) > 0.025 || Math.abs(dy - lastDy) > 0.025) {
        lastDx = dx;
        lastDy = dy;
        lastSentAt = now;
        send({ type: 'game:moveInput', dx, dy });
      }
    },
    reset() {
      lastDx = 0;
      lastDy = 0;
      lastSentAt = 0;
    },
  };
}

export interface CanvasPointerOptions {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  worldW: number;
  worldH: number;
  padX?: number;
  padY?: number;
  isAimer: boolean;
  canAct: boolean;
  canMove: boolean;
  smoothAimRef?: React.MutableRefObject<{ x: number; y: number }>;
  onAim?: (x: number, y: number) => void;
  onAct?: (x: number, y: number) => void;
  onMove?: (dx: number, dy: number) => void;
  resetKey?: string | number | boolean;
}

/**
 * Unified mouse + touch pointer controller for canvas mini-games:
 * - Aimers on mouse: hover to aim, click to act immediately.
 * - Aimers on touch: touch & drag to aim smoothly, release to act.
 * - Movers on touch: drag anywhere on the canvas like a virtual stick.
 */
export function useCanvasPointerController(opts: CanvasPointerOptions) {
  const optsRef = useRef(opts);
  optsRef.current = opts;

  const touchAimActiveRef = useRef<{ active: boolean; pointerId: number | null }>({
    active: false,
    pointerId: null,
  });
  const touchMoveRef = useRef<{
    active: boolean;
    pointerId: number | null;
    originX: number;
    originY: number;
  }>({ active: false, pointerId: null, originX: 0, originY: 0 });
  const lastAimSentAtRef = useRef(0);

  useEffect(() => {
    touchAimActiveRef.current = { active: false, pointerId: null };
    if (touchMoveRef.current.active) {
      touchMoveRef.current = { active: false, pointerId: null, originX: 0, originY: 0 };
      optsRef.current.onMove?.(0, 0);
    }
  }, [opts.resetKey, opts.isAimer]);

  const toWorld = (clientX: number, clientY: number) => {
    const o = optsRef.current;
    return clientToWorld(
      o.canvasRef.current,
      clientX,
      clientY,
      o.worldW,
      o.worldH,
      o.padX ?? 24,
      o.padY ?? 24
    );
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const o = optsRef.current;
    e.preventDefault();

    if (o.isAimer) {
      if (!o.canAct) return;
      const { x, y } = toWorld(e.clientX, e.clientY);
      if (o.smoothAimRef) o.smoothAimRef.current = { x, y };
      if (e.pointerType === 'mouse') {
        o.onAim?.(x, y);
        o.onAct?.(x, y);
        return;
      }
      touchAimActiveRef.current = { active: true, pointerId: e.pointerId };
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore synthetic event capture errors
      }
      o.onAim?.(x, y);
      return;
    }

    if (!o.canMove || !o.onMove) return;
    touchMoveRef.current = {
      active: true,
      pointerId: e.pointerId,
      originX: e.clientX,
      originY: e.clientY,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic event capture errors
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const o = optsRef.current;
    if (o.isAimer) {
      const isTouchAim =
        touchAimActiveRef.current.active && touchAimActiveRef.current.pointerId === e.pointerId;
      if (e.pointerType !== 'mouse' && !isTouchAim) return;
      const { x, y } = toWorld(e.clientX, e.clientY);
      if (isTouchAim && o.smoothAimRef) {
        o.smoothAimRef.current = { x, y };
      }
      const now = performance.now();
      if (now - lastAimSentAtRef.current < 45) return;
      lastAimSentAtRef.current = now;
      o.onAim?.(x, y);
      return;
    }

    if (touchMoveRef.current.active && touchMoveRef.current.pointerId === e.pointerId) {
      const rawX = e.clientX - touchMoveRef.current.originX;
      const rawY = e.clientY - touchMoveRef.current.originY;
      const dist = Math.hypot(rawX, rawY);
      const maxDrag = 36;
      if (dist < 4) {
        o.onMove?.(0, 0);
        return;
      }
      const clamped = Math.min(maxDrag, dist);
      o.onMove?.((rawX / dist) * (clamped / maxDrag), (rawY / dist) * (clamped / maxDrag));
    }
  };

  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const o = optsRef.current;
    if (
      o.isAimer &&
      touchAimActiveRef.current.active &&
      touchAimActiveRef.current.pointerId === e.pointerId
    ) {
      touchAimActiveRef.current = { active: false, pointerId: null };
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }
      if (!o.canAct) return;
      const { x, y } = toWorld(e.clientX, e.clientY);
      if (o.smoothAimRef) o.smoothAimRef.current = { x, y };
      o.onAim?.(x, y);
      o.onAct?.(x, y);
      return;
    }

    if (touchMoveRef.current.active && touchMoveRef.current.pointerId === e.pointerId) {
      touchMoveRef.current = { active: false, pointerId: null, originX: 0, originY: 0 };
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }
      o.onMove?.(0, 0);
    }
  };

  const onPointerCancel = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (touchAimActiveRef.current.pointerId === e.pointerId) {
      touchAimActiveRef.current = { active: false, pointerId: null };
    }
    if (touchMoveRef.current.pointerId === e.pointerId) {
      touchMoveRef.current = { active: false, pointerId: null, originX: 0, originY: 0 };
      optsRef.current.onMove?.(0, 0);
    }
  };

  return {
    touchAimActiveRef,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel,
    },
  };
}

