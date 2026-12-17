import type { ReactNode } from 'react';
import { TouchJoystick } from './TouchJoystick';

interface OnScreenControlsProps {
  showJoystick?: boolean;
  onMove?: (dx: number, dy: number) => void;
  disabled?: boolean;
  accent?: 'amber' | 'emerald' | 'sky';
  label?: string;
  action?: ReactNode;
  children?: ReactNode;
}

export function OnScreenControls({
  showJoystick = false,
  onMove,
  disabled = false,
  accent = 'amber',
  label,
  action,
  children,
}: OnScreenControlsProps) {
  if (!showJoystick && !action && !children) return null;

  return (
    <div
      dir="ltr"
      className="md:hidden touch-controls-overlay fixed inset-x-0 bottom-0 z-40 pointer-events-none px-3 pt-4 bg-gradient-to-t from-slate-950 via-slate-950/55 to-transparent pb-[max(0.75rem,env(safe-area-inset-bottom))]"
    >
      {children ? <div className="pointer-events-auto mb-2">{children}</div> : null}
      <div className="flex items-end justify-between gap-3">
        <div className="pointer-events-auto">
          {showJoystick && onMove ? (
            <TouchJoystick
              onMove={onMove}
              disabled={disabled}
              accent={accent}
              label={label}
              size="lg"
            />
          ) : null}
        </div>
        {action ? <div className="pointer-events-auto mb-1">{action}</div> : <div />}
      </div>
    </div>
  );
}
