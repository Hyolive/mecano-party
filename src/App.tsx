import { useEffect, useState } from 'react';
import { LogOut, Maximize2, Minimize2, Volume2, VolumeX } from 'lucide-react';
import { MINI_GAME_CATALOG } from './shared/types';
import { usePartySocket } from './hooks/usePartySocket';
import { soundFX } from './utils/sound';
import { HomeView } from './components/HomeView';
import { LobbyView } from './components/LobbyView';
import { RoundTransition } from './components/RoundTransition';
import { ReactionBar } from './components/ReactionBar';
import { BombGame } from './components/games/BombGame';
import { ScannerGame } from './components/games/ScannerGame';
import { ChronoGame } from './components/games/ChronoGame';
import { ChestsGame } from './components/games/ChestsGame';
import { MemoryGame } from './components/games/MemoryGame';
import { ReflexGame } from './components/games/ReflexGame';
import { FishingGame } from './components/games/FishingGame';
import { ArenaGame } from './components/games/ArenaGame';
import { NpcGame } from './components/games/NpcGame';
import { CrowdGame } from './components/games/CrowdGame';
import { SumoGame } from './components/games/SumoGame';
import { KitchenGame } from './components/games/KitchenGame';
import { LanternGame } from './components/games/LanternGame';
import { SniperGame } from './components/games/SniperGame';
import { MuseumGame } from './components/games/MuseumGame';
import { DuelGame } from './components/games/DuelGame';
import { DanceGame } from './components/games/DanceGame';
import { KartGame } from './components/games/KartGame';
import { AuctionGame } from './components/games/AuctionGame';

function getInitialRoomCodeFromUrl(): string {
  if (typeof window === 'undefined') return '';
  const params = new URLSearchParams(window.location.search);
  return (params.get('room') || '').trim().toUpperCase().slice(0, 4);
}

