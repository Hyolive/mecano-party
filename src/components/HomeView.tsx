import React, { useState } from 'react';
import { Volume2, VolumeX, Users, ArrowLeft, Plus, Gamepad2, Maximize2, Minimize2 } from 'lucide-react';
import { MINI_GAME_CATALOG, type AvatarId, type MiniGameId } from '../shared/types';
import { AVATAR_OPTIONS } from '../utils/playerTheme';
import { PlayerAvatar } from './PlayerAvatar';
import { soundFX } from '../utils/sound';

interface HomeViewProps {
  connected: boolean;
  initialRoomCode: string;
  error: string | null;
  muted: boolean;
  fullscreenSupported: boolean;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onToggleMute: () => void;
  onClearError: () => void;
  onCreateRoom: (playerName: string, avatar: AvatarId) => void;
  onJoinRoom: (code: string, playerName: string, avatar: AvatarId) => void;
}

const GAME_ORDER: MiniGameId[] = [
  'bomb',
  'fishing',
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

export function HomeView({
  connected,
  initialRoomCode,
  error,
  muted,
  fullscreenSupported,
  isFullscreen,
  onToggleFullscreen,
  onToggleMute,
  onClearError,
  onCreateRoom,
  onJoinRoom,
}: HomeViewProps) {
  const [playerName, setPlayerName] = useState('');
  const [avatar, setAvatar] = useState<AvatarId>('gear');
  const [roomCode, setRoomCode] = useState(initialRoomCode);
  const [imgError, setImgError] = useState(false);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    soundFX.playClick();
    onClearError();
    onCreateRoom(playerName.trim() || 'المضيف', avatar);
  };

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomCode.trim()) return;
    soundFX.playClick();
    onClearError();
    onJoinRoom(roomCode.trim().toUpperCase(), playerName.trim() || 'لاعب', avatar);
  };

  return (
    <div className="min-h-[100dvh] bg-slate-950 text-slate-50 flex flex-col">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="border-b border-slate-800/80 bg-slate-950/90 backdrop-blur">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 sm:py-4 flex items-center justify-between gap-4 sm:gap-8">
          <a
            href="#top"
            dir="ltr"
            className="font-display text-xl font-extrabold tracking-tight text-slate-50 whitespace-nowrap shrink-0"
          >
            Party All Gangstars
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-400">
            <a href="#jouer" className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0">
              الغرف
            </a>
            <a href="#mini-jeux" className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0">
              الألعاب المصغرة
            </a>
            <a href="#regles" className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0">
              طريقة اللعب
            </a>
          </nav>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {fullscreenSupported && (
              <button
                type="button"
                onClick={onToggleFullscreen}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-200 bg-slate-900 border border-slate-800 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                aria-label={isFullscreen ? 'إنهاء ملء الشاشة' : 'ملء الشاشة'}
              >
                {isFullscreen ? (
                  <Minimize2 className="w-4 h-4 text-amber-400" />
                ) : (
                  <Maximize2 className="w-4 h-4 text-amber-400" />
                )}
                <span className="hidden sm:inline">{isFullscreen ? 'تصغير' : 'ملء الشاشة'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onToggleMute}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-200 bg-slate-900 border border-slate-800 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4 text-slate-400" /> : <Volume2 className="w-4 h-4 text-amber-400" />}
              <span>{muted ? 'الصوت مكتوم' : 'الصوت مفعّل'}</span>
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Split */}
        <section id="jouer" className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-10 lg:py-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-10 items-stretch">
            {/* Right in RTL: Headline + Create/Join Controls */}
            <div className="lg:col-span-6 flex flex-col justify-between gap-5 sm:gap-6">
              <div>
                <p className="text-xs font-medium text-amber-400 tracking-wide mb-2.5 sm:mb-3">
                  لعب جماعي مباشر · من 2 إلى 5 لاعبين · برمز الغرفة
                </p>
                <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-50 leading-[1.15] [text-wrap:balance]">
                  أنشئ غرفة، شارك الرمز، وتنافس مع أصدقائك!
                </h1>
                <p className="mt-3 sm:mt-4 text-sm sm:text-base text-slate-400 leading-relaxed max-w-xl">
                  18 لعبة جماعية واقعية بنظام الأدوار والفيزياء المباشرة، وتحديات التمويه مع شخصيات NPC والقنص والسباقات. العبوا معاً من هواتفكم أو حواسيبكم، أو أضيفوا روبوتات لإكمال الطاولة.
                </p>
              </div>

              {/* Player Identity + Room Actions */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-6 space-y-4 sm:space-y-5">
                {error && (
                  <div
                    role="alert"
                    className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-200 text-sm"
                  >
                    {error}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="player-name" className="block text-xs font-semibold text-slate-300 mb-1.5">
                      اسمك المستعار
                    </label>
                    <input
                      id="player-name"
                      type="text"
                      maxLength={16}
                      value={playerName}
                      onChange={(e) => setPlayerName(e.target.value)}
                      placeholder="مثال: أحمد، سارة…"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400 text-sm"
                    />
                  </div>

                  <div>
                    <span className="block text-xs font-semibold text-slate-300 mb-1.5">
                      شخصيتك الميكانيكية
                    </span>
                    <div className="flex items-center gap-2 flex-wrap">
                      {AVATAR_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            soundFX.playClick();
                            setAvatar(opt.id);
                          }}
                          title={opt.label}
                          aria-label={opt.label}
                          className={`min-w-[44px] min-h-[44px] p-1 rounded-xl border transition-transform cursor-pointer flex items-center justify-center ${
                            avatar === opt.id
                              ? 'border-amber-400 bg-amber-400/10 scale-105'
                              : 'border-slate-800 bg-slate-950 hover:border-slate-700'
                          }`}
                        >
                          <PlayerAvatar avatar={opt.id} color="amber" size="sm" />
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-800/80 grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                  <form onSubmit={handleCreate}>
                    <button
                      type="submit"
                      disabled={!connected}
                      className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-amber-400 text-slate-950 font-bold text-sm hover:bg-amber-300 active:scale-[0.99] transition-all disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-4 h-4" />
                      <span>إنشاء غرفة جديدة</span>
                    </button>
                  </form>

                  <form onSubmit={handleJoin} className="flex items-center gap-2">
                    <input
                      type="text"
                      dir="ltr"
                      maxLength={4}
                      value={roomCode}
                      onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                      placeholder="CODE"
                      aria-label="رمز الغرفة من 4 أحرف"
                      className="w-28 px-3 py-3 rounded-xl bg-slate-950 border border-slate-800 text-center font-mono-tabular font-bold tracking-widest text-slate-100 uppercase placeholder:text-slate-600 focus:outline-none focus:border-emerald-400 text-sm"
                    />
                    <button
                      type="submit"
                      disabled={!connected || roomCode.trim().length < 4}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl bg-slate-800 text-slate-100 font-semibold text-sm border border-slate-700 hover:bg-slate-700 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
                    >
                      <span>انضمام</span>
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                  </form>
                </div>

                {!connected && (
                  <p className="text-xs text-amber-300">
                    جارٍ الاتصال بالخادم المباشر…
                  </p>
                )}
              </div>
            </div>

            {/* Artwork */}
            <div className="lg:col-span-6">
              <div className="relative h-72 sm:h-96 lg:h-full min-h-[340px] rounded-2xl overflow-hidden border border-slate-800 bg-slate-900">
                {!imgError ? (
                  <img
                    src="/src/assets/images/mecano_party_arena_1797344408957.jpg"
                    alt="ساحة اللعب Party All Gangstars من 2 إلى 5 لاعبين"
                    referrerPolicy="no-referrer"
                    onError={() => setImgError(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-900 via-slate-950 to-slate-900 p-8 text-center">
                    <Gamepad2 className="w-12 h-12 text-amber-400 mb-3" />
                    <p className="font-display text-xl font-bold text-slate-100">ساحة Party All Gangstars</p>
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/20 to-transparent pointer-events-none" />
                <div className="absolute bottom-5 left-5 right-5 flex items-end justify-between gap-4">
                  <div>
                    <p className="text-xs font-medium text-amber-300">نظام البطولة · 4 أو 6 أو 8 جولات</p>
                    <p className="font-display text-lg font-bold text-slate-50">
                      كل جولة تمنحك نقاطاً وتقربك من منصة التتويج النهائية.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Mini-Games Showcase */}
        <section id="mini-jeux" className="border-t border-slate-800/80 bg-slate-950">
          <div className="max-w-6xl mx-auto px-6 py-12">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
              <div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-50">
                  الألعاب المصغرة (18 لعبة)
                </h2>
                <p className="text-sm text-slate-400 mt-1">
                  جميعها متزامنة في الوقت الحقيقي وتعمل بالماوس أو اللمس أو لوحة المفاتيح.
                </p>
              </div>
              <p className="text-xs text-slate-400">
                من 2 إلى 5 لاعبين · روبوتات اختيارية
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {GAME_ORDER.map((id, idx) => {
                const g = MINI_GAME_CATALOG[id];
                const numStr = `${idx + 1 < 10 ? '0' : ''}${idx + 1}.`;
                return (
                  <article
                    key={g.id}
                    className="bg-slate-900 border border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-center gap-2 text-xs text-slate-400 mb-2">
                        <span className="font-mono-tabular text-amber-400 font-semibold">{numStr}</span>
                        <span>{g.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>{g.durationLabel}</span>
                      </div>
                      <h3 className="font-display text-lg font-bold text-slate-100">
                        {g.title}
                      </h3>
                      <p className="mt-2 text-sm text-slate-400 leading-relaxed">
                        {g.shortRule}
                      </p>
                    </div>
                    <p className="text-xs text-slate-500 pt-3 border-t border-slate-800/80">
                      التحكم: {g.controlsHint}
                    </p>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* How it works */}
        <section id="regles" className="border-t border-slate-800/80 bg-slate-900/40">
          <div className="max-w-6xl mx-auto px-6 py-10 grid grid-cols-1 md:grid-cols-3 gap-8">
            <div>
              <div className="flex items-center gap-2 text-amber-400 font-display font-bold text-base mb-2">
                <Users className="w-4 h-4" />
                <span>01. افتح غرفة لعب</span>
              </div>
              <p className="text-sm text-slate-400 leading-relaxed">
                يضغط أحد اللاعبين على «إنشاء غرفة جديدة» ليحصل فوراً على رمز من 4 أحرف ورابط دعوة مباشر.
              </p>
            </div>
            <div>
              <p className="text-amber-400 font-display font-bold text-base mb-2">
                02. انضموا من 2 إلى 5 لاعبين
              </p>
              <p className="text-sm text-slate-400 leading-relaxed">
                يدخل أصدقاؤك الرمز من أجهزتهم. وإذا كنتم لاعبين أو ثلاثة فقط، يمكنكم إضافة روبوتات ذكية لإكمال الطاولة.
              </p>
            </div>
            <div>
              <p className="text-amber-400 font-display font-bold text-base mb-2">
                03. تنافسوا على اللقب
              </p>
              <p className="text-sm text-slate-400 leading-relaxed">
                قبل كل جولة يقرأ الجميع الشرح ويضغطون «أنا جاهز!»، ثم يتسابقون لجمع النقاط والفوز بألقاب البطولة.
              </p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
