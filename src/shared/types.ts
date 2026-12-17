export type PlayerColor = 'amber' | 'emerald' | 'sky' | 'rose' | 'violet';
export type AvatarId = 'gear' | 'bolt' | 'prism' | 'spark' | 'core';

export type MiniGameId =
  | 'bomb'
  | 'scanner'
  | 'chrono'
  | 'chests'
  | 'memory'
  | 'reflex'
  | 'fishing'
  | 'arena'
  | 'npc'
  | 'crowd'
  | 'sumo'
  | 'kitchen'
  | 'lantern'
  | 'sniper'
  | 'museum'
  | 'duel'
  | 'dance'
  | 'kart'
  | 'auction';

export type RoomPhase = 'LOBBY' | 'INTRO' | 'PLAYING' | 'ROUND_RESULTS' | 'PODIUM';

export interface PlayerStats {
  bombPasses: number;
  bestChronoDelta: number | null;
  chestsWon: number;
  reflexHits: number;
  scannerWins: number;
  memoryWaves: number;
}

export interface Player {
  id: string;
  name: string;
  color: PlayerColor;
  avatar: AvatarId;
  isHost: boolean;
  isBot: boolean;
  connected: boolean;
  score: number;
  roundScore: number;
  wins: number;
  stats: PlayerStats;
}

export type BombSymbol = '▲' | '●' | '■' | '★';

export interface BombState {
  type: 'bomb';
  holderId: string;
  targetCode: BombSymbol[];
  progressByPlayer: Record<string, number>;
  jammedUntilByPlayer: Record<string, number>;
  drainByPlayer: Record<string, number>;
  codeExpiresAt: number | null;
  passCount: number;
  heat: number;
  explodedPlayerId: string | null;
  lastPassFrom: string | null;
  lastPassTo: string | null;
}

export interface ScannerState {
  type: 'scanner';
  light: 'GREEN' | 'WARN' | 'RED';
  positions: Record<string, number>;
  stunnedUntil: Record<string, number>;
  finishOrder: string[];
  timeLeftMs: number;
}

export interface ChronoState {
  type: 'chrono';
  targetMs: number;
  hideAfterMs: number;
  elapsedMs: number;
  stoppedAt: Record<string, number | null>;
  hasStopped: Record<string, boolean>;
  revealed: boolean;
  timeLeftMs: number;
}

export interface ChestOption {
  id: number;
  label: string;
  points: number;
  isTrap: boolean;
}

export interface ChestsState {
  type: 'chests';
  subRound: number;
  totalSubRounds: number;
  chests: ChestOption[];
  picks: Record<string, number | null>;
  hasPicked: Record<string, boolean>;
  revealed: boolean;
  timeLeftMs: number;
}

export interface MemoryState {
  type: 'memory';
  wave: number;
  sequence: number[];
  phase: 'WATCH' | 'INPUT' | 'WAVE_OVER';
  activePadIndex: number | null;
  eliminated: Record<string, boolean>;
  playerProgress: Record<string, number>;
  completedWave: Record<string, boolean>;
  timeLeftMs: number;
}

export type ReflexColor = 'emerald' | 'amber' | 'sky' | 'rose';
export type ReflexShape = 'star' | 'bolt' | 'shield' | 'gear';

export interface ReflexSignal {
  color: ReflexColor;
  shape: ReflexShape;
  isTarget: boolean;
  signalId: number;
}

export interface ReflexState {
  type: 'reflex';
  subRound: number;
  totalSubRounds: number;
  targetColor: ReflexColor;
  targetShape: ReflexShape;
  currentSignal: ReflexSignal | null;
  hitsThisRound: string[];
  hitTimesMs: Record<string, number>;
  penaltiesThisRound: Record<string, number>;
  timeLeftMs: number;
}

export interface FishEntity {
  id: string;
  isNpc: boolean;
  playerId: string | null;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  variant: number;
  caught: boolean;
}

export interface FishingState {
  type: 'fishing';
  turnIndex: number;
  totalTurns: number;
  fisherId: string;
  attemptsLeft: number;
  aimX: number;
  aimY: number;
  lastCast: {
    x: number;
    y: number;
    outcome: 'PLAYER' | 'NPC' | 'MISS';
    caughtName: string | null;
    castId: number;
  } | null;
  fishes: FishEntity[];
  scoresThisGame: Record<string, number>;
  timeLeftMs: number;
}

export interface ArenaBotEntity {
  playerId: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  hitFlashUntil: number;
}

export interface ArenaGearItem {
  id: number;
  x: number;
  y: number;
  value: number;
}

export interface ArenaSawHazard {
  x: number;
  y: number;
  radius: number;
}

export interface ArenaState {
  type: 'arena';
  bots: ArenaBotEntity[];
  gears: ArenaGearItem[];
  saws: ArenaSawHazard[];
  scores: Record<string, number>;
  timeLeftMs: number;
}