export default function App() {
  const { connected, snapshot, youId, error, reactions, sessionToken, clearError, send } =
    usePartySocket();
  const [muted, setMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [initialRoomCode] = useState(getInitialRoomCodeFromUrl);

  const fullscreenSupported =
    typeof document !== 'undefined' &&
    Boolean(
      document.fullscreenEnabled ||
        (document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> })
          .webkitRequestFullscreen
    );

  useEffect(() => {
    soundFX.muted = muted;
  }, [muted]);

  useEffect(() => {
    const syncFs = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      setIsFullscreen(Boolean(doc.fullscreenElement || doc.webkitFullscreenElement));
    };
    document.addEventListener('fullscreenchange', syncFs);
    document.addEventListener('webkitfullscreenchange', syncFs);
    return () => {
      document.removeEventListener('fullscreenchange', syncFs);
      document.removeEventListener('webkitfullscreenchange', syncFs);
    };
  }, []);

  const toggleFullscreen = () => {
    soundFX.playClick();
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void>;
    };
    const el = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void>;
    };
    if (doc.fullscreenElement || doc.webkitFullscreenElement) {
      if (doc.exitFullscreen) {
        doc.exitFullscreen().catch(() => {});
      } else if (doc.webkitExitFullscreen) {
        doc.webkitExitFullscreen().catch(() => {});
      }
    } else if (el.requestFullscreen) {
      el.requestFullscreen().catch(() => {});
    } else if (el.webkitRequestFullscreen) {
      el.webkitRequestFullscreen().catch(() => {});
    }
  };

  const toggleMute = () => {
    setMuted((prev) => {
      const next = !prev;
      soundFX.muted = next;
      if (!next) soundFX.playClick();
      return next;
    });
  };

  if (!snapshot || !youId) {
    return (
      <HomeView
        connected={connected}
        initialRoomCode={initialRoomCode}
        error={error}
        muted={muted}
        fullscreenSupported={fullscreenSupported}
        isFullscreen={isFullscreen}
        onToggleFullscreen={toggleFullscreen}
        onToggleMute={toggleMute}
        onClearError={clearError}
        onCreateRoom={(playerName, avatar) =>
          send({ type: 'room:create', playerName, avatar, sessionToken })
        }
        onJoinRoom={(code, playerName, avatar) =>
          send({ type: 'room:join', code, playerName, avatar, sessionToken })
        }
      />
    );
  }

  const currentGame = snapshot.currentGameId ? MINI_GAME_CATALOG[snapshot.currentGameId] : null;
  const me = snapshot.players.find((p) => p.id === youId);

  return (
    <div className="min-h-[100dvh] bg-slate-950 text-slate-50 flex flex-col">
      {/* Compact Room Header */}
      <header className="border-b border-slate-800/80 bg-slate-950/90 backdrop-blur sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 py-2.5 sm:py-3.5 flex items-center justify-between gap-2 sm:gap-8">
          <div className="flex items-center gap-2 min-w-0">
            <span dir="ltr" className="font-display text-base sm:text-lg font-extrabold tracking-tight text-slate-50 truncate">
              Party All Gangstars
            </span>
            <span dir="ltr" className="sm:hidden font-mono-tabular text-xs font-bold text-amber-400 shrink-0">
              {snapshot.code}
            </span>
          </div>

          <div className="hidden sm:flex items-center gap-3 text-xs text-slate-400 font-medium whitespace-nowrap">
            <span>
              غرفة <strong dir="ltr" className="font-mono-tabular text-amber-400">{snapshot.code}</strong>
            </span>
            {snapshot.phase !== 'LOBBY' && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  الجولة <span className="font-mono-tabular">{snapshot.currentRound}/{snapshot.totalRounds}</span>
                </span>
              </>
            )}
            {currentGame && snapshot.phase === 'PLAYING' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-slate-200">{currentGame.title}</span>
              </>
            )}
            {me && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-emerald-400 font-semibold">
                  <span className="font-mono-tabular">{me.score}</span> نقطة
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {me && (
              <span className="sm:hidden text-[11px] font-bold text-emerald-400 px-1.5">
                <span className="font-mono-tabular">{me.score}</span> ن
              </span>
            )}
            {fullscreenSupported && (
              <button
                type="button"
                onClick={toggleFullscreen}
                className="w-10 h-10 sm:w-auto sm:h-auto sm:p-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:bg-slate-800 cursor-pointer flex items-center justify-center"
                aria-label={isFullscreen ? 'إنهاء ملء الشاشة' : 'ملء الشاشة'}
                title={isFullscreen ? 'إنهاء ملء الشاشة' : 'ملء الشاشة'}
              >
                {isFullscreen ? (
                  <Minimize2 className="w-4 h-4 text-amber-400" />
                ) : (
                  <Maximize2 className="w-4 h-4" />
                )}
              </button>
            )}
            <button
              type="button"
              onClick={toggleMute}
              className="w-10 h-10 sm:w-auto sm:h-auto sm:p-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:bg-slate-800 cursor-pointer flex items-center justify-center"
              aria-label={muted ? 'تشغيل الصوت' : 'كتم الصوت'}
              title={muted ? 'تشغيل الصوت' : 'كتم الصوت'}
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4 text-amber-400" />}
            </button>
            <button
              type="button"
              onClick={() => {
                soundFX.playClick();
                send({ type: 'room:leave' });
              }}
              className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 h-10 sm:h-auto sm:py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs font-semibold text-slate-300 hover:text-rose-300 hover:border-rose-500/40 cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden xs:inline sm:inline">مغادرة</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {snapshot.phase === 'LOBBY' && (
          <LobbyView
            snapshot={snapshot}
            youId={youId}
            error={error}
            onUpdateSettings={(totalRounds, selectedGames) =>
              send({ type: 'room:updateSettings', totalRounds, selectedGames })
            }
            onAddBot={() => send({ type: 'room:addBot' })}
            onRemoveBot={(botId) => send({ type: 'room:removeBot', botId })}
            onStart={() => send({ type: 'room:start' })}
          />
        )}

        {(snapshot.phase === 'INTRO' ||
          snapshot.phase === 'ROUND_RESULTS' ||
          snapshot.phase === 'PODIUM') && (
          <RoundTransition
            snapshot={snapshot}
            youId={youId}
            onToggleReady={(ready) => send({ type: 'game:ready', ready })}
            onForceStartRound={() => send({ type: 'room:forceStartRound' })}
            onRestart={() => send({ type: 'room:restart' })}
          />
        )}

        {snapshot.phase === 'PLAYING' && snapshot.miniGame && (
          <>
            {snapshot.miniGame.type === 'bomb' && (
              <BombGame
                state={snapshot.miniGame}
                players={snapshot.players}
                youId={youId}
                send={send}
              />
            )}
            {snapshot.miniGame.type === 'scanner' && (
              <ScannerGame
                state={snapshot.miniGame}
                players={snapshot.players}
                youId={youId}
                send={send}
              />
            )}
            {snapshot.miniGame.type === 'chrono' && (
              <ChronoGame
                state={snapshot.miniGame}
                players={snapshot.players}
                youId={youId}
                send={send}
              />
            )}
            {snapshot.miniGame.type === 'chests' && (
              <ChestsGame
                state={snapshot.miniGame}
                players={snapshot.players}
                youId={youId}
                send={send}
              />
            )}
            {snapshot.miniGame.type === 'memory' && (
              <MemoryGame
                state={snapshot.miniGame}
                players={snapshot.players}
                youId={youId}
                send={send}
              />
            )}
            {snapshot.miniGame.type === 'reflex' && (
              <ReflexGame
                state={snapshot.miniGame}
                players={snapshot.players}
                youId={youId}
                send={send}
              />
            )}
            {snapshot.miniGame.type === 'fishing' && (
              <FishingGame
                state={snapshot.miniGame}
                players={snapshot.players}
                youId={youId}
                send={send}
              />
            )}
            {snapshot.miniGame.type === 'arena' && (
              <ArenaGame
                state={snapshot.miniGame}
                players={snapshot.players}
                youId={youId}
                send={send}
              />
            )}
            {snapshot.miniGame.type === 'npc' && (
              <NpcGame
                state={snapshot.miniGame}
                players={snapshot.players}
                youId={youId}
                send={send}
              />
            )}
            {snapshot.miniGame.type === 'crowd' && (
              <CrowdGame
                state={snapshot.miniGame}
                players={snapshot.players}
                youId={youId}
                send={send}
              />
            )}
            {snapshot.miniGame.type === 'sumo' && (
              <SumoGame
                state={snapshot.miniGame}
                players={snapshot.players}
                youId={youId}
                send={send}
              />
            )}
            {snapshot.miniGame.type === 'kitchen' && (
              <KitchenGame
                state={snapshot.miniGame}
                players={snapshot.players}
                youId={youId}
                send={send}
              />
            )}
            {snapshot.miniGame.type === 'lantern' && (
              <LanternGame
                state={snapshot.miniGame}
                players={snapshot.players}
                youId={youId}
                send={send}
              />
            )}
            {snapshot.miniGame.type === 'sniper' && (
              <SniperGame
                state={snapshot.miniGame}
                players={snapshot.players}
                youId={youId}
                send={send}
              />
            )}
            {snapshot.miniGame.type === 'museum' && (
              <MuseumGame
                state={snapshot.miniGame}
                players={snapshot.players}
                youId={youId}
                send={send}
              />
            )}
            {snapshot.miniGame.type === 'duel' && (
              <DuelGame
                state={snapshot.miniGame}
                players={snapshot.players}
                youId={youId}
                send={send}
              />
            )}
            {snapshot.miniGame.type === 'dance' && (
              <DanceGame
                state={snapshot.miniGame}
                players={snapshot.players}
                youId={youId}
                send={send}
              />
            )}
            {snapshot.miniGame.type === 'kart' && (
              <KartGame
                state={snapshot.miniGame}
                players={snapshot.players}
                youId={youId}
                send={send}
              />
            )}
            {snapshot.miniGame.type === 'auction' && (
              <AuctionGame
                state={snapshot.miniGame}
                players={snapshot.players}
                youId={youId}
                send={send}
              />
            )}
          </>
        )}
      </main>

      <ReactionBar
        reactions={reactions}
        hideOnMobile={snapshot.phase === 'PLAYING'}
        onReact={(emoji) => send({ type: 'room:reaction', emoji })}
      />
    </div>
  );
}
