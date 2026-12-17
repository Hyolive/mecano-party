import type { ReactionPayload } from '../shared/types';
import { soundFX } from '../utils/sound';

interface ReactionBarProps {
  reactions: ReactionPayload[];
  onReact: (emoji: string) => void;
  hideOnMobile?: boolean;
}

const REACTION_EMOJIS = ['🔥', '😂', '😱', '👏', '💥', '👑'];

export function ReactionBar({ reactions, onReact, hideOnMobile = false }: ReactionBarProps) {
  return (
    <div className={hideOnMobile ? 'max-md:hidden desktop-controls-card' : undefined}>
      {/* Floating live reactions */}
      <div
        className="fixed bottom-16 left-3 sm:bottom-20 sm:left-6 z-40 pointer-events-none flex flex-col items-start gap-2"
        aria-live="polite"
      >
        {reactions.map((r) => (
          <div
            key={r.id}
            className="animate-reaction-float bg-slate-900/95 border border-slate-700 px-3 py-1.5 rounded-xl shadow-lg flex items-center gap-2 text-sm"
          >
            <span className="text-lg">{r.emoji}</span>
            <span className="font-semibold text-slate-200 text-xs">{r.playerName}</span>
          </div>
        ))}
      </div>

      {/* Bottom reaction dock */}
      <div className="fixed bottom-2.5 sm:bottom-4 left-1/2 -translate-x-1/2 z-30 bg-slate-900/95 backdrop-blur border border-slate-800 rounded-xl px-1.5 sm:px-2.5 py-1 sm:py-1.5 flex items-center gap-0.5 sm:gap-1 shadow-xl">
        {REACTION_EMOJIS.map((emoji) => (
          <button
            key={emoji}
            type="button"
            onPointerDown={() => {
              soundFX.playClick();
              onReact(emoji);
            }}
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg hover:bg-slate-800 active:scale-90 transition-transform flex items-center justify-center text-base sm:text-lg cursor-pointer select-none touch-manipulation"
            aria-label={`تفاعل برمز ${emoji}`}
          >
            {emoji}
          </button>
        ))}
      </div>
    </div>
  );
}
