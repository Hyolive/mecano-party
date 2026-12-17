import type { AvatarId, PlayerColor } from '../shared/types';
import { PLAYER_COLOR_MAP } from '../utils/playerTheme';

interface PlayerAvatarProps {
  avatar: AvatarId;
  color: PlayerColor;
  size?: 'sm' | 'md' | 'lg';
  isBot?: boolean;
}

export function PlayerAvatar({ avatar, color, size = 'md', isBot = false }: PlayerAvatarProps) {
  const theme = PLAYER_COLOR_MAP[color];
  const dims =
    size === 'sm' ? 'w-9 h-9' : size === 'lg' ? 'w-14 h-14' : 'w-11 h-11';
  const iconDims =
    size === 'sm' ? 'w-5 h-5' : size === 'lg' ? 'w-8 h-8' : 'w-6 h-6';

  return (
    <div
      className={`${dims} ${theme.bgSoft} ${theme.border} border rounded-xl flex items-center justify-center shrink-0 relative`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke={theme.hex}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={iconDims}
      >
        {avatar === 'gear' && (
          <>
            <circle cx="12" cy="12" r="3.5" />
            <path d="M12 2v2.5M12 19.5V22M4.93 4.93l1.77 1.77M17.3 17.3l1.77 1.77M2 12h2.5M19.5 12H22M4.93 19.07l1.77-1.77M17.3 6.7l1.77-1.77" />
          </>
        )}
        {avatar === 'bolt' && (
          <polygon points="13 2 4 14 11 14 10 22 20 10 13 10 13 2" />
        )}
        {avatar === 'prism' && (
          <>
            <polygon points="12 3 21 19 3 19 12 3" />
            <line x1="12" y1="3" x2="12" y2="19" />
          </>
        )}
        {avatar === 'spark' && (
          <polygon points="12 2 15 9 22 12 15 15 12 22 9 15 2 12 9 9 12 2" />
        )}
        {avatar === 'core' && (
          <>
            <rect x="4" y="4" width="16" height="16" rx="4" />
            <circle cx="12" cy="12" r="3" />
          </>
        )}
      </svg>
      {isBot && (
        <span className="absolute -bottom-1 -left-1 text-[9px] font-bold bg-slate-900 text-slate-300 border border-slate-700 rounded px-1 leading-tight">
          آلي
        </span>
      )}
    </div>
  );
}