export type NpcAction = 'WALK' | 'DANCE' | 'RUN' | 'SIT';

export type NpcObjectiveKind = 'COLLECT' | 'DANCE' | 'RUN' | 'SIT' | 'WALK';

export interface NpcPerson {
  id: string;
  isNpc: boolean;
  playerId: string | null;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number;
  variant: number;
  action: NpcAction;
  actionUntil: number;
  actionCooldownUntil: number;
  nextAiActionAt: number;
  eliminated: boolean;
}

export interface NpcObjective {
  kind: NpcObjectiveKind;
  progress: number;
  target: number;
}

export interface NpcItem {
  id: number;
  x: number;
  y: number;
  active: boolean;
  respawnAt: number;
}

export interface NpcState {
  type: 'npc';
  killerId: string;
  isKiller: boolean;
  attackReady: boolean;
  people: NpcPerson[];
  items: NpcItem[];
  objectivesByPlayer: Record<string, NpcObjective>;
  scores: Record<string, number>;
  lastKill: { x: number; y: number; killId: number; createdAt: number } | null;
  killCount: number;
  ended: boolean;
  winner: 'KILLER' | 'CROWD' | null;
}

export interface CrowdObjectiveItem {
  id: number;
  x: number;
  y: number;
  kind: 'CASE' | 'KEY' | 'PARCEL' | 'GEM';
  active: boolean;
}

export interface CrowdPickupPulse {
  id: number;
  x: number;
  y: number;
  createdAt: number;
}

export interface CrowdPerson {
  id: string;
  isNpc: boolean;
  playerId: string | null;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number;
  variant: number;
  paused: boolean;
  eliminated: boolean;
}

export interface CrowdState {
  type: 'crowd';
  turnIndex: number;
  totalTurns: number;
  sniperId: string;
  attemptsLeft: number;
  maxAttempts: number;
  aimX: number;
  aimY: number;
  lastShot: {
    x: number;
    y: number;
    outcome: 'PLAYER' | 'NPC' | 'MISS';
    targetName: string | null;
    shotId: number;
  } | null;
  people: CrowdPerson[];
  objectives: CrowdObjectiveItem[];
  objectivesTarget: number;
  objectivesByPlayer: Record<string, number>;
  pickupPulses: CrowdPickupPulse[];
  scoresThisGame: Record<string, number>;
  timeLeftMs: number | null;
}

export interface SumoTile {
  id: number;
  col: number;
  row: number;
  status: 'SOLID' | 'CRACKING' | 'GONE';
}

export interface SumoBot {
  playerId: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  alive: boolean;
  dashCooldownUntil: number;
}

export interface SumoState {
  type: 'sumo';
  cols: number;
  rows: number;
  tiles: SumoTile[];
  bots: SumoBot[];
  scores: Record<string, number>;
  timeLeftMs: number;
}

export type KitchenPartType = 'gear' | 'battery' | 'core';

export interface KitchenBeltItem {
  id: number;
  part: KitchenPartType;
  beltIndex: number;
  x: number;
  y: number;
}

export interface KitchenWorker {
  playerId: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  carrying: KitchenPartType | null;
  orderParts: KitchenPartType[];
  orderProgress: number;
  stunnedUntil: number;
  dashCooldownUntil: number;
}

export interface KitchenState {
  type: 'kitchen';
  workers: KitchenWorker[];
  beltItems: KitchenBeltItem[];
  scores: Record<string, number>;
  ordersCompleted: Record<string, number>;
  timeLeftMs: number;
}

export interface LanternGenerator {
  id: number;
  x: number;
  y: number;
  progress: number;
  activated: boolean;
}

export interface LanternRunner {
  playerId: string;
  x: number;
  y: number;
  angle: number;
  caught: boolean;
  exposedMs: number;
  visibleToGuard: boolean;
}

export interface LanternState {
  type: 'lantern';
  turnIndex: number;
  totalTurns: number;
  guardId: string;
  guardX: number;
  guardY: number;
  guardAngle: number;
  zapCooldownUntil: number;
  lastZapAt: number;
  generators: LanternGenerator[];
  runners: LanternRunner[];
  scoresThisGame: Record<string, number>;
  timeLeftMs: number;
}

export interface SniperPeeker {
  playerId: string;
  coverIndex: number;
  peeking: boolean;
  eliminated: boolean;
  peekPoints: number;
  movingUntil: number;
}

export interface SniperState {
  type: 'sniper';
  turnIndex: number;
  totalTurns: number;
  shooterId: string;
  aimX: number;
  aimY: number;
  reloadUntil: number;
  lastShot: {
    x: number;
    y: number;
    hitName: string | null;
    shotId: number;
  } | null;
  peekers: SniperPeeker[];
  scoresThisGame: Record<string, number>;
  timeLeftMs: number;
}

