import { useEffect, useState } from 'react';
import { Award, CheckCircle2, Clock, Gamepad2, Play, RotateCcw, Trophy } from 'lucide-react';
import { MINI_GAME_CATALOG, type RoomSnapshot } from '../shared/types';
import { PLAYER_COLOR_MAP } from '../utils/playerTheme';
import { PlayerAvatar } from './PlayerAvatar';
import { soundFX } from '../utils/sound';

interface RoundTransitionProps {
  snapshot: RoomSnapshot;
  youId: string;
  onToggleReady: (ready: boolean) => void;
  onForceStartRound: () => void;
  onRestart: () => void;
}

export function RoundTransition({
  snapshot,
  youId,
  onToggleReady,
  onForceStartRound,
  onRestart,
}: RoundTransitionProps) {
  const [secondsLeft, setSecondsLeft] = useState(0);
  const me = snapshot.players.find((p) => p.id === youId);
  const isHost = Boolean(me?.isHost);

  useEffect(() => {
    if (snapshot.phase === 'PODIUM') {
      soundFX.playFanfare();
    } else if (snapshot.phase === 'ROUND_RESULTS') {
      soundFX.playSuccess();
    }
  }, [snapshot.phase]);

  useEffect(() => {
    if (!snapshot.phaseEndsAt) {
      setSecondsLeft(0);
      return;
    }
    const update = () => {
      const rem = Math.max(0, Math.ceil((snapshot.phaseEndsAt! - Date.now()) / 1000));
      setSecondsLeft(rem);
    };
    update();
    const iv = setInterval(update, 150);
    return () => clearInterval(iv);
  }, [snapshot.phaseEndsAt]);

  if (snapshot.phase === 'INTRO' && snapshot.currentGameId) {
    const game = MINI_GAME_CATALOG[snapshot.currentGameId];
    const readySet = new Set(snapshot.readyPlayers);
    const amIReady = readySet.has(youId);
    const humanPlayers = snapshot.players.filter((p) => !p.isBot && p.connected);
    const readyHumanCount = humanPlayers.filter((p) => readySet.has(p.id)).length;
    const isLaunching = Boolean(snapshot.phaseEndsAt);

    return (
      <div className="max-w-4xl mx-auto px-3 sm:px-6 py-4 sm:py-8 space-y-4 sm:space-y-6 pb-20 sm:pb-24">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-8 space-y-4 sm:space-y-6">
          {/* Header */}
          <div className="flex flex-wrap items-start justify-between gap-3 sm:gap-4 pb-4 sm:pb-5 border-b border-slate-800">
            <div>
              <p className="text-xs font-semibold text-amber-400">
                الجولة {snapshot.currentRound} من {snapshot.totalRounds} · {game.category} · {game.durationLabel}
              </p>
              <h1 className="font-display text-2xl sm:text-4xl font-extrabold text-slate-50 mt-1 [text-wrap:balance]">
                {game.title}
              </h1>
              <p className="text-xs sm:text-sm text-slate-300 mt-1.5 sm:mt-2 max-w-2xl">
                {game.shortRule}
              </p>
            </div>

            <div className="px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-center shrink-0">
              <p className="text-[11px] text-slate-400">اللاعبون الجاهزون</p>
              <p className="font-mono-tabular text-xl font-bold text-emerald-400">
                {readyHumanCount} / {Math.max(1, humanPlayers.length)}
              </p>
            </div>
          </div>

          {/* Step-by-step Briefing + Scoring */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
            <div className="md:col-span-7 space-y-3">
              <h2 className="font-display text-sm font-bold text-slate-200">
                طريقة اللعب
              </h2>
              <ol className="space-y-2.5">
                {game.detailedSteps.map((step, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-3 p-3 rounded-xl bg-slate-950/70 border border-slate-800/80 text-sm text-slate-300 leading-relaxed"
                  >
                    <span className="font-mono-tabular text-xs font-bold text-amber-400 bg-amber-400/10 border border-amber-400/30 rounded-lg w-6 h-6 flex items-center justify-center shrink-0 mt-0.5">
                      {idx + 1}
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </div>

            <div className="md:col-span-5 space-y-3">
              <h2 className="font-display text-sm font-bold text-slate-200">
                النقاط والتحكم
              </h2>
              <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800/80 space-y-3">
                <div>
                  <p className="text-xs font-semibold text-emerald-400 mb-1">نظام احتساب النقاط</p>
                  <p className="text-sm text-slate-300 leading-relaxed">{game.scoringRule}</p>
                </div>
                <div className="pt-3 border-t border-slate-800 flex items-center gap-2.5 text-xs text-slate-300">
                  <Gamepad2 className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>{game.controlsHint}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Players Ready Roster */}
          <div className="pt-4 border-t border-slate-800 space-y-3">
            <p className="text-xs font-semibold text-slate-400">
              تأكيد استعداد اللاعبين ({snapshot.players.length}):
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {snapshot.players.map((p) => {
                const isReady = readySet.has(p.id);
                return (
                  <div
                    key={p.id}
                    className={`p-3 rounded-xl border flex items-center gap-2.5 transition-colors ${
                      isReady
                        ? 'bg-emerald-500/10 border-emerald-400/50'
                        : 'bg-slate-950/60 border-slate-800'
                    }`}
                  >
                    <PlayerAvatar avatar={p.avatar} color={p.color} size="sm" isBot={p.isBot} />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-100 truncate">
                        {p.name}
                        {p.id === youId ? ' (أنت)' : ''}
                      </p>
                      <p
                        className={`text-[11px] font-semibold flex items-center gap-1 ${
                          isReady ? 'text-emerald-400' : 'text-slate-400'
                        }`}
                      >
                        {isReady ? (
                          <>
                            <CheckCircle2 className="w-3 h-3 shrink-0" />
                            <span>جاهز</span>
                          </>
                        ) : (
                          <>
                            <Clock className="w-3 h-3 shrink-0" />
                            <span>يقرأ الشرح…</span>
                          </>
                        )}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Ready Action Bar */}
          <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-4">
            {isLaunching ? (
              <div className="w-full py-4 rounded-xl bg-emerald-400 text-slate-950 font-display text-xl font-extrabold text-center">
                الجميع جاهز! هيا نبدأ…
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    soundFX.playSuccess();
                    onToggleReady(!amIReady);
                  }}
                  className={`w-full sm:w-auto flex-1 py-4 px-8 rounded-xl font-display text-lg font-extrabold transition-all cursor-pointer inline-flex items-center justify-center gap-2.5 shadow-[0_4px_0_rgba(0,0,0,0.4)] active:translate-y-0.5 ${
                    amIReady
                      ? 'bg-emerald-500/20 border-2 border-emerald-400 text-emerald-300 hover:bg-emerald-500/25'
                      : 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                  }`}
                >
                  <CheckCircle2 className="w-5 h-5" />
                  <span>{amIReady ? 'جاهز! (اضغط للإلغاء)' : 'أنا جاهز!'}</span>
                </button>

                {isHost && readyHumanCount < humanPlayers.length && (
                  <button
                    type="button"
                    onClick={() => {
                      soundFX.playClick();
                      onForceStartRound();
                    }}
                    className="w-full sm:w-auto px-5 py-4 rounded-xl bg-slate-950 border border-slate-700 text-xs font-semibold text-slate-300 hover:border-slate-500 inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>بدء بدون انتظار</span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (snapshot.phase === 'ROUND_RESULTS') {
    const sorted = [...snapshot.players].sort((a, b) => b.score - a.score);
    const summaryMap = new Map(
      (snapshot.lastRoundSummary ?? []).map((entry) => [entry.playerId, entry])
    );

    return (
      <div className="max-w-4xl mx-auto px-3 sm:px-6 py-6 sm:py-10 space-y-4 sm:space-y-6 pb-20 sm:pb-24">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-amber-400">
              نهاية الجولة {snapshot.currentRound} / {snapshot.totalRounds}
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-50">
              الترتيب المؤقت
            </h2>
          </div>
          <p className="text-sm text-slate-300">
            الجولة التالية خلال <span className="font-mono-tabular font-bold">{secondsLeft}</span> ث
          </p>
        </div>

        <div className="space-y-3">
          {sorted.map((p, idx) => {
            const theme = PLAYER_COLOR_MAP[p.color];
            const entry = summaryMap.get(p.id);
            const isYou = p.id === youId;
            return (
              <div
                key={p.id}
                className={`p-4 rounded-2xl border flex items-center justify-between gap-4 ${
                  isYou ? 'bg-slate-900 border-amber-400/50' : 'bg-slate-900/70 border-slate-800'
                }`}
              >
                <div className="flex items-center gap-4 min-w-0">
                  <span className="font-mono-tabular text-xl font-bold text-slate-400 w-7 text-center">
                    #{idx + 1}
                  </span>
                  <PlayerAvatar avatar={p.avatar} color={p.color} isBot={p.isBot} />
                  <div className="min-w-0">
                    <p className="font-semibold text-base text-slate-100 truncate">
                      {p.name}
                      {isYou && <span className="text-amber-300 font-normal"> (أنت)</span>}
                    </p>
                    <p className="text-xs text-slate-400 truncate">
                      {entry?.reason ?? 'انتهت الجولة'}
                    </p>
                  </div>
                </div>

                <div className="text-left shrink-0">
                  <p
                    className={`font-mono-tabular text-sm font-bold ${
                      entry && entry.delta > 0
                        ? 'text-emerald-400'
                        : entry && entry.delta < 0
                        ? 'text-rose-400'
                        : 'text-slate-400'
                    }`}
                  >
                    {entry && entry.delta > 0
                      ? `+${entry.delta}`
                      : entry && entry.delta < 0
                      ? `${entry.delta}`
                      : '0'}{' '}
                    نقطة
                  </p>
                  <p className={`font-mono-tabular text-lg font-extrabold ${theme.text}`}>
                    {p.score} نقطة
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // PODIUM
  const sorted = [...snapshot.players].sort((a, b) => b.score - a.score);
  const winner = sorted[0];

  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-6 py-6 sm:py-10 space-y-6 sm:space-y-8 pb-20 sm:pb-24">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center space-y-4">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-amber-400/15 border border-amber-400/40 text-amber-300 mx-auto">
          <Trophy className="w-7 h-7" />
        </div>
        <p className="text-xs font-semibold text-amber-400">
          انتهت البطولة · {snapshot.totalRounds} جولات
        </p>
        <h1 className="font-display text-3xl sm:text-5xl font-extrabold text-slate-50">
          {winner ? `${winner.name} يتوج بالكأس!` : 'نهاية البطولة!'}
        </h1>

        <div className="pt-4">
          {isHost ? (
            <button
              type="button"
              onClick={() => {
                soundFX.playClick();
                onRestart();
              }}
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-amber-400 text-slate-950 font-bold text-sm hover:bg-amber-300 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              <span>اللعب مجدداً في نفس الغرفة</span>
            </button>
          ) : (
            <p className="text-sm text-slate-400">
              يمكن للمضيف إعادة تشغيل جولة جديدة في نفس الغرفة.
            </p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
        <div className="md:col-span-7 space-y-3">
          <h2 className="font-display text-xl font-bold text-slate-100">الترتيب النهائي</h2>
          {sorted.map((p, idx) => {
            const theme = PLAYER_COLOR_MAP[p.color];
            return (
              <div
                key={p.id}
                className={`p-4 rounded-xl border flex items-center justify-between gap-4 ${
                  idx === 0 ? 'bg-slate-900 border-amber-400/60' : 'bg-slate-900/70 border-slate-800'
                }`}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <span className={`font-mono-tabular text-lg font-extrabold w-7 text-center ${idx === 0 ? 'text-amber-400' : 'text-slate-400'}`}>
                    #{idx + 1}
                  </span>
                  <PlayerAvatar avatar={p.avatar} color={p.color} isBot={p.isBot} />
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-100 truncate">
                      {p.name}
                      {p.id === youId && <span className="text-amber-300 font-normal"> (أنت)</span>}
                    </p>
                    <p className="text-xs text-slate-400">
                      فاز بـ {p.wins} جولات
                    </p>
                  </div>
                </div>
                <span className={`font-mono-tabular text-xl font-extrabold ${theme.text}`}>
                  {p.score} نقطة
                </span>
              </div>
            );
          })}
        </div>

        <div className="md:col-span-5 space-y-3">
          <h2 className="font-display text-xl font-bold text-slate-100">ألقاب البطولة</h2>
          {(snapshot.awards ?? []).map((award) => {
            const recipient = snapshot.players.find((p) => p.id === award.playerId);
            if (!recipient) return null;
            return (
              <div
                key={award.title}
                className="p-4 rounded-xl bg-slate-900 border border-slate-800 flex items-center gap-3.5"
              >
                <Award className="w-5 h-5 text-amber-400 shrink-0" />
                <div className="min-w-0">
                  <p className="font-display font-bold text-sm text-slate-100">{award.title}</p>
                  <p className="text-xs text-slate-300 truncate">{recipient.name}</p>
                  <p className="text-xs text-slate-400">{award.subtitle}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
