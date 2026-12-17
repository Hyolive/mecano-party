import type { AvatarId, PlayerColor } from '../shared/types';

export const PLAYER_COLOR_MAP: Record<
  PlayerColor,
  {
    label: string;
    bg: string;
    bgSoft: string;
    text: string;
    border: string;
    bar: string;
    hex: string;
  }
> = {
  amber: {
    label: 'كهرماني',
    bg: 'bg-amber-400',
    bgSoft: 'bg-amber-400/15',
    text: 'text-amber-300',
    border: 'border-amber-400/40',
    bar: 'bg-amber-400',
    hex: '#fbbf24',
  },
  emerald: {
    label: 'زمردي',
    bg: 'bg-emerald-400',
    bgSoft: 'bg-emerald-400/15',
    text: 'text-emerald-300',
    border: 'border-emerald-400/40',
    bar: 'bg-emerald-400',
    hex: '#34d399',
  },
  sky: {
    label: 'سماوي',
    bg: 'bg-sky-400',
    bgSoft: 'bg-sky-400/15',
    text: 'text-sky-300',
    border: 'border-sky-400/40',
    bar: 'bg-sky-400',
    hex: '#38bdf8',
  },
  rose: {
    label: 'مرجاني',
    bg: 'bg-rose-400',
    bgSoft: 'bg-rose-400/15',
    text: 'text-rose-300',
    border: 'border-rose-400/40',
    bar: 'bg-rose-400',
    hex: '#fb7185',
  },
  violet: {
    label: 'بنفسجي',
    bg: 'bg-violet-400',
    bgSoft: 'bg-violet-400/15',
    text: 'text-violet-300',
    border: 'border-violet-400/40',
    bar: 'bg-violet-400',
    hex: '#a78bfa',
  },
};

export const AVATAR_OPTIONS: Array<{ id: AvatarId; label: string }> = [
  { id: 'gear', label: 'ترس' },
  { id: 'bolt', label: 'برق' },
  { id: 'prism', label: 'منشور' },
  { id: 'spark', label: 'نجمة' },
  { id: 'core', label: 'نواة' },
];