export interface MuseumStatue {
  id: number;
  x: number;
  y: number;
  radius: number;
}

export interface MuseumPedestal {
  id: number;
  x: number;
  y: number;
  active: boolean;
  respawnAt: number;
}

export interface MuseumThief {
  playerId: string;
  x: number;
  y: number;
  angle: number;
  hidden: boolean;
  caught: boolean;
  diamonds: number;
}

export interface MuseumState {
  type: 'museum';
  turnIndex: number;
  totalTurns: number;
  chiefId: string;
  aimX: number;
  aimY: number;
  scansLeft: number;
  scanCooldownUntil: number;
  lastScan: {
    x: number;
    y: number;
    hitName: string | null;
    scanId: number;
  } | null;
  statues: MuseumStatue[];
  pedestals: MuseumPedestal[];
  thieves: MuseumThief[];
  scoresThisGame: Record<string, number>;
  timeLeftMs: number;
}

export interface DuelState {
  type: 'duel';
  subRound: number;
  totalSubRounds: number;
  phase: 'WAIT' | 'FAKE' | 'DRAW' | 'SHOWDOWN';
  cueText: string;
  drawOrder: string[];
  reactionTimesMs: Record<string, number>;
  falseStarts: Record<string, boolean>;
  scoresThisGame: Record<string, number>;
  timeLeftMs: number;
}

export type DanceDirection = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';

export interface DancePerson {
  id: string;
  isNpc: boolean;
  playerId: string | null;
  x: number;
  y: number;
  variant: number;
  pose: DanceDirection | 'IDLE';
  stumbledUntil: number;
  eliminated: boolean;
}

export interface DanceState {
  type: 'dance';
  turnIndex: number;
  totalTurns: number;
  djId: string;
  attemptsLeft: number;
  aimX: number;
  aimY: number;
  beatId: number;
  beatDir: DanceDirection;
  beatActive: boolean;
  beatExpiresAt: number;
  lastCatch: {
    x: number;
    y: number;
    outcome: 'PLAYER' | 'NPC' | 'MISS';
    targetName: string | null;
    catchId: number;
  } | null;
  dancers: DancePerson[];
  scoresThisGame: Record<string, number>;
  timeLeftMs: number;
}

export type KartItemType = 'TURBO' | 'OIL' | 'SHOCK';

export interface KartPlayer {
  playerId: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  nextCheckpoint: number;
  laps: number;
  heldItem: KartItemType | null;
  turboUntil: number;
  spunOutUntil: number;
}

export interface KartCrate {
  id: number;
  x: number;
  y: number;
  active: boolean;
  respawnAt: number;
}

export interface KartCoin {
  id: number;
  x: number;
  y: number;
  active: boolean;
  respawnAt: number;
}

export interface KartOilSlick {
  id: number;
  x: number;
  y: number;
  ownerId: string;
  expiresAt: number;
}

export interface KartState {
  type: 'kart';
  karts: KartPlayer[];
  crates: KartCrate[];
  coins: KartCoin[];
  oilSlicks: KartOilSlick[];
  lastShock: { x: number; y: number; shockId: number } | null;
  scores: Record<string, number>;
  timeLeftMs: number;
}

export interface AuctionVault {
  title: string;
  clue: string;
  isRisky: boolean;
  guaranteedOrMax: number;
  actualValue: number;
}

export interface AuctionState {
  type: 'auction';
  subRound: number;
  totalSubRounds: number;
  vault: AuctionVault;
  bids: Record<string, number | null>;
  hasBid: Record<string, boolean>;
  revealed: boolean;
  winnerIds: string[];
  scoresThisGame: Record<string, number>;
  timeLeftMs: number;
}

export type MiniGameState =
  | BombState
  | ScannerState
  | ChronoState
  | ChestsState
  | MemoryState
  | ReflexState
  | FishingState
  | ArenaState
  | NpcState
  | CrowdState
  | SumoState
  | KitchenState
  | LanternState
  | SniperState
  | MuseumState
  | DuelState
  | DanceState
  | KartState
  | AuctionState;

export interface RoundSummaryEntry {
  playerId: string;
  delta: number;
  reason: string;
}

export interface PodiumAward {
  title: string;
  subtitle: string;
  playerId: string;
}

export interface RoomSnapshot {
  code: string;
  phase: RoomPhase;
  players: Player[];
  readyPlayers: string[];
  maxPlayers: number;
  minPlayers: number;
  totalRounds: number;
  currentRound: number;
  selectedGames: MiniGameId[];
  currentGameId: MiniGameId | null;
  phaseEndsAt: number | null;
  serverTime: number;
  miniGame: MiniGameState | null;
  lastRoundSummary: RoundSummaryEntry[] | null;
  awards: PodiumAward[] | null;
}

export interface ReactionPayload {
  id: string;
  playerId: string;
  playerName: string;
  emoji: string;
  timestamp: number;
}

