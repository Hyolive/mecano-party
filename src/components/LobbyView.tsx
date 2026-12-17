import { useState } from 'react';
import { Bot, Check, Copy, Link2, Play, Trash2, UserPlus } from 'lucide-react';
import { MINI_GAME_CATALOG, type MiniGameId, type RoomSnapshot } from '../shared/types';
import { PLAYER_COLOR_MAP } from '../utils/playerTheme';
import { PlayerAvatar } from './PlayerAvatar';
import { soundFX } from '../utils/sound';

interface LobbyViewProps {
  snapshot: RoomSnapshot;
  youId: string;
  error: string | null;
  onUpdateSettings: (totalRounds?: number, selectedGames?: MiniGameId[]) => void;
  onAddBot: () => void;
  onRemoveBot: (botId: string) => void;
  onStart: () => void;
}

const ALL_GAME_IDS: MiniGameId[] = [
  'bomb',
  'fishing',
  'npc',
  'crowd',
  'sniper',
  'museum',
  'dance',
  'lantern',
  'kart',
  'sumo',
  'kitchen',
  'arena',
  'duel',
  'auction',
  'scanner',
  'chrono',
  'chests',
  'memory',
  'reflex',
];

export function LobbyView({
  snapshot,
  youId,
  error,
  onUpdateSettings,
  onAddBot,
  onRemoveBot,
  onStart,
}: LobbyViewProps) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const me = snapshot.players.find((p) => p.id === youId);
  const isHost = Boolean(me?.isHost);
  const emptySeats = Math.max(0, snapshot.maxPlayers - snapshot.players.length);

  const copyCode = async () => {
    soundFX.playClick();
    await navigator.clipboard?.writeText(snapshot.code).catch(() => {});
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const copyInviteLink = async () => {
    soundFX.playClick();
    const url = `${window.location.origin}/?room=${snapshot.code}`;
    await navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  };

  const toggleGame = (gameId: MiniGameId) => {
    if (!isHost) return;
    soundFX.playClick();
    const exists = snapshot.selectedGames.includes(gameId);
    if (exists && snapshot.selectedGames.length <= 1) return;
    const next = exists
      ? snapshot.selectedGames.filter((g) => g !== gameId)
      : [...snapshot.selectedGames, gameId];
    onUpdateSettings(undefined, next);
  };

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-6 py-4 sm:py-8 space-y-5 sm:space-y-8 pb-24">
      {/* Room Code Banner */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 sm:gap-6">
        <div>
          <p className="text-xs font-medium text-slate-400 mb-1">
            الغرفة جاهزة · {snapshot.players.length} / {snapshot.maxPlayers} لاعبين
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <span
              dir="ltr"
              className="font-mono-tabular text-4xl sm:text-5xl font-bold tracking-[0.22em] text-amber-400"
            >
              {snapshot.code}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={copyCode}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs font-semibold text-slate-200 hover:border-slate-700 cursor-pointer whitespace-nowrap"
              >
                {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedCode ? 'تم نسخ الرمز' : 'نسخ الرمز'}</span>
              </button>
              <button
                type="button"
                onClick={copyInviteLink}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs font-semibold text-slate-200 hover:border-slate-700 cursor-pointer whitespace-nowrap"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Link2 className="w-3.5 h-3.5" />}
                <span>{copiedLink ? 'تم نسخ الرابط' : 'نسخ رابط الدعوة'}</span>
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {isHost ? (
            <button
              type="button"
              disabled={snapshot.players.length < snapshot.minPlayers}
              onClick={() => {
                soundFX.playSuccess();
                onStart();
              }}
              className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-xl bg-emerald-400 text-slate-950 font-bold text-sm hover:bg-emerald-300 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>ابدأ البطولة ({snapshot.totalRounds} جولات)</span>
            </button>
          ) : (
            <p className="text-sm text-slate-400">
              بانتظار المضيف لبدء اللعبة…
            </p>
          )}
        </div>
      </div>

      {error && (
        <div role="alert" className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-200 text-sm">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Player Roster (2 to 5 players) */}
        <section className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-xl font-bold text-slate-50">
                اللاعبون حول الطاولة
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                الحد الأدنى لاعبان · الحد الأقصى 5 لاعبين
              </p>
            </div>
            {isHost && snapshot.players.length < snapshot.maxPlayers && (
              <button
                type="button"
                onClick={() => {
                  soundFX.playClick();
                  onAddBot();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs font-semibold text-slate-200 hover:border-amber-400/60 cursor-pointer whitespace-nowrap"
              >
                <Bot className="w-3.5 h-3.5 text-amber-400" />
                <span>إضافة روبوت</span>
              </button>
            )}
          </div>

          <div className="space-y-3">
            {snapshot.players.map((p) => {
              const theme = PLAYER_COLOR_MAP[p.color];
              const isYou = p.id === youId;
              return (
                <div
                  key={p.id}
                  className={`flex items-center justify-between gap-3 p-3 rounded-xl border ${
                    isYou ? 'bg-slate-950 border-amber-400/50' : 'bg-slate-950/60 border-slate-800'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <PlayerAvatar avatar={p.avatar} color={p.color} isBot={p.isBot} />
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-slate-100 truncate">
                        {p.name}
                        {isYou && <span className="text-amber-300 font-normal"> (أنت)</span>}
                      </p>
                      <p className="text-xs text-slate-400">
                        <span className={theme.text}>{theme.label}</span>
                        <span aria-hidden="true"> · </span>
                        <span>{p.isHost ? 'مضيف الغرفة' : p.isBot ? 'روبوت ذكي' : p.connected ? 'متصل' : 'غير متصل'}</span>
                      </p>
                    </div>
                  </div>

                  {isHost && p.isBot && (
                    <button
                      type="button"
                      onClick={() => {
                        soundFX.playClick();
                        onRemoveBot(p.id);
                      }}
                      title="إزالة الروبوت"
                      aria-label={`إزالة ${p.name}`}
                      className="p-2 rounded-lg text-slate-400 hover:text-rose-300 hover:bg-rose-500/10 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              );
            })}

            {Array.from({ length: emptySeats }).map((_, idx) => (
              <div
                key={`empty-${idx}`}
                className="flex items-center gap-3 p-3 rounded-xl border border-dashed border-slate-800 text-slate-500"
              >
                <div className="w-11 h-11 rounded-xl bg-slate-950/60 border border-slate-800 flex items-center justify-center">
                  <UserPlus className="w-4 h-4 text-slate-600" />
                </div>
                <span className="text-xs">
                  مقعد شاغر · شارك الرمز <span dir="ltr" className="font-mono-tabular font-bold">{snapshot.code}</span>
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* Match Settings */}
        <section className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-800">
            <div>
              <h2 className="font-display text-xl font-bold text-slate-50">
                إعدادات البطولة
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {isHost ? 'اختر عدد الجولات والألعاب المشاركة.' : 'الإعدادات يحددها مضيف الغرفة.'}
              </p>
            </div>

            <div className="grid grid-cols-4 sm:flex items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-xl w-full sm:w-auto">
              {[4, 6, 8, 10].map((rounds) => (
                <button
                  key={rounds}
                  type="button"
                  disabled={!isHost}
                  onClick={() => {
                    soundFX.playClick();
                    onUpdateSettings(rounds, undefined);
                  }}
                  className={`min-h-[40px] px-2.5 sm:px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    snapshot.totalRounds === rounds
                      ? 'bg-amber-400 text-slate-950'
                      : 'text-slate-400 hover:text-slate-100'
                  } ${isHost ? 'cursor-pointer' : 'cursor-default'}`}
                >
                  {rounds} جولات
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-slate-300 mb-3">
              قائمة الألعاب المصغرة ({snapshot.selectedGames.length} مختارة)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {ALL_GAME_IDS.map((id) => {
                const game = MINI_GAME_CATALOG[id];
                const active = snapshot.selectedGames.includes(id);
                return (
                  <button
                    key={id}
                    type="button"
                    disabled={!isHost}
                    onClick={() => toggleGame(id)}
                    className={`text-right p-4 rounded-xl border transition-colors ${
                      active
                        ? 'bg-slate-950 border-emerald-400/50'
                        : 'bg-slate-950/40 border-slate-800 opacity-55'
                    } ${isHost ? 'cursor-pointer hover:border-slate-600' : 'cursor-default'}`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="font-display font-bold text-sm text-slate-100">
                        {game.title}
                      </span>
                      <span
                        className={`text-xs font-semibold ${
                          active ? 'text-emerald-400' : 'text-slate-500'
                        }`}
                      >
                        {active ? 'مُدرجة' : 'مستبعدة'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400">
                      {game.category} · {game.durationLabel}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