export interface MiniGameCatalogItem {
  id: MiniGameId;
  title: string;
  category: string;
  shortRule: string;
  detailedSteps: string[];
  scoringRule: string;
  durationLabel: string;
  controlsHint: string;
}

export const MINI_GAME_CATALOG: Record<MiniGameId, MiniGameCatalogItem> = {
  bomb: {
    id: 'bomb',
    title: 'القنبلة الموقوتة',
    category: 'سرعة البديهة',
    shortRule:
      'تخلص من القنبلة فوراً! كل ثانية تبقى معك تحرق نقاطك، وبعد فك القفل لديك 2.5 ثانية فقط لإرسالها.',
    detailedSteps: [
      'يحصل لاعب عشوائي على القنبلة، وتستنزف -8 نقاط كل ثانية تبقى في يده (لا يمكنك الانتظار لآخر ثانية!).',
      'أدخل الرموز الثلاثة (▲ ● ■ ★) بالترتيب. بمجرد فك القفل لديك 2.5 ثانية لاختيار هدفك وإلا يُعاد تشفير القنبلة.',
      'مرّر القنبلة بسرعة لأي منافس لتكسب +15 نقطة وتنجو من الانفجار.',
    ],
    scoringRule: '+15 نقطة للتمرير · +100 للنجاة · -8 نقاط لكل ثانية تحتفظ فيها بالقنبلة.',
    durationLabel: '16–22 ث',
    controlsHint: 'اضغط على الرموز ثم اختر خصمك بسرعة',
  },
  scanner: {
    id: 'scanner',
    title: '١، ٢، ٣… الماسح الضوئي!',
    category: 'هدوء الأعصاب',
    shortRule:
      'تقدم عندما تكون الإشارة خضراء. وبمجرد تحول التنبيه إلى الأحمر، توقف فوراً وإلا ستصعقك الأشعة!',
    detailedSteps: [
      'اضغط باستمرار على زر «تقدم» (أو مفتاح المسافة) طالما أن الماسح الضوئي باللون الأخضر.',
      'عند ظهور التنبيه البرتقالي، لديك أقل من ثانية واحدة للتوقف تماماً.',
      'إذا تحركت أثناء المسح الأحمر، ستتلقى صعقة كهربائية تُرجعك للخلف 18% وتجمدك 1.5 ثانية.',
    ],
    scoringRule: 'الأول +140 نقطة · الثاني +100 · الثالث +70 · الرابع +40.',
    durationLabel: '22 ث',
    controlsHint: 'ضغط مطول على تقدم أو مفتاح المسافة',
  },
  chrono: {
    id: 'chrono',
    title: 'المؤقت الأعمى',
    category: 'الدقة',
    shortRule:
      'يُغلق الغطاء على العداد بعد ثانيتين. اضغط إيقاف في اللحظة الأقرب تماماً للوقت المطلوب!',
    detailedSteps: [
      'يظهر الوقت المستهدف في الأعلى (مثلاً 6.50 ثانية) ويبدأ العداد بالتحرك للجميع.',
      'بعد 2.00 ثانية يُغلق غطاء معدني على الأرقام والعقرب: استمر في العد داخل ذهنك!',
      'اضغط مرة واحدة على «إيقاف!» (أو المسافة) عندما تشعر أنك وصلت للوقت الدقيق.',
    ],
    scoringRule: 'الأقرب للهدف يحصل على +140 نقطة، ثم 100 / 70 / 40 / 20 نقطة.',
    durationLabel: '12 ث',
    controlsHint: 'ضغطة واحدة على إيقاف أو المسافة',
  },
  chests: {
    id: 'chests',
    title: 'تقاسم الغنيمة',
    category: 'الذكاء والخداع',
    shortRule:
      'اختر خزنة سراً في كل جولة. وحدك فيها = الجائزة كاملة. مع آخرين = تقاسم النقاط (أو الفخ)!',
    detailedSteps: [
      'تظهر 4 خزائن بقيم واضحة (+150، +100، +60) مع خزنة مفخخة (-40 نقطة).',
      'اختر خزنة سراً قبل انتهاء 8 ثوانٍ؛ يمكنك تغيير رأيك قبل الإغلاق.',
      'عند فتح الأبواب، إذا اختار عدة لاعبين نفس الخزنة تُقسم النقاط بينهم بالتساوي.',
    ],
    scoringRule: '3 جولات متتالية: اجمع أكبر عدد من النقاط وتجنب الفخ.',
    durationLabel: '3 × 8 ث',
    controlsHint: 'اضغط على الخزنة التي تختارها',
  },
  memory: {
    id: 'memory',
    title: 'الذاكرة الجهنمية',
    category: 'التركيز',
    shortRule:
      'راقب تسلسل الأضواء والأصوات ثم أعد إدخاله دون أي خطأ. أي غلطة تُخرجك من المنافسة!',
    detailedSteps: [
      'في مرحلة المراقبة، تضيء الأزرار بتسلسل معين مع نغمات موسيقية.',
      'عندما يحين دورك، اضغط على نفس الأزرار بنفس الترتيب قبل انتهاء الوقت.',
      'كل موجة ناجحة تضيف زراً جديداً. أي خطأ يقصيك فوراً حتى نهاية اللعبة!',
    ],
    scoringRule: '+40 نقطة لكل موجة ناجحة · +60 نقطة مكافأة للناجين في النهاية.',
    durationLabel: 'حتى 5 موجات',
    controlsHint: 'اضغط على الأزرار الأربعة بالترتيب',
  },
  reflex: {
    id: 'reflex',
    title: 'ردة الفعل الخاطفة',
    category: 'السرعة',
    shortRule:
      'تتوالى الإشارات بسرعة. اضغط فقط عندما يتطابق اللون والشكل تماماً مع الهدف المطلوب!',
    detailedSteps: [
      'احفظ الهدف المطلوب في الأعلى (مثل: زمردي + نجمة).',
      'تظهر إشارات خادعة بسرعة (لون صحيح مع شكل مختلف أو العكس) لإرباكك.',
      'بمجرد ظهور الإشارة المطابقة، اضغط «إطلاق!» (أو المسافة) أسرع من الجميع!',
    ],
    scoringRule: '3 جولات: الأول +90 نقطة · الثاني +65 · الثالث +45 · خطأ = -25 نقطة.',
    durationLabel: '3 جولات سريعة',
    controlsHint: 'اضغط إطلاق أو مفتاح المسافة',
  },
  fishing: {
    id: 'fishing',
    title: 'الصياد والأسماك',
    category: 'تمويه وذكاء',
    shortRule:
      'أحدكم صياد بـ 5 محاولات، والبقية أسماك حقيقية تسبح وسط أسماك آلية (NPC) متطابقة الشكل. يتبادل الجميع دور الصياد!',
    detailedSteps: [
      'في كل جولة يتحول أحد اللاعبين إلى صياد يرى البركة ويحاول كشف اللاعبين الحقيقيين من حركتهم.',
      'إذا كنت سمكة: اسبح بشكل طبيعي مثل الأسماك الآلية (NPC) ولا تفضح نفسك بالارتباك!',
      'الصياد يملك 5 رميات سنارة فقط، وبعد انتهاء الدور يتولى اللاعب التالي دور الصياد.',
    ],
    scoringRule: 'الصياد +50 نقطة لكل لاعب يصطاده · السمكة الناجية +35 نقطة في كل دور.',
    durationLabel: 'دور لكل لاعب',
    controlsHint: 'الصياد: انقر لرمي السنارة · السمكة: الأسهم / WASD أو عصا التحكم',
  },
  arena: {
    id: 'arena',
    title: 'حلبة التروس التصادمية',
    category: 'فيزياء وأكشن',
    shortRule:
      'قُد مركبتك الميكانيكية داخل الحلبة في الوقت الحقيقي، اجمع التروس الذهبية واصدم خصومك نحو المناشير الدوارة!',
    detailedSteps: [
      'حرك مركبتك بالأسهم أو WASD أو بعصا اللمس لجمع التروس الذهبية (+20 نقطة).',
      'التصادم مع اللاعبين يدفعهم بقوة حقيقية حسب الزاوية والسرعة.',
      'احذر من المناشير الدوارة الحمراء: ملامستها تقذفك للخلف وتخصم -15 نقطة!',
    ],
    scoringRule: '+20 نقطة لكل ترس ذهبي · -15 نقطة عند لمس المنشار الدوار.',
    durationLabel: '22 ث',
    controlsHint: 'WASD / الأسهم أو عصا التحكم على الشاشة',
  },
  npc: {
    id: 'npc',
    title: 'NPC — داخل الحشد',
    category: 'تخفي ومطاردة',
    shortRule:
      'حتى 5 لاعبين يختلطون بـ48 من المارة الآليين. لاعب واحد هو القاتل، والبقية ينجزون أهدافاً مختلفة دون لفت الانتباه.',
    detailedSteps: [
      'يتخفى القاتل بين 48 من المارة ويحاول الاقتراب من اللاعبين الآخرين قبل تنفيذ حركة الطعن.',
      'يتحرك الجميع بعصا اللمس، ويستطيعون تقليد المارة بالمشي أو الركض أو الرقص أو الجلوس.',
      'لكل لاعب هدف عشوائي خاص: اجمع أغراضاً أو كرر حركة معينة. لا يراه سواك.',
      'يفوز القاتل إذا قضى على الجميع؛ ويفوز الناجون إذا أكملوا أهدافهم.',
    ],
    scoringRule: 'الفريق الناجي +80 نقطة · القاتل +80 نقطة إذا قضى على الجميع.',
    durationLabel: 'حتى إكمال الأهداف',
    controlsHint: 'عصا الحركة + أزرار تقليد المارة؛ القاتل يحتاج الاقتراب لاستخدام الطعنة',
  },
  crowd: {
    id: 'crowd',
    title: 'المتخفي في الزحام',
    category: 'تمويه وقنص',
    shortRule:
      'قناص واحد بـ 10 طلقات يبحث عن اللاعبين وسط 40 من المارة الآليين (NPC)، بينما يجمع المتخفون 4 أهداف في الساحة بلا حد زمني!',
    detailedSteps: [
      'إذا كنت متخفياً: اجمع 4 أهداف مضيئة وسط الـ 40 NPC وتحرك بتلقائية حتى لا يكتشفك القناص.',
      'عند جمع أي هدف تظهر موجة تنبيه في الساحة تساعد القناص على تحديد مكانك التقريبي!',
      'إذا كنت القناص: راقب الأهداف والموجات واضغط لاقتناص اللاعبين بـ 10 طلقات (بدون وقت محدد).',
    ],
    scoringRule: 'القناص +55 نقطة لكل لاعب (-10 على NPC) · المتخفي +25 لكل هدف و+40 للإكمال و+35 للنجاة.',
    durationLabel: 'بلا وقت (أهداف)',
    controlsHint: 'القناص: اسحب وصوّب بـ 10 طلقات · المتخفي: اجمع 4 أهداف بعصا التحكم',
  },
  sumo: {
    id: 'sumo',
    title: 'سومو الجليد المتكسر',
    category: 'بقاء وفيزياء',
    shortRule:
      'منصة جليدية زلقة تتشقق وتنهار بلاطاتها تدريجياً! ادفع منافسيك نحو الهاوية وابقَ صامداً حتى النهاية.',
    detailedSteps: [
      'الحركة زلقة بفيزياء الجليد الحقيقية؛ استخدم الاندفاع (Space أو زر الدفع) لرمي الخصوم.',
      'البلاطات التي تومض باللون البرتقالي ستسقط في الفراغ بعد لحظات — اهرب للمركز!',
      'كل سقوط لخصم يمنح الباقين نقاط صمود، وآخر صامد ينال مكافأة كبيرة.',
    ],
    scoringRule: '+30 نقطة عن كل خصم يسقط قبلك · +60 مكافأة للناجين في النهاية.',
    durationLabel: '36 ث',
    controlsHint: 'WASD / الأسهم للانزلاق · المسافة للاندفاع القوي',
  },
  kitchen: {
    id: 'kitchen',
    title: 'ورشة التجميع السريعة',
    category: 'سرعة وتخريب',
    shortRule:
      'التقط القطع من الأحزمة الناقلة المتحركة وأوصلها لمحطة التجميع لإنجاز الطلبات — أو خرب عمل خصومك بالدفع!',
    detailedSteps: [
      'شاهد القطعتين المطلوبتين في طلبك، واقترب من الحزام الناقل لالتقاط القطعة الأولى تلقائياً.',
      'أوصل القطع إلى محطة التجميع المضيئة لإكمال الطلب وكسب +45 نقطة.',
      'استخدم زر الاندفاع (Space) للاصطدام بالمنافسين وإسقاط القطع التي يحملونها!',
    ],
    scoringRule: '+45 نقطة لكل طلب مكتمل · +10 نقاط عند إسقاط قطعة خصم.',
    durationLabel: '25 ث',
    controlsHint: 'WASD / الأسهم للحركة · المسافة للاندفاع والتخريب',
  },
  lantern: {
    id: 'lantern',
    title: 'المصباح في الظلام',
    category: 'تسلل ورعب',
    shortRule:
      'حارس يحمل كشافاً ضوئياً في الظلام يطارد المتسللين الذين يحاولون تشغيل المولدات الكهربائية. يتبادل الجميع دور الحارس!',
    detailedSteps: [
      'الحارس يضيء طريقَه بمخروط ضوئي متحرك ويصعق أي متسلل يظهر داخل الضوء.',
      'المتسللون يختبئون في الظلام ويقتربون من المولدات المطفأة لشحنها وتفعيلها (+40 نقطة).',
      'يتناوب كل لاعب على دور الحارس في جولات سريعة ومتوترة.',
    ],
    scoringRule: 'الحارس +55 لكل صيد · المتسللون +40 لكل مولد و+25 للنجاة.',
    durationLabel: 'دور لكل لاعب',
    controlsHint: 'WASD / الأسهم للحركة · الحارس يوجه الكشاف وينقر للصعق',
  },
  sniper: {
    id: 'sniper',
    title: 'قناص النوافذ',
    category: 'مخاطرة وقنص',
    shortRule:
      'أخرج رأسك من المخبأ لتجمع النقاط كل ثانية… لكن احذر، فالقناص يراقب النوافذ وينتظر لحظة ظهورك! يتناوب الجميع على القنص.',
    detailedSteps: [
      'المختبئون يتنقلون بين 6 نوافذ محصنة، وعند الضغط مطولاً على «إخراج الرأس» يجمعون +20 نقطة في الثانية.',
      'بمجرد ترك الزر تختفي فوراً خلف الدرع ولا يمكن للرصاصة إصابتك.',
      'القناص يصوب على النوافذ ويطلق النار لصيد كل من يجرؤ على إخراج رأسه!',
    ],
    scoringRule: 'المختبئ +20 نقطة/ثانية أثناء الظهور · القناص +60 نقطة لكل إصابة مباشرة.',
    durationLabel: 'دور لكل لاعب',
    controlsHint: 'المختبئ: أزرار المخابئ + إخراج الرأس (Space) · القناص: التصويب والنقر',
  },
  museum: {
    id: 'museum',
    title: 'لص المتحف والكاميرات',
    category: 'تسلل ومراقبة',
    shortRule:
      'قائد الأمن يراقب المتحف بكاميرات متحركة و5 نبضات إغلاق، بينما يتسلل اللصوص بين التماثيل لسرقة الجواهر!',
    detailedSteps: [
      'إذا كنت لصاً: تحرك نحو المنصات المضيئة لسرقة الألماس (+35 نقطة) واختبئ خلف التماثيل لتصبح غير مرئي للأمن!',
      'إذا كنت قائد الأمن: وجّه الكاميرات لكشف اللصوص خارج التغطية واضغط فوراً على المسح الليزري للقبض عليهم.',
      'يتناوب كل لاعب على دور قائد الأمن في جولات سريعة.',
    ],
    scoringRule: 'القائد +55 لكل لص يقبض عليه · اللص +35 لكل ماسة و+20 للنجاة.',
    durationLabel: 'دور لكل لاعب',
    controlsHint: 'اللص: عصا التحكم / WASD · الأمن: التوجيه والنقر على القاعة',
  },
  duel: {
    id: 'duel',
    title: 'مبارزة الغرب المتوحش',
    category: 'سرعة سحب',
    shortRule:
      'قف وجهاً لوجه في شارع الغرب! انتظر إشارة «أطلق النار!» وتجاهل التمويه — من يسحب أسرع يفوز!',
    detailedSteps: [
      'ضع إصبعك على زر الإطلاق وانتظر بصبر خلال مرحلة التوتر.',
      'احذر من رسائل التمويه الخادعة! أي ضغط قبل الإشارة الحقيقية يخصم -25 نقطة ويعطل مسدسك.',
      'فور ظهور «أطلق النار!» اضغط بأقصى سرعة لتحصد نقاط المركز الأول.',
    ],
    scoringRule: '3 مبارزات: الأول +90 · الثاني +65 · الثالث +45 · انطلاقة خاطئة -25 نقطة.',
    durationLabel: '3 مبارزات',
    controlsHint: 'ضغطة واحدة خاطفة عند الإشارة (أو مفتاح المسافة)',
  },
  dance: {
    id: 'dance',
    title: 'الرقصة المتزامنة',
    category: 'إيقاع وتمويه',
    shortRule:
      'الجميع يرقصون وسط 18 راقصاً آلياً (NPC)! أي خطأ في اتجاه الإيقاع يفضحك أمام المنسق الذي يملك 5 كشافات صيد.',
    detailedSteps: [
      'إذا كنت راقصاً: نفّذ السهم المطلوب (▲ ▼ ◀ ▶) قبل انتهاء الإيقاع لتبدو مثل الـ NPC (+15 نقطة) وإلا ستتعثر وتنكشف!',
      'يمكنك التحرك بعصا التحكم لتغيير موقعك وسط الزحام.',
      'إذا كنت منسق الحفل (DJ): راقب من يتعثر أو يتحرك بغرابة واضغط كشافك عليه لصيده.',
    ],
    scoringRule: 'المنسق +55 لكل لاعب (-10 على NPC) · الراقص +15 لكل إيقاع متزامن و+30 للنجاة.',
    durationLabel: 'دور لكل لاعب',
    controlsHint: 'الراقص: أزرار الأسهم الأربعة + عصا التحكم · المنسق: النقر على المشبوه',
  },
  kart: {
    id: 'kart',
    title: 'سباق العربات المُلغّمة',
    category: 'سباق وفيزياء',
    shortRule:
      'انطلق بعربتك في المضمار الدائري، اعبر البوابات، اجمع العملات والتقط الصناديق لإطلاق التوربو أو فخ الزيت!',
    detailedSteps: [
      'قُد عربتك حول المضمار بالترتيب عبر البوابات الأربع (+25 نقطة لكل بوابة و+35 للفة كاملة).',
      'التقط الصناديق المضيئة لتحصل على توربو خارق، أو بقعة زيت تزحلق الخصوم، أو صدمة كهربائية!',
      'اضغط زر الأداة (أو المسافة) في اللحظة المناسبة لقلب نتيجة السباق.',
    ],
    scoringRule: '+25 نقطة لكل بوابة · +35 لإكمال اللفة · +15 للعملة أو الصعق.',
    durationLabel: '24 ث',
    controlsHint: 'عصا التحكم / WASD للقيادة · زر الأداة / المسافة لتفعيل الصندوق',
  },
  auction: {
    id: 'auction',
    title: 'المزاد السري',
    category: 'تخمين ومغامرة',
    shortRule:
      'خزائن مغلقة بقيم مضمونة أو مفخخة! زايد سراً بنقاطك؛ صاحب أعلى مزايدة يحصل على الفارق بين قيمة الخزنة ومزايدته.',
    detailedSteps: [
      'تظهر خزنة جديدة في كل جولة مع تلميح واضح عن قيمتها أو نسبة خطورتها.',
      'اختر قيمة مزايدتك سراً (0، 15، 30، 50، أو 75 نقطة) قبل نفاد الوقت.',
      'صاحب أعلى عرض يفوز بمحتوى الخزنة مطروحاً منه قيمة عرضه — وقد يكون الصندوق فخاً!',
    ],
    scoringRule: '4 جولات مزاد: الربح = قيمة الخزنة الحقيقية - قيمة المزايدة الفائزة.',
    durationLabel: '4 × 8 ث',
    controlsHint: 'اضغط على قيمة العرض التي تختارها سراً',
  },
};

export type ClientMessage =
  | {
      type: 'room:create';
      playerName: string;
      avatar: AvatarId;
      sessionToken: string;
    }
  | {
      type: 'room:join';
      code: string;
      playerName: string;
      avatar: AvatarId;
      sessionToken: string;
    }
  | {
      type: 'room:reconnect';
      code: string;
      sessionToken: string;
    }
  | {
      type: 'room:leave';
    }
  | {
      type: 'room:updateSettings';
      totalRounds?: number;
      selectedGames?: MiniGameId[];
    }
  | {
      type: 'room:addBot';
    }
  | {
      type: 'room:removeBot';
      botId: string;
    }
  | {
      type: 'room:start';
    }
  | {
      type: 'room:restart';
    }
  | {
      type: 'room:forceStartRound';
    }
  | {
      type: 'room:reaction';
      emoji: string;
    }
  | {
      type: 'game:ready';
      ready: boolean;
    }
  | {
      type: 'game:bombSymbol';
      symbol: BombSymbol;
    }
  | {
      type: 'game:bombPass';
      targetPlayerId: string;
    }
  | {
      type: 'game:scannerMove';
      active: boolean;
    }
  | {
      type: 'game:chronoStop';
    }
  | {
      type: 'game:chestPick';
      chestId: number;
    }
  | {
      type: 'game:memoryPress';
      padIndex: number;
    }
  | {
      type: 'game:reflexTrigger';
    }
  | {
      type: 'game:moveInput';
      dx: number;
      dy: number;
    }
  | {
      type: 'game:npcAction';
      action: NpcAction;
    }
  | {
      type: 'game:npcAttack';
    }
  | {
      type: 'game:fishingAim';
      x: number;
      y: number;
    }
  | {
      type: 'game:fishingCast';
      x: number;
      y: number;
    }
  | {
      type: 'game:crowdAim';
      x: number;
      y: number;
    }
  | {
      type: 'game:crowdShoot';
      x: number;
      y: number;
    }
  | {
      type: 'game:arenaDash';
    }
  | {
      type: 'game:lanternAim';
      angle: number;
    }
  | {
      type: 'game:lanternZap';
    }
  | {
      type: 'game:sniperAim';
      x: number;
      y: number;
    }
  | {
      type: 'game:sniperShoot';
      x: number;
      y: number;
    }
  | {
      type: 'game:sniperPeek';
      peeking: boolean;
    }
  | {
      type: 'game:sniperMoveCover';
      coverIndex: number;
    }
  | {
      type: 'game:museumAim';
      x: number;
      y: number;
    }
  | {
      type: 'game:museumScan';
      x: number;
      y: number;
    }
  | {
      type: 'game:duelFire';
    }
  | {
      type: 'game:danceStep';
      dir: DanceDirection;
    }
  | {
      type: 'game:danceAim';
      x: number;
      y: number;
    }
  | {
      type: 'game:danceCatch';
      x: number;
      y: number;
    }
  | {
      type: 'game:kartUseItem';
    }
  | {
      type: 'game:auctionBid';
      amount: number;
    };

export type ServerMessage =
  | {
      type: 'room:state';
      snapshot: RoomSnapshot;
      youId: string;
    }
  | {
      type: 'room:error';
      message: string;
    }
  | {
      type: 'room:reaction';
      reaction: ReactionPayload;
    }
  | {
      type: 'room:left';
    };
