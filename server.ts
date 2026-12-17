import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import type {
  ArenaBotEntity,
  ArenaGearItem,
  ArenaState,
  AuctionState,
  AuctionVault,
  AvatarId,
  BombState,
  BombSymbol,
  ChestsState,
  ChronoState,
  ClientMessage,
  CrowdPerson,
  CrowdState,
  DanceDirection,
  DancePerson,
  DanceState,
  DuelState,
  FishEntity,
  FishingState,
  KartCoin,
  KartCrate,
  KartItemType,
  KartPlayer,
  KartState,
  KitchenBeltItem,
  KitchenPartType,
  KitchenState,
  KitchenWorker,
  LanternGenerator,
  LanternRunner,
  LanternState,
  MemoryState,
  MiniGameId,
  MuseumPedestal,
  MuseumState,
  MuseumStatue,
  MuseumThief,
  NpcAction,
  NpcObjective,
  NpcPerson,
  NpcState,
  Player,
  PlayerColor,
  PodiumAward,
  ReflexColor,
  ReflexShape,
  ReflexState,
  RoomSnapshot,
  RoundSummaryEntry,
  ScannerState,
  ServerMessage,
  SniperPeeker,
  SniperState,
  SumoBot,
  SumoState,
  SumoTile,
} from './src/shared/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MAX_PLAYERS = 5;
const MIN_PLAYERS = 2;

const PLAYER_COLORS: PlayerColor[] = ['amber', 'emerald', 'sky', 'rose', 'violet'];
const AVATARS: AvatarId[] = ['gear', 'bolt', 'prism', 'spark', 'core'];
const BOT_NAMES = ['برغي', 'شرارة', 'مكبس', 'توربو', 'ترس'];
const ALL_GAMES: MiniGameId[] = [
  'bomb',
  'fishing',
  'arena',
  'npc',
  'crowd',
  'sumo',
  'kitchen',
  'lantern',
  'sniper',
  'museum',
  'duel',
  'dance',
  'kart',
  'auction',
  'scanner',
  'chrono',
  'chests',
  'memory',
  'reflex',
];
const BOMB_SYMBOLS: BombSymbol[] = ['▲', '●', '■', '★'];
const REFLEX_COLORS: ReflexColor[] = ['emerald', 'amber', 'sky', 'rose'];
const REFLEX_SHAPES: ReflexShape[] = ['star', 'bolt', 'shield', 'gear'];

interface ServerPlayer extends Player {
  sessionToken: string;
  ws: WebSocket | null;
}

interface RoomInternal {
  code: string;
  phase: RoomSnapshot['phase'];
  players: ServerPlayer[];
  totalRounds: number;
  currentRound: number;
  selectedGames: MiniGameId[];
  gameQueue: MiniGameId[];
  currentGameId: MiniGameId | null;
  phaseEndsAt: number | null;
  miniGame: RoomSnapshot['miniGame'];
  lastRoundSummary: RoundSummaryEntry[] | null;
  awards: PodiumAward[] | null;
  timers: Set<ReturnType<typeof setTimeout>>;
  intervals: Set<ReturnType<typeof setInterval>>;
  cleanupTimer: ReturnType<typeof setTimeout> | null;
  scannerMoving: Record<string, boolean>;
  bombEndAt: number;
  chronoStartAt: number;
  reflexSignalCounter: number;
  reflexRoundResolved: boolean;
  reflexTargetShownAt: number | null;
  memoryWaveScores: Record<string, number>;
  readyPlayers: Set<string>;
  introLaunching: boolean;
  moveInputs: Record<string, { dx: number; dy: number }>;
  fishingCastCounter: number;
  fishingTurnEnding: boolean;
  crowdShotCounter: number;
  crowdTurnEnding: boolean;
  sniperShotCounter: number;
  sniperTurnEnding: boolean;
  lanternTurnEnding: boolean;
  museumScanCounter: number;
  museumTurnEnding: boolean;
  duelSubRoundResolved: boolean;
  duelDrawAt: number | null;
  danceCatchCounter: number;
  danceTurnEnding: boolean;
  kartShockCounter: number;
}

const rooms = new Map<string, RoomInternal>();
const socketToRoom = new Map<WebSocket, { code: string; playerId: string }>();

function randomId(len = 10): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let out = '';
  for (let i = 0; i < len; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function generateRoomCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 50; attempt++) {
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return String(Math.floor(1000 + Math.random() * 9000));
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function nextAvailableColor(room: RoomInternal): PlayerColor {
  const used = new Set(room.players.map((p) => p.color));
  return PLAYER_COLORS.find((c) => !used.has(c)) ?? PLAYER_COLORS[room.players.length % PLAYER_COLORS.length];
}

function createEmptyStats(): Player['stats'] {
  return {
    bombPasses: 0,
    bestChronoDelta: null,
    chestsWon: 0,
    reflexHits: 0,
    scannerWins: 0,
    memoryWaves: 0,
  };
}

function clearRoomAsync(room: RoomInternal): void {
  for (const t of room.timers) clearTimeout(t);
  room.timers.clear();
  for (const iv of room.intervals) clearInterval(iv);
  room.intervals.clear();
}

function addRoomTimeout(room: RoomInternal, fn: () => void, ms: number): ReturnType<typeof setTimeout> {
  const t = setTimeout(() => {
    room.timers.delete(t);
    fn();
  }, ms);
  room.timers.add(t);
  return t;
}

function addRoomInterval(room: RoomInternal, fn: () => void, ms: number): ReturnType<typeof setInterval> {
  const iv = setInterval(fn, ms);
  room.intervals.add(iv);
  return iv;
}

function sanitizePlayer(p: ServerPlayer): Player {
  return {
    id: p.id,
    name: p.name,
    color: p.color,
    avatar: p.avatar,
    isHost: p.isHost,
    isBot: p.isBot,
    connected: p.connected,
    score: p.score,
    roundScore: p.roundScore,
    wins: p.wins,
    stats: { ...p.stats },
  };
}

function buildSnapshotForPlayer(room: RoomInternal): RoomSnapshot {
  let sanitizedMiniGame = room.miniGame;

  if (room.miniGame?.type === 'chrono' && !room.miniGame.revealed) {
    const hiddenStopped: Record<string, number | null> = {};
    for (const p of room.players) {
      hiddenStopped[p.id] = null;
    }
    sanitizedMiniGame = {
      ...room.miniGame,
      stoppedAt: hiddenStopped,
    };
  }

  if (room.miniGame?.type === 'chests' && !room.miniGame.revealed) {
    const hiddenPicks: Record<string, number | null> = {};
    for (const p of room.players) {
      hiddenPicks[p.id] = null;
    }
    sanitizedMiniGame = {
      ...room.miniGame,
      picks: hiddenPicks,
    };
  }

  if (room.miniGame?.type === 'auction' && !room.miniGame.revealed) {
    const hiddenBids: Record<string, number | null> = {};
    for (const p of room.players) {
      hiddenBids[p.id] = null;
    }
    sanitizedMiniGame = {
      ...room.miniGame,
      vault: {
        ...room.miniGame.vault,
        actualValue: 0,
      },
      bids: hiddenBids,
    };
  }

  return {
    code: room.code,
    phase: room.phase,
    players: room.players.map(sanitizePlayer),
    readyPlayers: Array.from(room.readyPlayers),
    maxPlayers: MAX_PLAYERS,
    minPlayers: MIN_PLAYERS,
    totalRounds: room.totalRounds,
    currentRound: room.currentRound,
    selectedGames: [...room.selectedGames],
    currentGameId: room.currentGameId,
    phaseEndsAt: room.phaseEndsAt,
    serverTime: Date.now(),
    miniGame: sanitizedMiniGame,
    lastRoundSummary: room.lastRoundSummary,
    awards: room.awards,
  };
}

function sendMsg(ws: WebSocket | null, msg: ServerMessage): void {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify(msg));
}

function broadcastRoom(room: RoomInternal, skipIfCongested = false): void {
  const baseSnapshot = buildSnapshotForPlayer(room);

  for (const player of room.players) {
    if (player.isBot || !player.ws || player.ws.readyState !== WebSocket.OPEN) continue;
    if (skipIfCongested && player.ws.bufferedAmount > 32768) continue;

    // Reveal own chrono / chest choice to the player themselves so UI reflects their selection
    let snapshot = baseSnapshot;
    if (room.miniGame?.type === 'chrono' && !room.miniGame.revealed) {
      snapshot = {
        ...baseSnapshot,
        miniGame: {
          ...baseSnapshot.miniGame!,
          type: 'chrono',
          stoppedAt: {
            ...(baseSnapshot.miniGame as ChronoState).stoppedAt,
            [player.id]: room.miniGame.stoppedAt[player.id] ?? null,
          },
        } as ChronoState,
      };
    } else if (room.miniGame?.type === 'chests' && !room.miniGame.revealed) {
      snapshot = {
        ...baseSnapshot,
        miniGame: {
          ...baseSnapshot.miniGame!,
          type: 'chests',
          picks: {
            ...(baseSnapshot.miniGame as ChestsState).picks,
            [player.id]: room.miniGame.picks[player.id] ?? null,
          },
        } as ChestsState,
      };
    } else if (room.miniGame?.type === 'fishing') {
      const fg = room.miniGame;
      const maskedFishes = fg.fishes.map((f) => {
        if (f.caught || f.playerId === player.id) return f;
        return { ...f, isNpc: true, playerId: null };
      });
      snapshot = {
        ...baseSnapshot,
        miniGame: {
          ...fg,
          fishes: maskedFishes,
        } as FishingState,
      };
    } else if (room.miniGame?.type === 'npc') {
      const ng = room.miniGame;
      const myKiller = ng.people.find((person) => person.playerId === ng.killerId);
      const maskedPeople = ng.people.map((person, index) => {
        if (person.eliminated || person.playerId === player.id) return person;
        return {
          ...person,
          id: person.isNpc ? person.id : `npc_unknown_${index}`,
          isNpc: true,
          playerId: null,
        };
      });
      snapshot = {
        ...baseSnapshot,
        miniGame: {
          ...ng,
          isKiller: ng.killerId === player.id,
          attackReady:
            ng.killerId === player.id &&
            Boolean(
              myKiller &&
                ng.people.some(
                  (person) =>
                    !person.isNpc &&
                    person.playerId !== ng.killerId &&
                    !person.eliminated &&
                    Math.hypot(person.x - myKiller.x, person.y - myKiller.y) <= 36
                )
            ),
          killerId: ng.ended || ng.killerId === player.id ? ng.killerId : '',
          people: maskedPeople,
          objectivesByPlayer:
            ng.killerId === player.id ? {} : { [player.id]: ng.objectivesByPlayer[player.id] },
          scores: ng.ended ? ng.scores : { [player.id]: ng.scores[player.id] ?? 0 },
        } as NpcState,
      };
    } else if (room.miniGame?.type === 'crowd') {
      const cg = room.miniGame;
      const maskedPeople = cg.people.map((p) => {
        if (p.eliminated || p.playerId === player.id) return p;
        return { ...p, isNpc: true, playerId: null };
      });
      snapshot = {
        ...baseSnapshot,
        miniGame: {
          ...cg,
          people: maskedPeople,
          objectivesByPlayer:
            player.id === cg.sniperId
              ? {}
              : { [player.id]: cg.objectivesByPlayer[player.id] ?? 0 },
          pickupPulses: player.id === cg.sniperId ? cg.pickupPulses : [],
        } as CrowdState,
      };
    } else if (room.miniGame?.type === 'lantern') {
      const lg = room.miniGame;
      if (player.id === lg.guardId) {
        const maskedRunners = lg.runners.map((r) => {
          if (r.visibleToGuard || r.caught) return r;
          return { ...r, x: -999, y: -999 };
        });
        snapshot = {
          ...baseSnapshot,
          miniGame: {
            ...lg,
            runners: maskedRunners,
          } as LanternState,
        };
      }
    } else if (room.miniGame?.type === 'museum') {
      const mg = room.miniGame;
      if (player.id === mg.chiefId) {
        const maskedThieves = mg.thieves.map((th) => {
          if (!th.hidden || th.caught) return th;
          return { ...th, x: -999, y: -999 };
        });
        snapshot = {
          ...baseSnapshot,
          miniGame: {
            ...mg,
            thieves: maskedThieves,
          } as MuseumState,
        };
      }
    } else if (room.miniGame?.type === 'dance') {
      const dg = room.miniGame;
      const maskedDancers = dg.dancers.map((d) => {
        if (d.eliminated || d.playerId === player.id) return d;
        return { ...d, isNpc: true, playerId: null };
      });
      snapshot = {
        ...baseSnapshot,
        miniGame: {
          ...dg,
          dancers: maskedDancers,
        } as DanceState,
      };
    } else if (room.miniGame?.type === 'auction' && !room.miniGame.revealed) {
      snapshot = {
        ...baseSnapshot,
        miniGame: {
          ...baseSnapshot.miniGame!,
          type: 'auction',
          bids: {
            ...(baseSnapshot.miniGame as AuctionState).bids,
            [player.id]: room.miniGame.bids[player.id] ?? null,
          },
        } as AuctionState,
      };
    }

    sendMsg(player.ws, {
      type: 'room:state',
      snapshot,
      youId: player.id,
    });
  }
}

function scheduleCleanupIfEmpty(room: RoomInternal): void {
  const hasConnectedHuman = room.players.some((p) => !p.isBot && p.connected);
  if (hasConnectedHuman) {
    if (room.cleanupTimer) {
      clearTimeout(room.cleanupTimer);
      room.cleanupTimer = null;
    }
    return;
  }
  if (!room.cleanupTimer) {
    room.cleanupTimer = setTimeout(() => {
      clearRoomAsync(room);
      rooms.delete(room.code);
    }, 90_000);
  }
}

function buildQueue(selected: MiniGameId[], totalRounds: number): MiniGameId[] {
  const pool = selected.length > 0 ? selected : ALL_GAMES;
  const queue: MiniGameId[] = [];
  while (queue.length < totalRounds) {
    const batch = shuffle(pool);
    // Avoid immediate repeat across batch boundary when pool has >= 2 games
    if (queue.length > 0 && batch.length > 1 && batch[0] === queue[queue.length - 1]) {
      [batch[0], batch[1]] = [batch[1], batch[0]];
    }
    queue.push(...batch);
  }
  return queue.slice(0, totalRounds);
}

function checkAllReadyAndLaunch(room: RoomInternal): void {
  if (room.phase !== 'INTRO' || room.introLaunching || !room.currentGameId) return;
  const requiredHumans = room.players.filter((p) => !p.isBot && p.connected);
  const targetPlayers = requiredHumans.length > 0 ? requiredHumans : room.players.filter((p) => !p.isBot);
  const allReady = targetPlayers.every((p) => room.readyPlayers.has(p.id));
  if (!allReady) return;

  room.introLaunching = true;
  const gameToLaunch = room.currentGameId;
  room.phaseEndsAt = Date.now() + 1200;
  broadcastRoom(room);

  addRoomTimeout(room, () => {
    launchMiniGame(room, gameToLaunch);
  }, 1200);
}

function startNextRound(room: RoomInternal): void {
  clearRoomAsync(room);
  if (room.currentRound >= room.totalRounds) {
    finishMatchToPodium(room);
    return;
  }

  room.currentRound += 1;
  const nextGame = room.gameQueue[room.currentRound - 1] ?? ALL_GAMES[(room.currentRound - 1) % ALL_GAMES.length];
  room.currentGameId = nextGame;
  room.phase = 'INTRO';
  room.introLaunching = false;
  room.readyPlayers = new Set(room.players.filter((p) => p.isBot).map((p) => p.id));
  room.miniGame = null;
  room.lastRoundSummary = null;
  for (const p of room.players) {
    p.roundScore = 0;
  }
  room.phaseEndsAt = null;
  broadcastRoom(room);
}

function concludeRound(room: RoomInternal, summary: RoundSummaryEntry[]): void {
  clearRoomAsync(room);

  // Award round win(s) to highest delta(s) > 0
  const maxDelta = Math.max(...summary.map((s) => s.delta), 0);
  for (const entry of summary) {
    const player = room.players.find((p) => p.id === entry.playerId);
    if (!player) continue;
    player.roundScore = entry.delta;
    player.score = Math.max(0, player.score + entry.delta);
    if (maxDelta > 0 && entry.delta === maxDelta) {
      player.wins += 1;
    }
  }

  room.phase = 'ROUND_RESULTS';
  room.lastRoundSummary = summary;
  room.phaseEndsAt = Date.now() + 5000;
  broadcastRoom(room);

  addRoomTimeout(room, () => {
    if (room.currentRound >= room.totalRounds) {
      finishMatchToPodium(room);
    } else {
      startNextRound(room);
    }
  }, 5000);
}

function finishMatchToPodium(room: RoomInternal): void {
  clearRoomAsync(room);
  room.phase = 'PODIUM';
  room.phaseEndsAt = null;
  room.miniGame = null;

  const sorted = [...room.players].sort((a, b) => b.score - a.score);
  const awards: PodiumAward[] = [];

  if (sorted[0]) {
    awards.push({
      title: 'الميكانيكي الأعظم',
      subtitle: `${sorted[0].score} نقطة في الترتيب العام`,
      playerId: sorted[0].id,
    });
  }

  const bombKing = [...room.players].sort((a, b) => b.stats.bombPasses - a.stats.bombPasses)[0];
  if (bombKing && bombKing.stats.bombPasses > 0) {
    awards.push({
      title: 'بطل القنبلة الموقوتة',
      subtitle: `${bombKing.stats.bombPasses} تمريرات ناجحة`,
      playerId: bombKing.id,
    });
  }

  const chronoAce = [...room.players]
    .filter((p) => p.stats.bestChronoDelta !== null)
    .sort((a, b) => (a.stats.bestChronoDelta ?? 99999) - (b.stats.bestChronoDelta ?? 99999))[0];
  if (chronoAce && chronoAce.stats.bestChronoDelta !== null) {
    awards.push({
      title: 'الساعة البشرية',
      subtitle: `أدق فارق زمني ${(chronoAce.stats.bestChronoDelta / 1000).toFixed(2)} ث`,
      playerId: chronoAce.id,
    });
  }

  const chestFox = [...room.players].sort((a, b) => b.stats.chestsWon - a.stats.chestsWon)[0];
  if (chestFox && chestFox.stats.chestsWon > 0) {
    awards.push({
      title: 'ثعلب الغنائم',
      subtitle: `${chestFox.stats.chestsWon} خزائن منفردة`,
      playerId: chestFox.id,
    });
  }

  room.awards = awards.slice(0, 3);
  broadcastRoom(room);
}

function launchMiniGame(room: RoomInternal, gameId: MiniGameId): void {
  clearRoomAsync(room);
  room.phase = 'PLAYING';
  room.moveInputs = {};
  room.fishingTurnEnding = false;

  switch (gameId) {
    case 'bomb':
      startBombGame(room);
      break;
    case 'scanner':
      startScannerGame(room);
      break;
    case 'chrono':
      startChronoGame(room);
      break;
    case 'chests':
      startChestsGame(room);
      break;
    case 'memory':
      startMemoryGame(room);
      break;
    case 'reflex':
      startReflexGame(room);
      break;
    case 'fishing':
      startFishingGame(room);
      break;
    case 'arena':
      startArenaGame(room);
      break;
    case 'npc':
      startNpcGame(room);
      break;
    case 'crowd':
      startCrowdGame(room);
      break;
    case 'sumo':
      startSumoGame(room);
      break;
    case 'kitchen':
      startKitchenGame(room);
      break;
    case 'lantern':
      startLanternGame(room);
      break;
    case 'sniper':
      startSniperGame(room);
      break;
    case 'museum':
      startMuseumGame(room);
      break;
    case 'duel':
      startDuelGame(room);
      break;
    case 'dance':
      startDanceGame(room);
      break;
    case 'kart':
      startKartGame(room);
      break;
    case 'auction':
      startAuctionGame(room);
      break;
  }
}

// ============================================================================
// MINI-GAME 1: BOMBE A RETARDEMENT (avec pénalité de rétention anti-triche)
// ============================================================================
function randomBombCode(): BombSymbol[] {
  return [
    BOMB_SYMBOLS[Math.floor(Math.random() * BOMB_SYMBOLS.length)],
    BOMB_SYMBOLS[Math.floor(Math.random() * BOMB_SYMBOLS.length)],
    BOMB_SYMBOLS[Math.floor(Math.random() * BOMB_SYMBOLS.length)],
  ];
}

function startBombGame(room: RoomInternal): void {
  const duration = 17000 + Math.floor(Math.random() * 5500);
  const startAt = Date.now();
  room.bombEndAt = startAt + duration;
  room.phaseEndsAt = room.bombEndAt;

  const initialHolder = room.players[Math.floor(Math.random() * room.players.length)];
  const progressByPlayer: Record<string, number> = {};
  const jammedUntilByPlayer: Record<string, number> = {};
  const drainByPlayer: Record<string, number> = {};

  for (const p of room.players) {
    progressByPlayer[p.id] = 0;
    jammedUntilByPlayer[p.id] = 0;
    drainByPlayer[p.id] = 0;
  }

  const state: BombState = {
    type: 'bomb',
    holderId: initialHolder.id,
    targetCode: randomBombCode(),
    progressByPlayer,
    jammedUntilByPlayer,
    drainByPlayer,
    codeExpiresAt: null,
    passCount: 0,
    heat: 0,
    explodedPlayerId: null,
    lastPassFrom: null,
    lastPassTo: null,
  };
  room.miniGame = state;
  broadcastRoom(room);

  let nextBotStepAt = Date.now() + 650;
  let lastDrainTick = Date.now();
  addRoomInterval(room, () => {
    const st = room.miniGame;
    if (!st || st.type !== 'bomb' || st.explodedPlayerId) return;

    const now = Date.now();
    const ratio = Math.min(1, Math.max(0, (now - startAt) / duration));
    st.heat = Math.round(ratio * 100);

    // Anti-camp burn: deduct 8 pts every 1000ms while holding the bomb
    if (now - lastDrainTick >= 1000) {
      lastDrainTick += 1000;
      st.drainByPlayer[st.holderId] = (st.drainByPlayer[st.holderId] ?? 0) + 8;
    }

    // Anti-camp lock expiry: if unlocked and not passed within 2.5s, re-scramble!
    if (st.codeExpiresAt && now >= st.codeExpiresAt) {
      st.progressByPlayer[st.holderId] = 0;
      st.targetCode = randomBombCode();
      st.codeExpiresAt = null;
    }

    // Check explosion
    if (now >= room.bombEndAt) {
      st.explodedPlayerId = st.holderId;
      st.heat = 100;
      st.codeExpiresAt = null;
      broadcastRoom(room);

      const summary: RoundSummaryEntry[] = room.players.map((p) => {
        const survived = p.id !== st.explodedPlayerId;
        const passBonus = p.roundScore;
        const drain = st.drainByPlayer[p.id] ?? 0;
        const delta = (survived ? 100 : 0) + passBonus - drain;
        return {
          playerId: p.id,
          delta,
          reason: survived
            ? `نجا (+100)${passBonus > 0 ? ` · +${passBonus} تمرير` : ''}${drain > 0 ? ` · -${drain} احتفاظ` : ''}`
            : `انفجرت به القنبلة!${drain > 0 ? ` (-${drain} احتفاظ)` : ''}`,
        };
      });
      for (const p of room.players) p.roundScore = 0;

      addRoomTimeout(room, () => {
        concludeRound(room, summary);
      }, 2100);
      return;
    }

    // Bot holding bomb?
    const holder = room.players.find((p) => p.id === st.holderId);
    if (holder?.isBot && now >= nextBotStepAt && now >= (st.jammedUntilByPlayer[holder.id] ?? 0)) {
      const prog = st.progressByPlayer[holder.id] ?? 0;
      if (prog < 3) {
        if (Math.random() < 0.08) {
          st.progressByPlayer[holder.id] = 0;
          st.jammedUntilByPlayer[holder.id] = now + 700;
        } else {
          st.progressByPlayer[holder.id] = prog + 1;
          if (prog + 1 >= 3) {
            st.codeExpiresAt = now + 2500;
          }
        }
        nextBotStepAt = now + 480 + Math.floor(Math.random() * 240);
      } else {
        const others = room.players.filter((p) => p.id !== holder.id);
        const target = others[Math.floor(Math.random() * others.length)];
        if (target) {
          passBomb(room, holder.id, target.id);
        }
        nextBotStepAt = now + 700;
      }
    }

    broadcastRoom(room);
  }, 200);
}

function passBomb(room: RoomInternal, fromId: string, toId: string): void {
  const st = room.miniGame;
  if (!st || st.type !== 'bomb' || st.explodedPlayerId) return;
  if (st.holderId !== fromId || fromId === toId) return;
  if ((st.progressByPlayer[fromId] ?? 0) < 3) return;
  const targetExists = room.players.some((p) => p.id === toId);
  if (!targetExists) return;

  const sender = room.players.find((p) => p.id === fromId);
  if (sender) {
    sender.roundScore += 15;
    sender.stats.bombPasses += 1;
  }

  st.lastPassFrom = fromId;
  st.lastPassTo = toId;
  st.holderId = toId;
  st.passCount += 1;
  st.codeExpiresAt = null;
  st.targetCode = randomBombCode();
  for (const p of room.players) {
    st.progressByPlayer[p.id] = 0;
  }
  broadcastRoom(room);
}

// ============================================================================
// MINI-GAME 2: 1, 2, 3... SCANNER !
// ============================================================================
function startScannerGame(room: RoomInternal): void {
  const duration = 22000;
  const endAt = Date.now() + duration;
  room.phaseEndsAt = endAt;
  room.scannerMoving = {};

  const positions: Record<string, number> = {};
  const stunnedUntil: Record<string, number> = {};
  for (const p of room.players) {
    positions[p.id] = 0;
    stunnedUntil[p.id] = 0;
    room.scannerMoving[p.id] = false;
  }

  const state: ScannerState = {
    type: 'scanner',
    light: 'GREEN',
    positions,
    stunnedUntil,
    finishOrder: [],
    timeLeftMs: duration,
  };
  room.miniGame = state;
  broadcastRoom(room);

  // Light cycle scheduler
  const scheduleLightPhase = (nextLight: 'GREEN' | 'WARN' | 'RED') => {
    const st = room.miniGame;
    if (!st || st.type !== 'scanner' || room.phase !== 'PLAYING') return;
    st.light = nextLight;

    // Bot reaction scheduling
    if (nextLight === 'GREEN') {
      for (const p of room.players) {
        if (p.isBot) {
          addRoomTimeout(room, () => {
            if (room.miniGame?.type === 'scanner' && room.miniGame.light === 'GREEN') {
              room.scannerMoving[p.id] = true;
            }
          }, 180 + Math.floor(Math.random() * 260));
        }
      }
      const greenMs = 2000 + Math.floor(Math.random() * 1600);
      addRoomTimeout(room, () => scheduleLightPhase('WARN'), greenMs);
    } else if (nextLight === 'WARN') {
      for (const p of room.players) {
        if (p.isBot) {
          const reactDelay = 250 + Math.floor(Math.random() * 580); // Occasionally late into RED!
          addRoomTimeout(room, () => {
            room.scannerMoving[p.id] = false;
          }, reactDelay);
        }
      }
      addRoomTimeout(room, () => scheduleLightPhase('RED'), 700);
    } else {
      const redMs = 1300 + Math.floor(Math.random() * 1100);
      addRoomTimeout(room, () => scheduleLightPhase('GREEN'), redMs);
    }
    broadcastRoom(room);
  };

  scheduleLightPhase('GREEN');

  let tickCounter = 0;
  addRoomInterval(room, () => {
    const st = room.miniGame;
    if (!st || st.type !== 'scanner') return;
    const now = Date.now();
    st.timeLeftMs = Math.max(0, endAt - now);

    for (const p of room.players) {
      if (st.finishOrder.includes(p.id)) continue;
      if (now < (st.stunnedUntil[p.id] ?? 0)) continue;

      if (room.scannerMoving[p.id]) {
        if (st.light === 'RED') {
          st.positions[p.id] = Math.max(0, (st.positions[p.id] ?? 0) - 18);
          st.stunnedUntil[p.id] = now + 1500;
          room.scannerMoving[p.id] = false;
        } else {
          st.positions[p.id] = Math.min(100, (st.positions[p.id] ?? 0) + 1.15);
          if (st.positions[p.id] >= 100) {
            st.finishOrder.push(p.id);
            room.scannerMoving[p.id] = false;
          }
        }
      }
    }

    tickCounter += 1;
    const allDone = st.finishOrder.length === room.players.length;
    if (allDone || st.timeLeftMs <= 0) {
      const ranked = [...room.players].sort((a, b) => {
        const idxA = st.finishOrder.indexOf(a.id);
        const idxB = st.finishOrder.indexOf(b.id);
        if (idxA !== -1 && idxB !== -1) return idxA - idxB;
        if (idxA !== -1) return -1;
        if (idxB !== -1) return 1;
        return (st.positions[b.id] ?? 0) - (st.positions[a.id] ?? 0);
      });

      const rankScores = [140, 100, 70, 40, 20];
      const summary: RoundSummaryEntry[] = ranked.map((p, i) => {
        const finished = st.finishOrder.includes(p.id);
        if (i === 0 && finished) p.stats.scannerWins += 1;
        const delta = finished ? rankScores[i] ?? 20 : Math.round((st.positions[p.id] ?? 0) * 0.6);
        return {
          playerId: p.id,
          delta,
          reason: finished ? `وصل في المركز #${i + 1}` : `المسافة المقطوعة: ${Math.round(st.positions[p.id] ?? 0)}%`,
        };
      });
      concludeRound(room, summary);
      return;
    }

    if (tickCounter % 2 === 0) {
      broadcastRoom(room, true);
    }
  }, 50);
}

// ============================================================================
// MINI-GAME 3: CHRONO AVEUGLE
// ============================================================================
function startChronoGame(room: RoomInternal): void {
  const targets = [5000, 5500, 6000, 6500, 7000, 7500, 8000];
  const targetMs = targets[Math.floor(Math.random() * targets.length)];
  const maxDuration = 12000;
  room.chronoStartAt = Date.now();
  room.phaseEndsAt = room.chronoStartAt + maxDuration;

  const stoppedAt: Record<string, number | null> = {};
  const hasStopped: Record<string, boolean> = {};
  for (const p of room.players) {
    stoppedAt[p.id] = null;
    hasStopped[p.id] = false;
  }

  const state: ChronoState = {
    type: 'chrono',
    targetMs,
    hideAfterMs: 2000,
    elapsedMs: 0,
    stoppedAt,
    hasStopped,
    revealed: false,
    timeLeftMs: maxDuration,
  };
  room.miniGame = state;
  broadcastRoom(room);

  // Schedule bots
  for (const p of room.players) {
    if (p.isBot) {
      const botError = Math.round((Math.random() - 0.5) * 900);
      const botStopDelay = Math.max(2200, Math.min(11000, targetMs + botError));
      addRoomTimeout(room, () => {
        const st = room.miniGame;
        if (st && st.type === 'chrono' && !st.revealed && !st.hasStopped[p.id]) {
          st.stoppedAt[p.id] = Date.now() - room.chronoStartAt;
          st.hasStopped[p.id] = true;
          broadcastRoom(room);
        }
      }, botStopDelay);
    }
  }

  addRoomInterval(room, () => {
    const st = room.miniGame;
    if (!st || st.type !== 'chrono' || st.revealed) return;
    const now = Date.now();
    st.elapsedMs = now - room.chronoStartAt;
    st.timeLeftMs = Math.max(0, maxDuration - st.elapsedMs);

    const allStopped = room.players.every((p) => st.hasStopped[p.id]);
    if (allStopped || st.timeLeftMs <= 0) {
      st.revealed = true;
      for (const p of room.players) {
        if (!st.hasStopped[p.id]) {
          st.stoppedAt[p.id] = maxDuration;
        }
      }
      broadcastRoom(room);

      const ranked = [...room.players].sort((a, b) => {
        const dA = Math.abs((st.stoppedAt[a.id] ?? maxDuration) - st.targetMs);
        const dB = Math.abs((st.stoppedAt[b.id] ?? maxDuration) - st.targetMs);
        return dA - dB;
      });
      const rankScores = [140, 100, 70, 40, 20];
      const summary: RoundSummaryEntry[] = ranked.map((p, idx) => {
        const stop = st.stoppedAt[p.id] ?? maxDuration;
        const absDiff = Math.abs(stop - st.targetMs);
        if (p.stats.bestChronoDelta === null || absDiff < p.stats.bestChronoDelta) {
          p.stats.bestChronoDelta = absDiff;
        }
        const signed = stop - st.targetMs;
        const signStr = signed >= 0 ? `+${(signed / 1000).toFixed(2)}` : `${(signed / 1000).toFixed(2)}`;
        return {
          playerId: p.id,
          delta: st.hasStopped[p.id] ? rankScores[idx] ?? 20 : 0,
          reason: st.hasStopped[p.id]
            ? `${(stop / 1000).toFixed(2)} ث (${signStr} ث)`
            : 'لم يوقف المؤقت',
        };
      });

      addRoomTimeout(room, () => {
        concludeRound(room, summary);
      }, 2800);
      return;
    }

    broadcastRoom(room);
  }, 100);
}

// ============================================================================
// MINI-GAME 4: PARTAGE DU BUTIN
// ============================================================================
function generateChestOptions(): ChestsState['chests'] {
  const templates = shuffle([
    { label: 'الخزنة الذهبية', points: 150, isTrap: false },
    { label: 'الخزنة الفضية', points: 100, isTrap: false },
    { label: 'الخزنة البرونزية', points: 60, isTrap: false },
    { label: 'الخزنة المفخخة', points: -40, isTrap: true },
  ]);
  return templates.map((t, i) => ({
    id: i,
    label: t.label,
    points: t.points,
    isTrap: t.isTrap,
  }));
}

function startChestsGame(room: RoomInternal): void {
  const totalSubRounds = 3;
  const roundPointsAcc: Record<string, number> = {};
  for (const p of room.players) roundPointsAcc[p.id] = 0;

  const runSubRound = (subRound: number) => {
    const duration = 8500;
    const endAt = Date.now() + duration;
    room.phaseEndsAt = endAt;

    const picks: Record<string, number | null> = {};
    const hasPicked: Record<string, boolean> = {};
    for (const p of room.players) {
      picks[p.id] = null;
      hasPicked[p.id] = false;
    }

    const chests = generateChestOptions();
    const state: ChestsState = {
      type: 'chests',
      subRound,
      totalSubRounds,
      chests,
      picks,
      hasPicked,
      revealed: false,
      timeLeftMs: duration,
    };
    room.miniGame = state;
    broadcastRoom(room);

    // Bots pick
    for (const p of room.players) {
      if (p.isBot) {
        addRoomTimeout(room, () => {
          const st = room.miniGame;
          if (!st || st.type !== 'chests' || st.revealed) return;
          const nonTraps = st.chests.filter((c) => !c.isTrap);
          const pickRoll = Math.random();
          let chosen = nonTraps[Math.floor(Math.random() * nonTraps.length)];
          if (pickRoll < 0.45) {
            chosen = [...nonTraps].sort((a, b) => b.points - a.points)[0];
          } else if (pickRoll > 0.92) {
            chosen = st.chests[Math.floor(Math.random() * st.chests.length)];
          }
          st.picks[p.id] = chosen.id;
          st.hasPicked[p.id] = true;
          broadcastRoom(room);
        }, 1200 + Math.floor(Math.random() * 3500));
      }
    }

    let resolveScheduled = false;
    const iv = addRoomInterval(room, () => {
      const st = room.miniGame;
      if (!st || st.type !== 'chests' || st.revealed) return;
      st.timeLeftMs = Math.max(0, endAt - Date.now());

      const allPicked = room.players.every((p) => st.hasPicked[p.id]);
      if ((allPicked || st.timeLeftMs <= 0) && !resolveScheduled) {
        resolveScheduled = true;
        clearInterval(iv);
        room.intervals.delete(iv);

        const delayBeforeReveal = allPicked && st.timeLeftMs > 700 ? 600 : 0;
        addRoomTimeout(room, () => {
          st.revealed = true;
          // Tally each chest
          const counts: Record<number, string[]> = {};
          for (const c of st.chests) counts[c.id] = [];
          for (const p of room.players) {
            const cId = st.picks[p.id];
            if (cId !== null && cId !== undefined && counts[cId]) {
              counts[cId].push(p.id);
            }
          }

          for (const c of st.chests) {
            const claimers = counts[c.id];
            if (claimers.length === 0) continue;
            if (c.isTrap) {
              for (const pid of claimers) {
                roundPointsAcc[pid] = (roundPointsAcc[pid] ?? 0) + c.points;
              }
            } else {
              const share = Math.round(c.points / claimers.length);
              for (const pid of claimers) {
                roundPointsAcc[pid] = (roundPointsAcc[pid] ?? 0) + share;
                if (claimers.length === 1) {
                  const pl = room.players.find((x) => x.id === pid);
                  if (pl) pl.stats.chestsWon += 1;
                }
              }
            }
          }

          broadcastRoom(room);

          addRoomTimeout(room, () => {
            if (subRound < totalSubRounds) {
              runSubRound(subRound + 1);
            } else {
              const summary: RoundSummaryEntry[] = room.players.map((p) => {
                const delta = Math.max(0, roundPointsAcc[p.id] ?? 0);
                return {
                  playerId: p.id,
                  delta,
                  reason: `مجموع 3 خزائن: ${roundPointsAcc[p.id] ?? 0} نقطة`,
                };
              });
              concludeRound(room, summary);
            }
          }, 2600);
        }, delayBeforeReveal);
      } else {
        broadcastRoom(room);
      }
    }, 200);
  };

  runSubRound(1);
}

// ============================================================================
// MINI-GAME 5: MEMOIRE INFERNALE
// ============================================================================
function startMemoryGame(room: RoomInternal): void {
  const maxWaves = 5;
  const eliminated: Record<string, boolean> = {};
  room.memoryWaveScores = {};
  for (const p of room.players) {
    eliminated[p.id] = false;
    room.memoryWaveScores[p.id] = 0;
  }

  let sequence: number[] = [
    Math.floor(Math.random() * 4),
    Math.floor(Math.random() * 4),
  ];

  const runWave = (wave: number) => {
    sequence = [...sequence, Math.floor(Math.random() * 4)];
    const playerProgress: Record<string, number> = {};
    const completedWave: Record<string, boolean> = {};
    for (const p of room.players) {
      playerProgress[p.id] = 0;
      completedWave[p.id] = false;
    }

    const state: MemoryState = {
      type: 'memory',
      wave,
      sequence,
      phase: 'WATCH',
      activePadIndex: null,
      eliminated,
      playerProgress,
      completedWave,
      timeLeftMs: 0,
    };
    room.miniGame = state;
    room.phaseEndsAt = null;
    broadcastRoom(room);

    // Playback sequence
    let step = 0;
    const stepMs = 640;
    const playStep = () => {
      const st = room.miniGame;
      if (!st || st.type !== 'memory') return;

      if (step >= sequence.length) {
        st.activePadIndex = null;
        st.phase = 'INPUT';
        const inputDuration = 5000 + sequence.length * 1000;
        const inputEndAt = Date.now() + inputDuration;
        st.timeLeftMs = inputDuration;
        room.phaseEndsAt = inputEndAt;
        broadcastRoom(room);

        // Bots solve wave
        const botAcc = Math.max(0.55, 0.96 - wave * 0.08);
        for (const p of room.players) {
          if (p.isBot && !st.eliminated[p.id]) {
            const fails = Math.random() > botAcc;
            const failAt = fails ? Math.floor(Math.random() * sequence.length) : -1;
            sequence.forEach((_, idx) => {
              addRoomTimeout(room, () => {
                const cur = room.miniGame;
                if (!cur || cur.type !== 'memory' || cur.phase !== 'INPUT' || cur.eliminated[p.id]) return;
                if (idx === failAt) {
                  cur.eliminated[p.id] = true;
                } else {
                  cur.playerProgress[p.id] = idx + 1;
                  if (idx + 1 === sequence.length) {
                    cur.completedWave[p.id] = true;
                    room.memoryWaveScores[p.id] = (room.memoryWaveScores[p.id] ?? 0) + 40;
                    p.stats.memoryWaves += 1;
                  }
                }
                broadcastRoom(room);
              }, 500 + idx * 420 + Math.floor(Math.random() * 200));
            });
          }
        }

        const iv = addRoomInterval(room, () => {
          const cur = room.miniGame;
          if (!cur || cur.type !== 'memory' || cur.phase !== 'INPUT') return;
          cur.timeLeftMs = Math.max(0, inputEndAt - Date.now());

          const alivePlayers = room.players.filter((p) => !cur.eliminated[p.id]);
          const allAliveFinished = alivePlayers.every((p) => cur.completedWave[p.id]);

          if (allAliveFinished || cur.timeLeftMs <= 0) {
            clearInterval(iv);
            room.intervals.delete(iv);
            cur.phase = 'WAVE_OVER';

            for (const p of room.players) {
              if (!cur.eliminated[p.id] && !cur.completedWave[p.id]) {
                cur.eliminated[p.id] = true;
              }
            }
            broadcastRoom(room);

            const survivors = room.players.filter((p) => !cur.eliminated[p.id]);
            addRoomTimeout(room, () => {
              if (survivors.length <= 1 || wave >= maxWaves) {
                const summary: RoundSummaryEntry[] = room.players.map((p) => {
                  const survivedEnd = !cur.eliminated[p.id];
                  const bonus = survivedEnd ? 60 : 0;
                  return {
                    playerId: p.id,
                    delta: (room.memoryWaveScores[p.id] ?? 0) + bonus,
                    reason: survivedEnd
                      ? `ناجٍ في الموجة ${wave} (+${bonus} مكافأة)`
                      : `خرج في الموجة ${wave}`,
                  };
                });
                concludeRound(room, summary);
              } else {
                runWave(wave + 1);
              }
            }, 1400);
          } else {
            broadcastRoom(room);
          }
        }, 200);
        return;
      }

      st.activePadIndex = sequence[step];
      broadcastRoom(room);
      addRoomTimeout(room, () => {
        if (room.miniGame?.type === 'memory') {
          room.miniGame.activePadIndex = null;
          broadcastRoom(room);
        }
      }, 430);
      step += 1;
      addRoomTimeout(room, playStep, stepMs);
    };

    addRoomTimeout(room, playStep, 500);
  };

  runWave(1);
}

// ============================================================================
// MINI-GAME 6: REFLEXE ECLAIR
// ============================================================================
function startReflexGame(room: RoomInternal): void {
  const totalSubRounds = 3;
  const roundAcc: Record<string, number> = {};
  for (const p of room.players) roundAcc[p.id] = 0;

  const runSubRound = (subRound: number) => {
    const targetColor = REFLEX_COLORS[Math.floor(Math.random() * REFLEX_COLORS.length)];
    const targetShape = REFLEX_SHAPES[Math.floor(Math.random() * REFLEX_SHAPES.length)];
    const penalties: Record<string, number> = {};
    for (const p of room.players) penalties[p.id] = 0;

    room.reflexRoundResolved = false;
    room.reflexTargetShownAt = null;

    const state: ReflexState = {
      type: 'reflex',
      subRound,
      totalSubRounds,
      targetColor,
      targetShape,
      currentSignal: null,
      hitsThisRound: [],
      hitTimesMs: {},
      penaltiesThisRound: penalties,
      timeLeftMs: 10000,
    };
    room.miniGame = state;
    room.phaseEndsAt = null;
    broadcastRoom(room);

    // Schedule 1 to 3 fake signals then the true target
    const fakeCount = 1 + Math.floor(Math.random() * 3);
    let currentStep = 0;

    const nextSignal = () => {
      const st = room.miniGame;
      if (!st || st.type !== 'reflex' || room.reflexRoundResolved) return;

      const isTarget = currentStep >= fakeCount;
      let color: ReflexColor = targetColor;
      let shape: ReflexShape = targetShape;

      if (!isTarget) {
        // Pick a distractor (at least one dimension differs)
        do {
          color = REFLEX_COLORS[Math.floor(Math.random() * REFLEX_COLORS.length)];
          shape = REFLEX_SHAPES[Math.floor(Math.random() * REFLEX_SHAPES.length)];
        } while (color === targetColor && shape === targetShape);
      }

      room.reflexSignalCounter += 1;
      const sigId = room.reflexSignalCounter;
      st.currentSignal = {
        color,
        shape,
        isTarget,
        signalId: sigId,
      };
      if (isTarget) {
        room.reflexTargetShownAt = Date.now();
      }
      broadcastRoom(room);

      if (isTarget) {
        // Bots react to target
        for (const p of room.players) {
          if (p.isBot) {
            const delayMs = 340 + Math.floor(Math.random() * 480);
            addRoomTimeout(room, () => {
              const cur = room.miniGame;
              if (!cur || cur.type !== 'reflex' || !cur.currentSignal?.isTarget) return;
              if (!cur.hitsThisRound.includes(p.id)) {
                cur.hitsThisRound.push(p.id);
                cur.hitTimesMs[p.id] = room.reflexTargetShownAt
                  ? Date.now() - room.reflexTargetShownAt
                  : delayMs;
                p.stats.reflexHits += 1;
                broadcastRoom(room);
              }
            }, delayMs);
          }
        }

        // End sub-round after 1900ms
        addRoomTimeout(room, () => {
          if (room.reflexRoundResolved) return;
          room.reflexRoundResolved = true;
          const cur = room.miniGame;
          if (cur && cur.type === 'reflex') {
            const speedPts = [90, 65, 45, 30, 15];
            cur.hitsThisRound.forEach((pid, idx) => {
              roundAcc[pid] = (roundAcc[pid] ?? 0) + (speedPts[idx] ?? 15);
            });
            for (const p of room.players) {
              const pen = cur.penaltiesThisRound[p.id] ?? 0;
              roundAcc[p.id] = (roundAcc[p.id] ?? 0) - pen * 25;
            }
          }

          if (subRound < totalSubRounds) {
            addRoomTimeout(room, () => runSubRound(subRound + 1), 900);
          } else {
            const summary: RoundSummaryEntry[] = room.players.map((p) => ({
              playerId: p.id,
              delta: Math.max(0, roundAcc[p.id] ?? 0),
              reason: `مجموع نقاط السرعة: ${Math.max(0, roundAcc[p.id] ?? 0)} نقطة`,
            }));
            concludeRound(room, summary);
          }
        }, 1900);
      } else {
        // Small bot fake-click chance (8%) if color matches
        if (color === targetColor) {
          for (const p of room.players) {
            if (p.isBot && Math.random() < 0.08) {
              addRoomTimeout(room, () => {
                const cur = room.miniGame;
                if (cur && cur.type === 'reflex' && cur.currentSignal?.signalId === sigId) {
                  cur.penaltiesThisRound[p.id] = (cur.penaltiesThisRound[p.id] ?? 0) + 1;
                  broadcastRoom(room);
                }
              }, 360);
            }
          }
        }

        currentStep += 1;
        addRoomTimeout(room, nextSignal, 850 + Math.floor(Math.random() * 450));
      }
    };

    addRoomTimeout(room, nextSignal, 1100);
  };

  runSubRound(1);
}

// ============================================================================
// MINI-GAME 7: AL-SAYYAD WAL-ASMAK (FISHING WITH NPC DECOYS)
// ============================================================================
const POND_MIN_X = 48;
const POND_MAX_X = 752;
const POND_MIN_Y = 56;
const POND_MAX_Y = 424;
const FISH_HIT_RADIUS = 46;

function startFishingGame(room: RoomInternal): void {
  const totalTurns = room.players.length;
  const scoresThisGame: Record<string, number> = {};
  for (const p of room.players) scoresThisGame[p.id] = 0;

  const runTurn = (turnIndex: number) => {
    clearRoomAsync(room);
    room.moveInputs = {};
    room.fishingTurnEnding = false;

    const fisher = room.players[turnIndex % room.players.length];
    const turnDuration = 14000;
    const turnEndAt = Date.now() + turnDuration;
    room.phaseEndsAt = turnEndAt;

    const fishList: FishEntity[] = [];
    const npcCount = 10;

    for (let i = 0; i < npcCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.6 + Math.random() * 1.1;
      fishList.push({
        id: `npc_${turnIndex}_${i}`,
        isNpc: true,
        playerId: null,
        x: POND_MIN_X + 30 + Math.random() * (POND_MAX_X - POND_MIN_X - 60),
        y: POND_MIN_Y + 25 + Math.random() * (POND_MAX_Y - POND_MIN_Y - 50),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        angle,
        variant: Math.floor(Math.random() * 4),
        caught: false,
      });
    }

    for (const p of room.players) {
      if (p.id === fisher.id) continue;
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.6 + Math.random() * 1.0;
      fishList.push({
        id: `player_${turnIndex}_${p.id}`,
        isNpc: false,
        playerId: p.id,
        x: POND_MIN_X + 30 + Math.random() * (POND_MAX_X - POND_MIN_X - 60),
        y: POND_MIN_Y + 25 + Math.random() * (POND_MAX_Y - POND_MIN_Y - 50),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        angle,
        variant: Math.floor(Math.random() * 4),
        caught: false,
      });
    }

    const shuffledFishes = shuffle(fishList);
    const aiMotion = new Map<string, { targetAngle: number; nextTurnAt: number; speed: number }>();
    const nowInit = Date.now();
    for (const f of shuffledFishes) {
      aiMotion.set(f.id, {
        targetAngle: f.angle,
        nextTurnAt: nowInit + 600 + Math.random() * 1800,
        speed: 1.55 + Math.random() * 1.05,
      });
    }

    const state: FishingState = {
      type: 'fishing',
      turnIndex,
      totalTurns,
      fisherId: fisher.id,
      attemptsLeft: 5,
      aimX: 400,
      aimY: 240,
      lastCast: null,
      fishes: shuffledFishes,
      scoresThisGame: { ...scoresThisGame },
      timeLeftMs: turnDuration,
    };
    room.miniGame = state;
    broadcastRoom(room);

    // Bot fisher logic
    let botTargetFishId: string | null = null;
    let nextBotCastAt = Date.now() + 1400;

    let turnEndScheduled = false;
    const iv = addRoomInterval(room, () => {
      const st = room.miniGame;
      if (!st || st.type !== 'fishing') return;
      const now = Date.now();

      if (!turnEndScheduled) {
        st.timeLeftMs = Math.max(0, turnEndAt - now);
      }

      // Move all uncaught fish
      for (const f of st.fishes) {
        if (f.caught) continue;

        const owner = f.playerId ? room.players.find((p) => p.id === f.playerId) : null;
        const isHumanFish = Boolean(owner && !owner.isBot);

        if (isHumanFish && f.playerId) {
          const inp = room.moveInputs[f.playerId] ?? { dx: 0, dy: 0 };
          const mag = Math.hypot(inp.dx, inp.dy);
          if (mag > 0.05) {
            const targetVx = inp.dx * 2.55;
            const targetVy = inp.dy * 2.55;
            f.vx = f.vx * 0.72 + targetVx * 0.28;
            f.vy = f.vy * 0.72 + targetVy * 0.28;
            f.angle = Math.atan2(f.vy, f.vx);
          } else {
            // Slight organic drift when idle so standing still feels fluid
            f.vx *= 0.88;
            f.vy *= 0.88;
          }
        } else {
          // NPC or Bot fish: smooth organic wandering
          const ai = aiMotion.get(f.id);
          if (ai) {
            if (now >= ai.nextTurnAt) {
              const delta = (Math.random() - 0.5) * 2.1;
              ai.targetAngle = f.angle + delta;
              ai.speed = 1.5 + Math.random() * 1.15;
              ai.nextTurnAt = now + 700 + Math.random() * 1900;
            }
            // Steer smoothly away from walls
            if (f.x < POND_MIN_X + 35) ai.targetAngle = 0 + (Math.random() - 0.5) * 0.8;
            if (f.x > POND_MAX_X - 35) ai.targetAngle = Math.PI + (Math.random() - 0.5) * 0.8;
            if (f.y < POND_MIN_Y + 35) ai.targetAngle = Math.PI / 2 + (Math.random() - 0.5) * 0.8;
            if (f.y > POND_MAX_Y - 35) ai.targetAngle = -Math.PI / 2 + (Math.random() - 0.5) * 0.8;

            const diff = Math.atan2(Math.sin(ai.targetAngle - f.angle), Math.cos(ai.targetAngle - f.angle));
            f.angle += diff * 0.1;
            f.vx = Math.cos(f.angle) * ai.speed;
            f.vy = Math.sin(f.angle) * ai.speed;
          }
        }

        f.x += f.vx;
        f.y += f.vy;

        if (f.x < POND_MIN_X) {
          f.x = POND_MIN_X;
          f.vx = Math.abs(f.vx);
          f.angle = Math.atan2(f.vy, f.vx);
        } else if (f.x > POND_MAX_X) {
          f.x = POND_MAX_X;
          f.vx = -Math.abs(f.vx);
          f.angle = Math.atan2(f.vy, f.vx);
        }

        if (f.y < POND_MIN_Y) {
          f.y = POND_MIN_Y;
          f.vy = Math.abs(f.vy);
          f.angle = Math.atan2(f.vy, f.vx);
        } else if (f.y > POND_MAX_Y) {
          f.y = POND_MAX_Y;
          f.vy = -Math.abs(f.vy);
          f.angle = Math.atan2(f.vy, f.vx);
        }
      }

      // Bot Fisher aiming & casting
      if (fisher.isBot && !turnEndScheduled && !room.fishingTurnEnding && st.attemptsLeft > 0) {
        const uncaught = st.fishes.filter((f) => !f.caught);
        let target = uncaught.find((f) => f.id === botTargetFishId);
        if (!target && uncaught.length > 0) {
          target = uncaught[Math.floor(Math.random() * uncaught.length)];
          botTargetFishId = target.id;
        }
        if (target) {
          st.aimX = st.aimX * 0.82 + target.x * 0.18;
          st.aimY = st.aimY * 0.82 + target.y * 0.18;
          if (now >= nextBotCastAt) {
            const jitterX = (Math.random() - 0.5) * 28;
            const jitterY = (Math.random() - 0.5) * 28;
            handleFishingCast(room, fisher.id, target.x + jitterX, target.y + jitterY);
            botTargetFishId = null;
            nextBotCastAt = now + 1850 + Math.floor(Math.random() * 550);
          }
        }
      }

      // Check turn end conditions
      const anyPlayerFishAlive = st.fishes.some((f) => !f.isNpc && !f.caught);
      if (!turnEndScheduled && (st.timeLeftMs <= 0 || st.attemptsLeft <= 0 || !anyPlayerFishAlive)) {
        turnEndScheduled = true;
        room.fishingTurnEnding = true;

        // Survival bonus for uncaught player fish
        for (const f of st.fishes) {
          if (!f.isNpc && !f.caught && f.playerId) {
            st.scoresThisGame[f.playerId] = (st.scoresThisGame[f.playerId] ?? 0) + 35;
          }
        }
        for (const p of room.players) {
          scoresThisGame[p.id] = st.scoresThisGame[p.id] ?? 0;
        }

        broadcastRoom(room);

        addRoomTimeout(room, () => {
          clearInterval(iv);
          room.intervals.delete(iv);
          if (turnIndex + 1 < totalTurns) {
            runTurn(turnIndex + 1);
          } else {
            const summary: RoundSummaryEntry[] = room.players.map((p) => {
              const rawPts = scoresThisGame[p.id] ?? 0;
              const delta = Math.max(0, rawPts);
              return {
                playerId: p.id,
                delta,
                reason: `مجموع نقاط الصيد والتمويه: ${rawPts} نقطة`,
              };
            });
            concludeRound(room, summary);
          }
        }, 1150);
        return;
      }

      broadcastRoom(room, true);
    }, 50);
  };

  runTurn(0);
}

function handleFishingCast(room: RoomInternal, playerId: string, rawX: number, rawY: number): void {
  const st = room.miniGame;
  if (!st || st.type !== 'fishing') return;
  if (st.fisherId !== playerId) return;
  if (room.fishingTurnEnding || st.attemptsLeft <= 0) return;

  const x = Math.max(POND_MIN_X, Math.min(POND_MAX_X, rawX));
  const y = Math.max(POND_MIN_Y, Math.min(POND_MAX_Y, rawY));

  st.aimX = x;
  st.aimY = y;
  st.attemptsLeft -= 1;
  room.fishingCastCounter += 1;

  let closest: FishEntity | null = null;
  let closestDist = Infinity;
  for (const f of st.fishes) {
    if (f.caught) continue;
    const d = Math.hypot(f.x - x, f.y - y);
    if (d <= FISH_HIT_RADIUS && d < closestDist) {
      closestDist = d;
      closest = f;
    }
  }

  if (closest) {
    closest.caught = true;
    if (!closest.isNpc && closest.playerId) {
      st.scoresThisGame[st.fisherId] = (st.scoresThisGame[st.fisherId] ?? 0) + 50;
      st.scoresThisGame[closest.playerId] = (st.scoresThisGame[closest.playerId] ?? 0) - 15;
      const caughtPlayer = room.players.find((p) => p.id === closest.playerId);
      st.lastCast = {
        x,
        y,
        outcome: 'PLAYER',
        caughtName: caughtPlayer?.name ?? 'لاعب',
        castId: room.fishingCastCounter,
      };
    } else {
      st.lastCast = {
        x,
        y,
        outcome: 'NPC',
        caughtName: 'سمكة آلية (NPC)',
        castId: room.fishingCastCounter,
      };
    }
  } else {
    st.lastCast = {
      x,
      y,
      outcome: 'MISS',
      caughtName: null,
      castId: room.fishingCastCounter,
    };
  }

  const anyPlayerFishAlive = st.fishes.some((f) => !f.isNpc && !f.caught);
  if (st.attemptsLeft <= 0 || !anyPlayerFishAlive) {
    room.fishingTurnEnding = true;
  }

  broadcastRoom(room);
}

// ============================================================================
// MINI-GAME 8: HALABAT AL-TOROUS (2D PHYSICS BUMPER ARENA)
// ============================================================================
const ARENA_CENTER_X = 400;
const ARENA_CENTER_Y = 260;
const ARENA_RADIUS = 232;
const BOT_RADIUS = 22;
const SAW_RADIUS = 26;

function spawnArenaGear(id: number, bots: ArenaBotEntity[]): ArenaGearItem {
  for (let attempt = 0; attempt < 20; attempt++) {
    const a = Math.random() * Math.PI * 2;
    const r = 35 + Math.random() * (ARENA_RADIUS - 80);
    const x = ARENA_CENTER_X + Math.cos(a) * r;
    const y = ARENA_CENTER_Y + Math.sin(a) * r;
    const tooClose = bots.some((b) => Math.hypot(b.x - x, b.y - y) < 55);
    if (!tooClose) return { id, x, y, value: 20 };
  }
  return { id, x: ARENA_CENTER_X, y: ARENA_CENTER_Y, value: 20 };
}

function startArenaGame(room: RoomInternal): void {
  const duration = 22000;
  const startAt = Date.now();
  const endAt = startAt + duration;
  room.phaseEndsAt = endAt;
  room.moveInputs = {};

  const bots: ArenaBotEntity[] = room.players.map((p, idx) => {
    const angle = (idx / room.players.length) * Math.PI * 2;
    return {
      playerId: p.id,
      x: ARENA_CENTER_X + Math.cos(angle) * 145,
      y: ARENA_CENTER_Y + Math.sin(angle) * 145,
      vx: 0,
      vy: 0,
      angle: angle + Math.PI,
      hitFlashUntil: 0,
    };
  });

  const gears: ArenaGearItem[] = [];
  for (let i = 0; i < 5; i++) {
    gears.push(spawnArenaGear(i + 1, bots));
  }

  const scores: Record<string, number> = {};
  for (const p of room.players) scores[p.id] = 0;

  const state: ArenaState = {
    type: 'arena',
    bots,
    gears,
    saws: [
      { x: ARENA_CENTER_X + 115, y: ARENA_CENTER_Y, radius: SAW_RADIUS },
      { x: ARENA_CENTER_X - 115, y: ARENA_CENTER_Y, radius: SAW_RADIUS },
    ],
    scores,
    timeLeftMs: duration,
  };
  room.miniGame = state;
  broadcastRoom(room);

  let nextGearId = 6;
  addRoomInterval(room, () => {
    const st = room.miniGame;
    if (!st || st.type !== 'arena') return;

    const now = Date.now();
    st.timeLeftMs = Math.max(0, endAt - now);

    // Orbiting sawblades
    const orbitAngle = ((now - startAt) / 1000) * 1.35;
    st.saws[0].x = ARENA_CENTER_X + Math.cos(orbitAngle) * 112;
    st.saws[0].y = ARENA_CENTER_Y + Math.sin(orbitAngle) * 112;
    st.saws[1].x = ARENA_CENTER_X + Math.cos(orbitAngle + Math.PI) * 112;
    st.saws[1].y = ARENA_CENTER_Y + Math.sin(orbitAngle + Math.PI) * 112;

    // Input & motion
    for (const bot of st.bots) {
      const pl = room.players.find((p) => p.id === bot.playerId);
      let dx = 0;
      let dy = 0;

      if (pl?.isBot) {
        // AI steers toward nearest gear while avoiding saws
        let nearestGear = st.gears[0];
        let minD = Infinity;
        for (const g of st.gears) {
          const d = Math.hypot(g.x - bot.x, g.y - bot.y);
          if (d < minD) {
            minD = d;
            nearestGear = g;
          }
        }
        if (nearestGear) {
          const d = Math.hypot(nearestGear.x - bot.x, nearestGear.y - bot.y) || 1;
          dx = (nearestGear.x - bot.x) / d;
          dy = (nearestGear.y - bot.y) / d;
        }
        for (const saw of st.saws) {
          const sx = bot.x - saw.x;
          const sy = bot.y - saw.y;
          const sd = Math.hypot(sx, sy);
          if (sd < 82 && sd > 0.1) {
            dx += (sx / sd) * 1.6;
            dy += (sy / sd) * 1.6;
          }
        }
        const len = Math.hypot(dx, dy);
        if (len > 1) {
          dx /= len;
          dy /= len;
        }
      } else {
        const inp = room.moveInputs[bot.playerId];
        if (inp) {
          dx = inp.dx;
          dy = inp.dy;
        }
      }

      bot.vx = (bot.vx + dx * 1.18) * 0.9;
      bot.vy = (bot.vy + dy * 1.18) * 0.9;
      const spd = Math.hypot(bot.vx, bot.vy);
      if (spd > 7.8) {
        bot.vx = (bot.vx / spd) * 7.8;
        bot.vy = (bot.vy / spd) * 7.8;
      }
      if (spd > 0.25) {
        bot.angle = Math.atan2(bot.vy, bot.vx);
      }

      bot.x += bot.vx;
      bot.y += bot.vy;
    }

    // Bot-to-bot elastic collisions
    for (let i = 0; i < st.bots.length; i++) {
      for (let j = i + 1; j < st.bots.length; j++) {
        const a = st.bots[i];
        const b = st.bots[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 0.001;
        const minDist = BOT_RADIUS * 2;
        if (dist < minDist) {
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = (minDist - dist) * 0.5;
          a.x -= nx * overlap;
          a.y -= ny * overlap;
          b.x += nx * overlap;
          b.y += ny * overlap;

          const rvx = b.vx - a.vx;
          const rvy = b.vy - a.vy;
          const velAlongNormal = rvx * nx + rvy * ny;
          if (velAlongNormal < 0) {
            const restitution = 1.2;
            const impulse = -(1 + restitution) * velAlongNormal * 0.5;
            a.vx -= impulse * nx;
            a.vy -= impulse * ny;
            b.vx += impulse * nx;
            b.vy += impulse * ny;
          }
        }
      }
    }

    // Circular arena boundary bounce + gear/saw checks
    for (const bot of st.bots) {
      const cx = bot.x - ARENA_CENTER_X;
      const cy = bot.y - ARENA_CENTER_Y;
      const distC = Math.hypot(cx, cy) || 0.001;
      const maxR = ARENA_RADIUS - BOT_RADIUS;
      if (distC > maxR) {
        const nx = cx / distC;
        const ny = cy / distC;
        bot.x = ARENA_CENTER_X + nx * maxR;
        bot.y = ARENA_CENTER_Y + ny * maxR;
        const dot = bot.vx * nx + bot.vy * ny;
        if (dot > 0) {
          bot.vx -= 1.75 * dot * nx;
          bot.vy -= 1.75 * dot * ny;
        }
      }

      // Collect gears
      for (let gi = st.gears.length - 1; gi >= 0; gi--) {
        const g = st.gears[gi];
        if (Math.hypot(bot.x - g.x, bot.y - g.y) < BOT_RADIUS + 15) {
          st.scores[bot.playerId] = (st.scores[bot.playerId] ?? 0) + g.value;
          st.gears.splice(gi, 1);
          st.gears.push(spawnArenaGear(nextGearId++, st.bots));
        }
      }

      // Sawblade hazard
      for (const saw of st.saws) {
        const sx = bot.x - saw.x;
        const sy = bot.y - saw.y;
        const sd = Math.hypot(sx, sy) || 0.001;
        const hitDist = BOT_RADIUS + saw.radius;
        if (sd < hitDist) {
          const nx = sx / sd;
          const ny = sy / sd;
          bot.x = saw.x + nx * (hitDist + 2);
          bot.y = saw.y + ny * (hitDist + 2);
          bot.vx = nx * 9.5;
          bot.vy = ny * 9.5;
          if (now >= bot.hitFlashUntil) {
            bot.hitFlashUntil = now + 750;
            st.scores[bot.playerId] = Math.max(0, (st.scores[bot.playerId] ?? 0) - 15);
          }
        }
      }
    }

    if (st.timeLeftMs <= 0) {
      const summary: RoundSummaryEntry[] = room.players.map((p) => {
        const pts = st.scores[p.id] ?? 0;
        return {
          playerId: p.id,
          delta: pts,
          reason: `جمع ${pts} نقطة داخل حلبة التروس`,
        };
      });
      concludeRound(room, summary);
      return;
    }

    broadcastRoom(room, true);
  }, 50);
}

// ============================================================================
// MINI-GAME: NPC CROWD HUNT
// ============================================================================
const NPC_WORLD_MIN_X = 34;
const NPC_WORLD_MAX_X = 766;
const NPC_WORLD_MIN_Y = 48;
const NPC_WORLD_MAX_Y = 432;
const NPC_CIVILIAN_COUNT = 48;
const NPC_ACTIONS: NpcAction[] = ['WALK', 'DANCE', 'RUN', 'SIT'];

function randomNpcAction(): NpcAction {
  return NPC_ACTIONS[Math.floor(Math.random() * NPC_ACTIONS.length)] ?? 'WALK';
}

function randomNpcPosition(): { x: number; y: number } {
  return {
    x: NPC_WORLD_MIN_X + 18 + Math.random() * (NPC_WORLD_MAX_X - NPC_WORLD_MIN_X - 36),
    y: NPC_WORLD_MIN_Y + 18 + Math.random() * (NPC_WORLD_MAX_Y - NPC_WORLD_MIN_Y - 36),
  };
}

function startNpcGame(room: RoomInternal): void {
  room.moveInputs = {};
  room.phaseEndsAt = null;
  const killer = room.players[Math.floor(Math.random() * room.players.length)];
  if (!killer) return;

  const now = Date.now();
  const objectivesByPlayer: Record<string, NpcObjective> = {};
  const scores: Record<string, number> = {};
  const objectiveKinds: NpcObjective['kind'][] = ['COLLECT', 'DANCE', 'RUN', 'SIT', 'WALK'];
  for (const player of room.players) {
    scores[player.id] = 0;
    if (player.id !== killer.id) {
      const kind = objectiveKinds[Math.floor(Math.random() * objectiveKinds.length)] ?? 'COLLECT';
      objectivesByPlayer[player.id] = { kind, progress: 0, target: 3 + Math.floor(Math.random() * 3) };
    }
  }

  const people: NpcPerson[] = [];
  for (let i = 0; i < NPC_CIVILIAN_COUNT; i++) {
    const pos = randomNpcPosition();
    people.push({
      id: `npc_civilian_${i}`,
      isNpc: true,
      playerId: null,
      ...pos,
      vx: 0,
      vy: 0,
      facing: Math.random() * Math.PI * 2,
      variant: Math.floor(Math.random() * 5),
      action: randomNpcAction(),
      actionUntil: now + 800 + Math.random() * 2200,
      actionCooldownUntil: 0,
      nextAiActionAt: now + 600 + Math.random() * 1600,
      eliminated: false,
    });
  }

  for (const player of room.players) {
    people.push({
      id: `npc_player_${player.id}`,
      isNpc: false,
      playerId: player.id,
      ...randomNpcPosition(),
      vx: 0,
      vy: 0,
      facing: Math.random() * Math.PI * 2,
      variant: Math.floor(Math.random() * 5),
      action: 'WALK',
      actionUntil: 0,
      actionCooldownUntil: 0,
      nextAiActionAt: now + 900,
      eliminated: false,
    });
  }

  const items = Array.from({ length: 14 }, (_, id) => ({
    id,
    ...randomNpcPosition(),
    active: true,
    respawnAt: 0,
  }));
  const state: NpcState = {
    type: 'npc',
    killerId: killer.id,
    isKiller: false,
    attackReady: false,
    people,
    items,
    objectivesByPlayer,
    scores,
    lastKill: null,
    killCount: 0,
    ended: false,
    winner: null,
  };
  room.miniGame = state;
  broadcastRoom(room);

  const interval = addRoomInterval(room, () => {
    const st = room.miniGame;
    if (!st || st.type !== 'npc' || st.ended) return;
    const tickNow = Date.now();

    for (const person of st.people) {
      if (person.eliminated) continue;
      const owner = person.playerId ? room.players.find((player) => player.id === person.playerId) : null;
      let move = person.playerId ? room.moveInputs[person.playerId] ?? { dx: 0, dy: 0 } : { dx: 0, dy: 0 };

      if (person.isNpc) {
        if (tickNow >= person.nextAiActionAt) {
          person.action = randomNpcAction();
          person.actionUntil = tickNow + 900 + Math.random() * 1800;
          person.nextAiActionAt = person.actionUntil + 500 + Math.random() * 1800;
          if (person.action !== 'SIT' && person.action !== 'DANCE') {
            person.facing += (Math.random() - 0.5) * 2.4;
          }
        }
        if (person.action === 'SIT' || person.action === 'DANCE' || tickNow >= person.actionUntil) {
          person.vx = 0;
          person.vy = 0;
        } else {
          const speed = person.action === 'RUN' ? 2.5 : 1.25;
          person.vx = Math.cos(person.facing) * speed;
          person.vy = Math.sin(person.facing) * speed;
        }
      } else {
        const objective = person.playerId ? st.objectivesByPlayer[person.playerId] : undefined;
        if (owner?.isBot && person.playerId) {
          if (person.playerId === st.killerId) {
            const target = st.people
              .filter((other) => !other.isNpc && other.playerId !== st.killerId && !other.eliminated)
              .sort(
                (a, b) =>
                  Math.hypot(a.x - person.x, a.y - person.y) -
                  Math.hypot(b.x - person.x, b.y - person.y)
              )[0];
            if (target) {
              person.action = 'RUN';
              const dx = target.x - person.x;
              const dy = target.y - person.y;
              const distance = Math.hypot(dx, dy) || 1;
              move = { dx: dx / distance, dy: dy / distance };
              if (distance <= 35) handleNpcAttack(room, owner.id);
            }
          } else if (objective && objective.progress < objective.target) {
            if (objective.kind === 'COLLECT') {
              const target = st.items
                .filter((item) => item.active)
                .sort(
                  (a, b) =>
                    Math.hypot(a.x - person.x, a.y - person.y) -
                    Math.hypot(b.x - person.x, b.y - person.y)
                )[0];
              if (target) {
                person.action = 'RUN';
                const dx = target.x - person.x;
                const dy = target.y - person.y;
                const distance = Math.hypot(dx, dy) || 1;
                move = { dx: dx / distance, dy: dy / distance };
              }
            } else if (tickNow >= person.actionCooldownUntil) {
              applyNpcAction(room, owner.id, objective.kind);
            }
          }
        } else if (tickNow >= person.actionUntil) {
          person.action = 'WALK';
        }

        if (person.action === 'SIT' || person.action === 'DANCE') {
          person.vx = 0;
          person.vy = 0;
        } else if (Math.hypot(move.dx, move.dy) > 0.05) {
          person.facing = Math.atan2(move.dy, move.dx);
          const speed = person.action === 'RUN' ? 3.1 : 2;
          person.vx = move.dx * speed;
          person.vy = move.dy * speed;
        } else {
          person.vx = 0;
          person.vy = 0;
        }
      }

      person.x = Math.max(NPC_WORLD_MIN_X, Math.min(NPC_WORLD_MAX_X, person.x + person.vx));
      person.y = Math.max(NPC_WORLD_MIN_Y, Math.min(NPC_WORLD_MAX_Y, person.y + person.vy));
    }

    for (const item of st.items) {
      if (!item.active && tickNow >= item.respawnAt) {
        Object.assign(item, randomNpcPosition(), { active: true, respawnAt: 0 });
      }
    }

    for (const person of st.people) {
      if (person.isNpc || person.eliminated || person.playerId === st.killerId) continue;
      const objective = st.objectivesByPlayer[person.playerId ?? ''];
      if (!objective || objective.kind !== 'COLLECT' || objective.progress >= objective.target) continue;
      const item = st.items.find(
        (candidate) => candidate.active && Math.hypot(candidate.x - person.x, candidate.y - person.y) <= 22
      );
      if (!item) continue;
      item.active = false;
      item.respawnAt = tickNow + 3500;
      objective.progress += 1;
      st.scores[person.playerId ?? ''] = (st.scores[person.playerId ?? ''] ?? 0) + 15;
    }

    const survivors = st.people.filter(
      (person) => !person.isNpc && person.playerId !== st.killerId && !person.eliminated
    );
    const killerWon = survivors.length === 0;
    const survivorsWon =
      survivors.length > 0 &&
      survivors.every((person) => {
        const objective = st.objectivesByPlayer[person.playerId ?? ''];
        return Boolean(objective && objective.progress >= objective.target);
      });

    if (killerWon || survivorsWon) {
      st.ended = true;
      st.winner = killerWon ? 'KILLER' : 'CROWD';
      if (killerWon) {
        st.scores[st.killerId] = (st.scores[st.killerId] ?? 0) + 80;
      } else {
        for (const survivor of survivors) {
          if (survivor.playerId) {
            st.scores[survivor.playerId] = (st.scores[survivor.playerId] ?? 0) + 80;
          }
        }
      }
      room.phaseEndsAt = null;
      broadcastRoom(room);
      clearInterval(interval);
      room.intervals.delete(interval);
      const summary: RoundSummaryEntry[] = room.players.map((player) => {
        const points = st.scores[player.id] ?? 0;
        const won = st.winner === 'KILLER' ? player.id === st.killerId : player.id !== st.killerId;
        return {
          playerId: player.id,
          delta: points,
          reason: won ? `فوز في لعبة NPC (+${points} نقطة)` : `نقاط المهام: ${points}`,
        };
      });
      addRoomTimeout(room, () => concludeRound(room, summary), 1400);
      return;
    }

    broadcastRoom(room, true);
  }, 50);
}

function applyNpcAction(room: RoomInternal, playerId: string, action: NpcAction): void {
  const st = room.miniGame;
  if (!st || st.type !== 'npc' || st.ended || !NPC_ACTIONS.includes(action)) return;
  const person = st.people.find((candidate) => candidate.playerId === playerId && !candidate.eliminated);
  if (!person || Date.now() < person.actionCooldownUntil) return;

  const now = Date.now();
  person.action = action;
  person.actionUntil = now + 1600;
  person.actionCooldownUntil = now + 900;
  const objective = st.objectivesByPlayer[playerId];
  if (
    playerId !== st.killerId &&
    objective &&
    objective.kind === action &&
    objective.progress < objective.target
  ) {
    objective.progress += 1;
    st.scores[playerId] = (st.scores[playerId] ?? 0) + 10;
  }
  broadcastRoom(room);
}

function handleNpcAttack(room: RoomInternal, playerId: string): void {
  const st = room.miniGame;
  if (!st || st.type !== 'npc' || st.ended || st.killerId !== playerId) return;
  const killer = st.people.find((person) => person.playerId === playerId && !person.eliminated);
  if (!killer || Date.now() < killer.actionCooldownUntil) return;
  const target = st.people
    .filter((person) => !person.isNpc && person.playerId !== playerId && !person.eliminated)
    .sort(
      (a, b) =>
        Math.hypot(a.x - killer.x, a.y - killer.y) -
        Math.hypot(b.x - killer.x, b.y - killer.y)
    )[0];
  if (!target || Math.hypot(target.x - killer.x, target.y - killer.y) > 36) return;

  const now = Date.now();
  killer.action = 'SIT';
  killer.actionUntil = now + 500;
  killer.actionCooldownUntil = now + 1100;
  target.eliminated = true;
  target.vx = 0;
  target.vy = 0;
  st.killCount += 1;
  st.scores[playerId] = (st.scores[playerId] ?? 0) + 25;
  st.lastKill = { x: target.x, y: target.y, killId: st.killCount, createdAt: now };
  broadcastRoom(room);
}

// ============================================================================
// MINI-GAME 9: AL-MUTAKHAFFI FI AL-ZIHAM (CROWD SNIPER WITH 40 NPCS)
// ============================================================================
const CROWD_MIN_X = 46;
const CROWD_MAX_X = 754;
const CROWD_MIN_Y = 58;
const CROWD_MAX_Y = 432;
const CROWD_HIT_RADIUS = 30;

function startCrowdGame(room: RoomInternal): void {
  const totalTurns = room.players.length;
  const scoresThisGame: Record<string, number> = {};
  for (const p of room.players) scoresThisGame[p.id] = 0;

  const runTurn = (turnIndex: number) => {
    clearRoomAsync(room);
    room.moveInputs = {};
    room.crowdTurnEnding = false;

    const sniper = room.players[turnIndex % room.players.length];
    room.phaseEndsAt = null;

    const people: CrowdPerson[] = [];
    const npcCount = 40;
    const objectivesTarget = 4;
    const objectiveKinds = ['CASE', 'KEY', 'PARCEL', 'GEM'] as const;
    let nextObjectiveId = 0;
    let nextPulseId = 0;
    const spawnObjective = () => ({
      id: nextObjectiveId++,
      x: CROWD_MIN_X + 25 + Math.random() * (CROWD_MAX_X - CROWD_MIN_X - 50),
      y: CROWD_MIN_Y + 25 + Math.random() * (CROWD_MAX_Y - CROWD_MIN_Y - 50),
      kind: objectiveKinds[Math.floor(Math.random() * objectiveKinds.length)] ?? 'CASE',
      active: true,
    });

    for (let i = 0; i < npcCount; i++) {
      const a = Math.random() * Math.PI * 2;
      people.push({
        id: `crowd_npc_${turnIndex}_${i}`,
        isNpc: true,
        playerId: null,
        x: CROWD_MIN_X + 20 + Math.random() * (CROWD_MAX_X - CROWD_MIN_X - 40),
        y: CROWD_MIN_Y + 20 + Math.random() * (CROWD_MAX_Y - CROWD_MIN_Y - 40),
        vx: Math.cos(a) * 1.5,
        vy: Math.sin(a) * 1.5,
        facing: a,
        variant: Math.floor(Math.random() * 5),
        paused: Math.random() < 0.25,
        eliminated: false,
      });
    }

    for (const p of room.players) {
      if (p.id === sniper.id) continue;
      const a = Math.random() * Math.PI * 2;
      people.push({
        id: `crowd_pl_${turnIndex}_${p.id}`,
        isNpc: false,
        playerId: p.id,
        x: CROWD_MIN_X + 20 + Math.random() * (CROWD_MAX_X - CROWD_MIN_X - 40),
        y: CROWD_MIN_Y + 20 + Math.random() * (CROWD_MAX_Y - CROWD_MIN_Y - 40),
        vx: 0,
        vy: 0,
        facing: a,
        variant: Math.floor(Math.random() * 5),
        paused: true,
        eliminated: false,
      });
    }

    const shuffledPeople = shuffle(people);
    const aiBehavior = new Map<string, { nextSwitchAt: number; targetAngle: number; speed: number }>();
    const nowInit = Date.now();
    for (const person of shuffledPeople) {
      aiBehavior.set(person.id, {
        nextSwitchAt: nowInit + 500 + Math.random() * 2000,
        targetAngle: person.facing,
        speed: 1.5 + Math.random() * 0.7,
      });
    }

    const state: CrowdState = {
      type: 'crowd',
      turnIndex,
      totalTurns,
      sniperId: sniper.id,
      attemptsLeft: 10,
      maxAttempts: 10,
      aimX: 400,
      aimY: 240,
      lastShot: null,
      people: shuffledPeople,
      objectives: Array.from({ length: Math.max(6, (room.players.length - 1) * 2) }, spawnObjective),
      objectivesTarget,
      objectivesByPlayer: Object.fromEntries(
        room.players.filter((p) => p.id !== sniper.id).map((p) => [p.id, 0])
      ),
      pickupPulses: [],
      scoresThisGame: { ...scoresThisGame },
      timeLeftMs: null,
    };
    room.miniGame = state;
    broadcastRoom(room);

    let botTargetId: string | null = null;
    let nextBotShotAt = Date.now() + 1500;
    let turnEndScheduled = false;

    const iv = addRoomInterval(room, () => {
      const st = room.miniGame;
      if (!st || st.type !== 'crowd') return;
      const now = Date.now();
      st.pickupPulses = st.pickupPulses.filter((pulse) => now - pulse.createdAt < 5500);

      for (const person of st.people) {
        if (person.eliminated) continue;
        const owner = person.playerId ? room.players.find((pl) => pl.id === person.playerId) : null;
        const isHuman = Boolean(owner && !owner.isBot);

        if (isHuman && person.playerId) {
          const inp = room.moveInputs[person.playerId] ?? { dx: 0, dy: 0 };
          const mag = Math.hypot(inp.dx, inp.dy);
          if (mag > 0.05) {
            person.paused = false;
            person.vx = inp.dx * 1.9;
            person.vy = inp.dy * 1.9;
            person.facing = Math.atan2(person.vy, person.vx);
          } else {
            person.paused = true;
            person.vx = 0;
            person.vy = 0;
          }
        } else {
          const ai = aiBehavior.get(person.id);
          if (ai) {
            const objectiveCount = person.playerId
              ? st.objectivesByPlayer[person.playerId] ?? 0
              : objectivesTarget;
            if (owner?.isBot && person.playerId && objectiveCount < objectivesTarget) {
              const target = st.objectives
                .filter((objective) => objective.active)
                .sort((a, b) => Math.hypot(a.x - person.x, a.y - person.y) - Math.hypot(b.x - person.x, b.y - person.y))[0];
              if (target) {
                person.paused = false;
                ai.targetAngle = Math.atan2(target.y - person.y, target.x - person.x);
                ai.speed = 1.6;
                ai.nextSwitchAt = now + 350;
              }
            } else if (now >= ai.nextSwitchAt) {
              if (person.paused || Math.random() < 0.65) {
                person.paused = false;
                ai.targetAngle = person.facing + (Math.random() - 0.5) * 2.4;
                ai.speed = 1.45 + Math.random() * 0.65;
                ai.nextSwitchAt = now + 1300 + Math.random() * 2200;
              } else {
                person.paused = true;
                ai.nextSwitchAt = now + 650 + Math.random() * 1100;
              }
            }
            if (!person.paused) {
              if (person.x < CROWD_MIN_X + 25) ai.targetAngle = (Math.random() - 0.5) * 0.8;
              if (person.x > CROWD_MAX_X - 25) ai.targetAngle = Math.PI + (Math.random() - 0.5) * 0.8;
              if (person.y < CROWD_MIN_Y + 25) ai.targetAngle = Math.PI / 2 + (Math.random() - 0.5) * 0.8;
              if (person.y > CROWD_MAX_Y - 25) ai.targetAngle = -Math.PI / 2 + (Math.random() - 0.5) * 0.8;

              const diff = Math.atan2(Math.sin(ai.targetAngle - person.facing), Math.cos(ai.targetAngle - person.facing));
              person.facing += diff * 0.14;
              person.vx = Math.cos(person.facing) * ai.speed;
              person.vy = Math.sin(person.facing) * ai.speed;
            } else {
              person.vx = 0;
              person.vy = 0;
            }
          }
        }

        person.x = Math.max(CROWD_MIN_X, Math.min(CROWD_MAX_X, person.x + person.vx));
        person.y = Math.max(CROWD_MIN_Y, Math.min(CROWD_MAX_Y, person.y + person.vy));
      }

      for (const person of st.people) {
        if (person.isNpc || person.eliminated || !person.playerId) continue;
        const objectiveCount = st.objectivesByPlayer[person.playerId] ?? 0;
        if (objectiveCount >= objectivesTarget) continue;
        const objectiveIndex = st.objectives.findIndex(
          (objective) => objective.active && Math.hypot(objective.x - person.x, objective.y - person.y) <= 23
        );
        if (objectiveIndex < 0) continue;

        const objective = st.objectives[objectiveIndex];
        if (!objective) continue;
        const nextCount = objectiveCount + 1;
        st.objectivesByPlayer[person.playerId] = nextCount;
        st.scoresThisGame[person.playerId] = (st.scoresThisGame[person.playerId] ?? 0) + 25;
        if (nextCount === objectivesTarget) {
          st.scoresThisGame[person.playerId] += 40;
        }
        st.pickupPulses.push({
          id: nextPulseId++,
          x: person.x,
          y: person.y,
          createdAt: now,
        });
        st.objectives.splice(objectiveIndex, 1, spawnObjective());
      }

      // Bot Sniper
      if (sniper.isBot && !turnEndScheduled && !room.crowdTurnEnding && st.attemptsLeft > 0) {
        const active = st.people.filter((p) => !p.eliminated);
        let target = active.find((p) => p.id === botTargetId);
        if (!target && active.length > 0) {
          target = active[Math.floor(Math.random() * active.length)];
          botTargetId = target.id;
        }
        if (target) {
          st.aimX = st.aimX * 0.8 + target.x * 0.2;
          st.aimY = st.aimY * 0.8 + target.y * 0.2;
          if (now >= nextBotShotAt) {
            handleCrowdShoot(room, sniper.id, target.x + (Math.random() - 0.5) * 14, target.y + (Math.random() - 0.5) * 14);
            botTargetId = null;
            nextBotShotAt = now + 1850 + Math.floor(Math.random() * 550);
          }
        }
      }

      const anyPlayerAlive = st.people.some((p) => !p.isNpc && !p.eliminated);
      const allPlayersCompletedObjectives = st.people
        .filter((p) => !p.isNpc && !p.eliminated && p.playerId)
        .every((p) => st.objectivesByPlayer[p.playerId ?? ''] >= objectivesTarget);
      if (!turnEndScheduled && (st.attemptsLeft <= 0 || !anyPlayerAlive || allPlayersCompletedObjectives)) {
        turnEndScheduled = true;
        room.crowdTurnEnding = true;

        for (const person of st.people) {
          if (!person.isNpc && !person.eliminated && person.playerId) {
            st.scoresThisGame[person.playerId] = (st.scoresThisGame[person.playerId] ?? 0) + 35;
          }
        }
        for (const p of room.players) {
          scoresThisGame[p.id] = st.scoresThisGame[p.id] ?? 0;
        }
        broadcastRoom(room);

        addRoomTimeout(room, () => {
          clearInterval(iv);
          room.intervals.delete(iv);
          if (turnIndex + 1 < totalTurns) {
            runTurn(turnIndex + 1);
          } else {
            const summary: RoundSummaryEntry[] = room.players.map((p) => {
              const rawPts = scoresThisGame[p.id] ?? 0;
              return {
                playerId: p.id,
                delta: Math.max(0, rawPts),
                reason: `مجموع نقاط التمويه والقنص: ${rawPts} نقطة`,
              };
            });
            concludeRound(room, summary);
          }
        }, 1150);
        return;
      }

      broadcastRoom(room, true);
    }, 50);
  };

  runTurn(0);
}

function handleCrowdShoot(room: RoomInternal, playerId: string, rawX: number, rawY: number): void {
  const st = room.miniGame;
  if (!st || st.type !== 'crowd') return;
  if (st.sniperId !== playerId || room.crowdTurnEnding || st.attemptsLeft <= 0) return;

  const x = Math.max(CROWD_MIN_X, Math.min(CROWD_MAX_X, rawX));
  const y = Math.max(CROWD_MIN_Y, Math.min(CROWD_MAX_Y, rawY));

  st.aimX = x;
  st.aimY = y;
  st.attemptsLeft -= 1;
  room.crowdShotCounter += 1;

  let closest: CrowdPerson | null = null;
  let closestDist = Infinity;
  for (const p of st.people) {
    if (p.eliminated) continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d <= CROWD_HIT_RADIUS && d < closestDist) {
      closestDist = d;
      closest = p;
    }
  }

  if (closest) {
    closest.eliminated = true;
    if (!closest.isNpc && closest.playerId) {
      st.scoresThisGame[st.sniperId] = (st.scoresThisGame[st.sniperId] ?? 0) + 55;
      st.scoresThisGame[closest.playerId] = (st.scoresThisGame[closest.playerId] ?? 0) - 15;
      const caught = room.players.find((pl) => pl.id === closest.playerId);
      st.lastShot = {
        x,
        y,
        outcome: 'PLAYER',
        targetName: caught?.name ?? 'لاعب',
        shotId: room.crowdShotCounter,
      };
    } else {
      st.scoresThisGame[st.sniperId] = (st.scoresThisGame[st.sniperId] ?? 0) - 10;
      st.lastShot = {
        x,
        y,
        outcome: 'NPC',
        targetName: 'مدني آلي (NPC)',
        shotId: room.crowdShotCounter,
      };
    }
  } else {
    st.lastShot = {
      x,
      y,
      outcome: 'MISS',
      targetName: null,
      shotId: room.crowdShotCounter,
    };
  }

  const anyPlayerAlive = st.people.some((p) => !p.isNpc && !p.eliminated);
  if (st.attemptsLeft <= 0 || !anyPlayerAlive) {
    room.crowdTurnEnding = true;
  }

  broadcastRoom(room);
}

// ============================================================================
// MINI-GAME 10: SUMO AL-JALID AL-MUTAKASSIR (CRUMBLING ICE SUMO)
// ============================================================================
const SUMO_COLS = 7;
const SUMO_ROWS = 5;
const SUMO_TILE_SIZE = 72;
const SUMO_ORIGIN_X = 148;
const SUMO_ORIGIN_Y = 80;
const SUMO_BOT_R = 20;

function getSumoTileAt(tiles: SumoTile[], x: number, y: number): SumoTile | null {
  const col = Math.floor((x - SUMO_ORIGIN_X) / SUMO_TILE_SIZE);
  const row = Math.floor((y - SUMO_ORIGIN_Y) / SUMO_TILE_SIZE);
  if (col < 0 || col >= SUMO_COLS || row < 0 || row >= SUMO_ROWS) return null;
  return tiles.find((t) => t.col === col && t.row === row) ?? null;
}

function startSumoGame(room: RoomInternal): void {
  const duration = 36000;
  const startAt = Date.now();
  const endAt = startAt + duration;
  room.phaseEndsAt = endAt;
  room.moveInputs = {};

  const tiles: SumoTile[] = [];
  let tid = 0;
  for (let r = 0; r < SUMO_ROWS; r++) {
    for (let c = 0; c < SUMO_COLS; c++) {
      tiles.push({ id: tid++, col: c, row: r, status: 'SOLID' });
    }
  }

  const bots: SumoBot[] = room.players.map((p, idx) => {
    const a = (idx / room.players.length) * Math.PI * 2;
    return {
      playerId: p.id,
      x: 400 + Math.cos(a) * 115,
      y: 260 + Math.sin(a) * 82,
      vx: 0,
      vy: 0,
      angle: a + Math.PI,
      alive: true,
      dashCooldownUntil: 0,
    };
  });

  const scores: Record<string, number> = {};
  for (const p of room.players) scores[p.id] = 0;

  const state: SumoState = {
    type: 'sumo',
    cols: SUMO_COLS,
    rows: SUMO_ROWS,
    tiles,
    bots,
    scores,
    timeLeftMs: duration,
  };
  room.miniGame = state;
  broadcastRoom(room);

  let nextCrackAt = startAt + 2200;
  let roundConcluding = false;

  addRoomInterval(room, () => {
    const st = room.miniGame;
    if (!st || st.type !== 'sumo' || roundConcluding) return;
    const now = Date.now();
    st.timeLeftMs = Math.max(0, endAt - now);

    // Trigger crumbling tiles from outside toward center
    if (now >= nextCrackAt) {
      nextCrackAt = now + 1550;
      const solidTiles = st.tiles.filter((t) => t.status === 'SOLID');
      if (solidTiles.length > 6) {
        // Weight outer tiles higher so platform shrinks inward
        const weighted = [...solidTiles].sort((a, b) => {
          const da = Math.hypot(a.col - 3, a.row - 2) + Math.random() * 1.1;
          const db = Math.hypot(b.col - 3, b.row - 2) + Math.random() * 1.1;
          return db - da;
        });
        const crackCount = Math.min(2, solidTiles.length - 4);
        for (let i = 0; i < crackCount; i++) {
          const tileToCrack = weighted[i];
          if (tileToCrack) {
            tileToCrack.status = 'CRACKING';
            addRoomTimeout(room, () => {
              if (room.miniGame?.type === 'sumo') {
                const found = room.miniGame.tiles.find((t) => t.id === tileToCrack.id);
                if (found) found.status = 'GONE';
              }
            }, 1600);
          }
        }
      }
    }

    // Move bots with slippery ice physics
    for (const bot of st.bots) {
      if (!bot.alive) continue;
      const pl = room.players.find((p) => p.id === bot.playerId);
      let dx = 0;
      let dy = 0;

      if (pl?.isBot) {
        // Seek nearest SOLID tile near center while occasionally bumping rivals
        let bestTile = st.tiles.find((t) => t.status === 'SOLID' && t.col === 3 && t.row === 2);
        if (!bestTile) {
          const solids = st.tiles.filter((t) => t.status === 'SOLID');
          solids.sort((a, b) => Math.hypot(a.col - 3, a.row - 2) - Math.hypot(b.col - 3, b.row - 2));
          bestTile = solids[0];
        }
        const curTile = getSumoTileAt(st.tiles, bot.x, bot.y);
        if (!curTile || curTile.status !== 'SOLID') {
          const tx = bestTile ? SUMO_ORIGIN_X + (bestTile.col + 0.5) * SUMO_TILE_SIZE : 400;
          const ty = bestTile ? SUMO_ORIGIN_Y + (bestTile.row + 0.5) * SUMO_TILE_SIZE : 260;
          const d = Math.hypot(tx - bot.x, ty - bot.y) || 1;
          dx = (tx - bot.x) / d;
          dy = (ty - bot.y) / d;
        } else {
          // Look for closest alive rival near edges or within bump range
          const rivals = st.bots.filter((b) => b.alive && b.playerId !== bot.playerId);
          const target = rivals[0];
          if (target) {
            const d = Math.hypot(target.x - bot.x, target.y - bot.y) || 1;
            dx = (target.x - bot.x) / d * 0.75 + (400 - bot.x) / 300 * 0.45;
            dy = (target.y - bot.y) / d * 0.75 + (260 - bot.y) / 250 * 0.45;
            if (d < 85 && now >= bot.dashCooldownUntil && Math.random() < 0.08) {
              handleSumoDash(room, bot.playerId);
            }
          }
        }
        const len = Math.hypot(dx, dy);
        if (len > 1) {
          dx /= len;
          dy /= len;
        }
      } else {
        const inp = room.moveInputs[bot.playerId];
        if (inp) {
          dx = inp.dx;
          dy = inp.dy;
        }
      }

      bot.vx = (bot.vx + dx * 0.68) * 0.962;
      bot.vy = (bot.vy + dy * 0.68) * 0.962;
      const spd = Math.hypot(bot.vx, bot.vy);
      if (spd > 8.6) {
        bot.vx = (bot.vx / spd) * 8.6;
        bot.vy = (bot.vy / spd) * 8.6;
      }
      if (spd > 0.2) {
        bot.angle = Math.atan2(bot.vy, bot.vx);
      }
      bot.x += bot.vx;
      bot.y += bot.vy;
    }

    // Elastic bumper collisions between alive sumo bots
    for (let i = 0; i < st.bots.length; i++) {
      const a = st.bots[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < st.bots.length; j++) {
        const b = st.bots[j];
        if (!b.alive) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 0.001;
        const minDist = SUMO_BOT_R * 2;
        if (dist < minDist) {
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = (minDist - dist) * 0.5;
          a.x -= nx * overlap;
          a.y -= ny * overlap;
          b.x += nx * overlap;
          b.y += ny * overlap;

          const rvx = b.vx - a.vx;
          const rvy = b.vy - a.vy;
          const velAlongNormal = rvx * nx + rvy * ny;
          if (velAlongNormal < 0) {
            const impulse = -(1 + 1.35) * velAlongNormal * 0.5;
            a.vx -= impulse * nx;
            a.vy -= impulse * ny;
            b.vx += impulse * nx;
            b.vy += impulse * ny;
          }
        }
      }
    }

    // Check falls into the void
    for (const bot of st.bots) {
      if (!bot.alive) continue;
      const tile = getSumoTileAt(st.tiles, bot.x, bot.y);
      if (!tile || tile.status === 'GONE') {
        bot.alive = false;
        for (const other of st.bots) {
          if (other.alive) {
            st.scores[other.playerId] = (st.scores[other.playerId] ?? 0) + 30;
          }
        }
      }
    }

    const aliveBots = st.bots.filter((b) => b.alive);
    if (aliveBots.length <= 1 || st.timeLeftMs <= 0) {
      roundConcluding = true;
      for (const b of aliveBots) {
        st.scores[b.playerId] = (st.scores[b.playerId] ?? 0) + 60;
      }
      broadcastRoom(room);

      const summary: RoundSummaryEntry[] = room.players.map((p) => {
        const pts = st.scores[p.id] ?? 0;
        const survived = aliveBots.some((b) => b.playerId === p.id);
        return {
          playerId: p.id,
          delta: pts,
          reason: survived ? `صمد على الجليد! (${pts} نقطة)` : `سقط في الهاوية (${pts} نقطة)`,
        };
      });

      addRoomTimeout(room, () => concludeRound(room, summary), 1100);
      return;
    }

    broadcastRoom(room, true);
  }, 50);
}

function handleSumoDash(room: RoomInternal, playerId: string): void {
  const st = room.miniGame;
  if (!st || st.type !== 'sumo') return;
  const bot = st.bots.find((b) => b.playerId === playerId && b.alive);
  if (!bot) return;
  const now = Date.now();
  if (now < bot.dashCooldownUntil) return;

  bot.dashCooldownUntil = now + 2000;
  const inp = room.moveInputs[playerId];
  const dirAngle =
    inp && Math.hypot(inp.dx, inp.dy) > 0.1
      ? Math.atan2(inp.dy, inp.dx)
      : bot.angle;
  bot.vx += Math.cos(dirAngle) * 7.2;
  bot.vy += Math.sin(dirAngle) * 7.2;
  bot.angle = dirAngle;
}

// ============================================================================
// MINI-GAME 11: WARSHAT AL-TAJMI AL-SARIA (WORKSHOP / CONVEYOR BELTS)
// ============================================================================
const KITCHEN_PARTS: KitchenPartType[] = ['gear', 'battery', 'core'];
const BELT_TOP_Y = 110;
const BELT_BOT_Y = 390;
const STATION_X = 400;
const STATION_Y = 250;

function randomOrder(): KitchenPartType[] {
  return [
    KITCHEN_PARTS[Math.floor(Math.random() * KITCHEN_PARTS.length)],
    KITCHEN_PARTS[Math.floor(Math.random() * KITCHEN_PARTS.length)],
  ];
}

function startKitchenGame(room: RoomInternal): void {
  const duration = 25000;
  const endAt = Date.now() + duration;
  room.phaseEndsAt = endAt;
  room.moveInputs = {};

  const workers: KitchenWorker[] = room.players.map((p, idx) => {
    const a = (idx / room.players.length) * Math.PI * 2;
    return {
      playerId: p.id,
      x: 400 + Math.cos(a) * 120,
      y: 250 + Math.sin(a) * 80,
      vx: 0,
      vy: 0,
      angle: a,
      carrying: null,
      orderParts: randomOrder(),
      orderProgress: 0,
      stunnedUntil: 0,
      dashCooldownUntil: 0,
    };
  });

  const beltItems: KitchenBeltItem[] = [];
  let itemId = 1;
  for (let i = 0; i < 4; i++) {
    beltItems.push({
      id: itemId++,
      part: KITCHEN_PARTS[i % 3],
      beltIndex: 0,
      x: 130 + i * 165,
      y: BELT_TOP_Y,
    });
    beltItems.push({
      id: itemId++,
      part: KITCHEN_PARTS[(i + 1) % 3],
      beltIndex: 1,
      x: 130 + i * 165,
      y: BELT_BOT_Y,
    });
  }

  const scores: Record<string, number> = {};
  const ordersCompleted: Record<string, number> = {};
  for (const p of room.players) {
    scores[p.id] = 0;
    ordersCompleted[p.id] = 0;
  }

  const state: KitchenState = {
    type: 'kitchen',
    workers,
    beltItems,
    scores,
    ordersCompleted,
    timeLeftMs: duration,
  };
  room.miniGame = state;
  broadcastRoom(room);

  addRoomInterval(room, () => {
    const st = room.miniGame;
    if (!st || st.type !== 'kitchen') return;
    const now = Date.now();
    st.timeLeftMs = Math.max(0, endAt - now);

    // Move conveyor belt parts
    for (const item of st.beltItems) {
      if (item.beltIndex === 0) {
        item.x += 1.65;
        if (item.x > 690) item.x = 110;
      } else {
        item.x -= 1.65;
        if (item.x < 110) item.x = 690;
      }
    }

    // Move workers
    for (const w of st.workers) {
      if (now < w.stunnedUntil) {
        w.vx *= 0.85;
        w.vy *= 0.85;
        w.x = Math.max(48, Math.min(752, w.x + w.vx));
        w.y = Math.max(48, Math.min(452, w.y + w.vy));
        continue;
      }

      const pl = room.players.find((p) => p.id === w.playerId);
      let dx = 0;
      let dy = 0;

      if (pl?.isBot) {
        const neededPart = w.orderParts[w.orderProgress];
        if (w.carrying === neededPart) {
          const d = Math.hypot(STATION_X - w.x, STATION_Y - w.y) || 1;
          dx = (STATION_X - w.x) / d;
          dy = (STATION_Y - w.y) / d;
        } else {
          const matching = st.beltItems.filter((it) => it.part === neededPart);
          let nearest = matching[0] ?? st.beltItems[0];
          let minD = Infinity;
          for (const it of matching) {
            const d = Math.hypot(it.x - w.x, it.y - w.y);
            if (d < minD) {
              minD = d;
              nearest = it;
            }
          }
          if (nearest) {
            const d = Math.hypot(nearest.x - w.x, nearest.y - w.y) || 1;
            dx = (nearest.x - w.x) / d;
            dy = (nearest.y - w.y) / d;
          }
        }
      } else {
        const inp = room.moveInputs[w.playerId];
        if (inp) {
          dx = inp.dx;
          dy = inp.dy;
        }
      }

      w.vx = (w.vx + dx * 1.35) * 0.86;
      w.vy = (w.vy + dy * 1.35) * 0.86;
      const spd = Math.hypot(w.vx, w.vy);
      if (spd > 6.5) {
        w.vx = (w.vx / spd) * 6.5;
        w.vy = (w.vy / spd) * 6.5;
      }
      if (spd > 0.25) w.angle = Math.atan2(w.vy, w.vx);
      w.x = Math.max(48, Math.min(752, w.x + w.vx));
      w.y = Math.max(48, Math.min(452, w.y + w.vy));

      // Auto pickup matching needed part from conveyor belt
      const needed = w.orderParts[w.orderProgress];
      if (!w.carrying && needed) {
        for (const item of st.beltItems) {
          if (item.part === needed && Math.hypot(w.x - item.x, w.y - item.y) < 36) {
            w.carrying = item.part;
            // Respawn random part on belt slot
            item.part = KITCHEN_PARTS[Math.floor(Math.random() * KITCHEN_PARTS.length)];
            break;
          }
        }
      }

      // Auto deliver at center Assembly Station
      if (w.carrying && w.carrying === needed && Math.hypot(w.x - STATION_X, w.y - STATION_Y) < 58) {
        w.carrying = null;
        w.orderProgress += 1;
        if (w.orderProgress >= w.orderParts.length) {
          st.scores[w.playerId] = (st.scores[w.playerId] ?? 0) + 45;
          st.ordersCompleted[w.playerId] = (st.ordersCompleted[w.playerId] ?? 0) + 1;
          w.orderParts = randomOrder();
          w.orderProgress = 0;
        }
      }
    }

    if (st.timeLeftMs <= 0) {
      const summary: RoundSummaryEntry[] = room.players.map((p) => ({
        playerId: p.id,
        delta: st.scores[p.id] ?? 0,
        reason: `أنجز ${st.ordersCompleted[p.id] ?? 0} طلبات (${st.scores[p.id] ?? 0} نقطة)`,
      }));
      concludeRound(room, summary);
      return;
    }

    broadcastRoom(room, true);
  }, 50);
}

function handleKitchenAction(room: RoomInternal, playerId: string): void {
  const st = room.miniGame;
  if (!st || st.type !== 'kitchen') return;
  const worker = st.workers.find((w) => w.playerId === playerId);
  if (!worker) return;
  const now = Date.now();
  if (now < worker.stunnedUntil || now < worker.dashCooldownUntil) return;

  worker.dashCooldownUntil = now + 1800;
  const inp = room.moveInputs[playerId];
  const dir =
    inp && Math.hypot(inp.dx, inp.dy) > 0.1
      ? Math.atan2(inp.dy, inp.dx)
      : worker.angle;
  worker.vx += Math.cos(dir) * 8.5;
  worker.vy += Math.sin(dir) * 8.5;
  worker.angle = dir;

  // Sabotage nearby rivals carrying a part
  for (const other of st.workers) {
    if (other.playerId === playerId) continue;
    const d = Math.hypot(other.x - worker.x, other.y - worker.y);
    if (d < 56) {
      const nx = (other.x - worker.x) / (d || 1);
      const ny = (other.y - worker.y) / (d || 1);
      other.vx = nx * 8;
      other.vy = ny * 8;
      other.stunnedUntil = now + 850;
      if (other.carrying) {
        other.carrying = null;
        st.scores[playerId] = (st.scores[playerId] ?? 0) + 10;
      }
    }
  }
}

// ============================================================================
// MINI-GAME 12: AL-MISBAH FI AL-ZALAM (LANTERN STEALTH IN THE DARK)
// ============================================================================
const LANTERN_CONE_RANGE = 220;
const LANTERN_HALF_ANGLE = 0.44;

function isInsideFlashlight(gx: number, gy: number, gAngle: number, rx: number, ry: number): boolean {
  const dx = rx - gx;
  const dy = ry - gy;
  const dist = Math.hypot(dx, dy);
  if (dist > LANTERN_CONE_RANGE) return false;
  if (dist < 32) return true;
  const ang = Math.atan2(dy, dx);
  const diff = Math.abs(Math.atan2(Math.sin(ang - gAngle), Math.cos(ang - gAngle)));
  return diff <= LANTERN_HALF_ANGLE;
}

function startLanternGame(room: RoomInternal): void {
  const totalTurns = room.players.length;
  const scoresThisGame: Record<string, number> = {};
  for (const p of room.players) scoresThisGame[p.id] = 0;

  const runTurn = (turnIndex: number) => {
    clearRoomAsync(room);
    room.moveInputs = {};
    room.lanternTurnEnding = false;

    const guard = room.players[turnIndex % room.players.length];
    const turnDuration = 14000;
    const turnEndAt = Date.now() + turnDuration;
    room.phaseEndsAt = turnEndAt;

    const generators: LanternGenerator[] = [
      { id: 1, x: 135, y: 115, progress: 0, activated: false },
      { id: 2, x: 665, y: 115, progress: 0, activated: false },
      { id: 3, x: 135, y: 365, progress: 0, activated: false },
      { id: 4, x: 665, y: 365, progress: 0, activated: false },
    ];

    const runners: LanternRunner[] = room.players
      .filter((p) => p.id !== guard.id)
      .map((p, idx) => {
        const spots = [
          { x: 120, y: 240 },
          { x: 680, y: 240 },
          { x: 400, y: 75 },
          { x: 400, y: 405 },
        ];
        const spot = spots[idx % spots.length];
        return {
          playerId: p.id,
          x: spot.x,
          y: spot.y,
          angle: 0,
          caught: false,
          exposedMs: 0,
          visibleToGuard: false,
        };
      });

    const state: LanternState = {
      type: 'lantern',
      turnIndex,
      totalTurns,
      guardId: guard.id,
      guardX: 400,
      guardY: 240,
      guardAngle: 0,
      zapCooldownUntil: 0,
      lastZapAt: 0,
      generators,
      runners,
      scoresThisGame: { ...scoresThisGame },
      timeLeftMs: turnDuration,
    };
    room.miniGame = state;
    broadcastRoom(room);

    let botPatrolAngle = Math.random() * Math.PI * 2;
    let turnEndScheduled = false;

    const iv = addRoomInterval(room, () => {
      const st = room.miniGame;
      if (!st || st.type !== 'lantern') return;
      const now = Date.now();
      if (!turnEndScheduled) {
        st.timeLeftMs = Math.max(0, turnEndAt - now);
      }

      // Move Guard
      if (guard.isBot) {
        const visibleTarget = st.runners.find((r) => !r.caught && r.visibleToGuard);
        if (visibleTarget) {
          const d = Math.hypot(visibleTarget.x - st.guardX, visibleTarget.y - st.guardY) || 1;
          st.guardAngle = Math.atan2(visibleTarget.y - st.guardY, visibleTarget.x - st.guardX);
          st.guardX += ((visibleTarget.x - st.guardX) / d) * 3.1;
          st.guardY += ((visibleTarget.y - st.guardY) / d) * 3.1;
          if (now >= st.zapCooldownUntil) {
            handleLanternZap(room, guard.id);
          }
        } else {
          botPatrolAngle += 0.045;
          const patrolGen = st.generators.find((g) => !g.activated) ?? st.generators[0];
          const dx = patrolGen.x - st.guardX;
          const dy = patrolGen.y - st.guardY;
          const d = Math.hypot(dx, dy) || 1;
          st.guardX += (dx / d) * 2.2;
          st.guardY += (dy / d) * 2.2;
          st.guardAngle = Math.atan2(dy, dx) + Math.sin(botPatrolAngle) * 0.55;
        }
      } else {
        const inp = room.moveInputs[guard.id] ?? { dx: 0, dy: 0 };
        st.guardX += inp.dx * 3.25;
        st.guardY += inp.dy * 3.25;
      }
      st.guardX = Math.max(40, Math.min(760, st.guardX));
      st.guardY = Math.max(40, Math.min(440, st.guardY));

      // Move Runners & charge generators
      for (const r of st.runners) {
        if (r.caught) continue;
        const pl = room.players.find((p) => p.id === r.playerId);
        let dx = 0;
        let dy = 0;

        if (pl?.isBot) {
          const distG = Math.hypot(r.x - st.guardX, r.y - st.guardY);
          if (distG < 165) {
            dx = (r.x - st.guardX) / (distG || 1);
            dy = (r.y - st.guardY) / (distG || 1);
          } else {
            const gen = st.generators.find((g) => !g.activated);
            if (gen) {
              const dg = Math.hypot(gen.x - r.x, gen.y - r.y) || 1;
              if (dg > 25) {
                dx = (gen.x - r.x) / dg;
                dy = (gen.y - r.y) / dg;
              }
            }
          }
        } else {
          const inp = room.moveInputs[r.playerId] ?? { dx: 0, dy: 0 };
          dx = inp.dx;
          dy = inp.dy;
        }

        if (Math.hypot(dx, dy) > 0.05) {
          r.angle = Math.atan2(dy, dx);
        }
        r.x = Math.max(36, Math.min(764, r.x + dx * 3.35));
        r.y = Math.max(36, Math.min(444, r.y + dy * 3.35));

        r.visibleToGuard = isInsideFlashlight(st.guardX, st.guardY, st.guardAngle, r.x, r.y);
        if (r.visibleToGuard) {
          r.exposedMs += 50;
          if (r.exposedMs >= 650) {
            r.caught = true;
            st.scoresThisGame[st.guardId] = (st.scoresThisGame[st.guardId] ?? 0) + 55;
            st.scoresThisGame[r.playerId] = (st.scoresThisGame[r.playerId] ?? 0) - 10;
          }
        } else {
          r.exposedMs = Math.max(0, r.exposedMs - 25);
        }
      }

      // Charge generators from nearby uncaught runners
      for (const gen of st.generators) {
        if (gen.activated) continue;
        const chargers = st.runners.filter((r) => !r.caught && Math.hypot(r.x - gen.x, r.y - gen.y) < 52);
        if (chargers.length > 0) {
          gen.progress = Math.min(100, gen.progress + 2.7 * chargers.length);
          if (gen.progress >= 100) {
            gen.activated = true;
            for (const c of chargers) {
              st.scoresThisGame[c.playerId] = (st.scoresThisGame[c.playerId] ?? 0) + 40;
            }
          }
        }
      }

      const anyRunnerAlive = st.runners.some((r) => !r.caught);
      const allGensDone = st.generators.every((g) => g.activated);
      if (!turnEndScheduled && (st.timeLeftMs <= 0 || !anyRunnerAlive || allGensDone)) {
        turnEndScheduled = true;
        room.lanternTurnEnding = true;

        for (const r of st.runners) {
          if (!r.caught) {
            st.scoresThisGame[r.playerId] = (st.scoresThisGame[r.playerId] ?? 0) + 25;
          }
        }
        for (const p of room.players) {
          scoresThisGame[p.id] = st.scoresThisGame[p.id] ?? 0;
        }
        broadcastRoom(room);

        addRoomTimeout(room, () => {
          clearInterval(iv);
          room.intervals.delete(iv);
          if (turnIndex + 1 < totalTurns) {
            runTurn(turnIndex + 1);
          } else {
            const summary: RoundSummaryEntry[] = room.players.map((p) => {
              const rawPts = scoresThisGame[p.id] ?? 0;
              return {
                playerId: p.id,
                delta: Math.max(0, rawPts),
                reason: `نقاط الظلام والمولدات: ${rawPts} نقطة`,
              };
            });
            concludeRound(room, summary);
          }
        }, 1150);
        return;
      }

      broadcastRoom(room, true);
    }, 50);
  };

  runTurn(0);
}

function handleLanternZap(room: RoomInternal, playerId: string): void {
  const st = room.miniGame;
  if (!st || st.type !== 'lantern' || st.guardId !== playerId || room.lanternTurnEnding) return;
  const now = Date.now();
  if (now < st.zapCooldownUntil) return;

  st.zapCooldownUntil = now + 900;
  st.lastZapAt = now;

  for (const r of st.runners) {
    if (r.caught) continue;
    if (isInsideFlashlight(st.guardX, st.guardY, st.guardAngle, r.x, r.y)) {
      r.caught = true;
      st.scoresThisGame[st.guardId] = (st.scoresThisGame[st.guardId] ?? 0) + 55;
      st.scoresThisGame[r.playerId] = (st.scoresThisGame[r.playerId] ?? 0) - 10;
    }
  }
  broadcastRoom(room);
}

// ============================================================================
// MINI-GAME 13: QANNAS AL-NAWAFIZ (PEEK & SHOOT SNIPER DUEL)
// ============================================================================
const SNIPER_COVERS = [
  { x: 180, y: 185 },
  { x: 400, y: 185 },
  { x: 620, y: 185 },
  { x: 180, y: 365 },
  { x: 400, y: 365 },
  { x: 620, y: 365 },
];

function startSniperGame(room: RoomInternal): void {
  const totalTurns = room.players.length;
  const scoresThisGame: Record<string, number> = {};
  for (const p of room.players) scoresThisGame[p.id] = 0;

  const runTurn = (turnIndex: number) => {
    clearRoomAsync(room);
    room.sniperTurnEnding = false;

    const shooter = room.players[turnIndex % room.players.length];
    const turnDuration = 13500;
    const turnEndAt = Date.now() + turnDuration;
    room.phaseEndsAt = turnEndAt;

    const usedCovers = shuffle([0, 1, 2, 3, 4, 5]);
    const peekers: SniperPeeker[] = room.players
      .filter((p) => p.id !== shooter.id)
      .map((p, idx) => ({
        playerId: p.id,
        coverIndex: usedCovers[idx % SNIPER_COVERS.length],
        peeking: false,
        eliminated: false,
        peekPoints: 0,
        movingUntil: 0,
      }));

    const state: SniperState = {
      type: 'sniper',
      turnIndex,
      totalTurns,
      shooterId: shooter.id,
      aimX: 400,
      aimY: 250,
      reloadUntil: 0,
      lastShot: null,
      peekers,
      scoresThisGame: { ...scoresThisGame },
      timeLeftMs: turnDuration,
    };
    room.miniGame = state;
    broadcastRoom(room);

    // Bot Peeker AI timers
    const botPeekTimers = new Map<string, number>();
    for (const pk of peekers) {
      botPeekTimers.set(pk.playerId, Date.now() + 600 + Math.random() * 1100);
    }

    let botAimTarget: { x: number; y: number } | null = null;
    let botReactReadyAt = 0;
    let turnEndScheduled = false;
    let tickIdx = 0;

    const iv = addRoomInterval(room, () => {
      const st = room.miniGame;
      if (!st || st.type !== 'sniper') return;
      const now = Date.now();
      tickIdx += 1;

      if (!turnEndScheduled) {
        st.timeLeftMs = Math.max(0, turnEndAt - now);
      }

      // Update peekers & award continuous peek points (+20 pts/sec = +1 every 50ms)
      for (const pk of st.peekers) {
        if (pk.eliminated) continue;
        const pl = room.players.find((p) => p.id === pk.playerId);

        if (pl?.isBot && now >= pk.movingUntil) {
          const nextToggle = botPeekTimers.get(pk.playerId) ?? 0;
          if (now >= nextToggle) {
            if (!pk.peeking && Math.random() < 0.28) {
              const occupied = new Set(st.peekers.filter((x) => x.playerId !== pk.playerId).map((x) => x.coverIndex));
              const free = [0, 1, 2, 3, 4, 5].filter((c) => !occupied.has(c));
              if (free.length > 0) {
                pk.coverIndex = free[Math.floor(Math.random() * free.length)];
                pk.movingUntil = now + 450;
              }
            } else {
              pk.peeking = !pk.peeking;
            }
            botPeekTimers.set(
              pk.playerId,
              now + (pk.peeking ? 750 + Math.random() * 1000 : 650 + Math.random() * 1200)
            );
          }
        }

        if (pk.peeking && now >= pk.movingUntil && tickIdx % 2 === 0 && !turnEndScheduled) {
          pk.peekPoints += 2;
          st.scoresThisGame[pk.playerId] = (st.scoresThisGame[pk.playerId] ?? 0) + 2;
        }
      }

      // Bot Shooter AI
      if (shooter.isBot && !turnEndScheduled && !room.sniperTurnEnding) {
        const exposed = st.peekers.filter((pk) => pk.peeking && !pk.eliminated && now >= pk.movingUntil);
        if (exposed.length > 0) {
          const targetPk = exposed[0];
          const cov = SNIPER_COVERS[targetPk.coverIndex];
          const tx = cov.x;
          const ty = cov.y - 36;
          if (!botAimTarget) {
            botAimTarget = { x: tx, y: ty };
            botReactReadyAt = now + 440;
          }
          st.aimX = st.aimX * 0.72 + tx * 0.28;
          st.aimY = st.aimY * 0.72 + ty * 0.28;
          if (now >= botReactReadyAt && now >= st.reloadUntil) {
            handleSniperShoot(room, shooter.id, tx + (Math.random() - 0.5) * 18, ty + (Math.random() - 0.5) * 18);
            botAimTarget = null;
          }
        } else {
          botAimTarget = null;
          const randCov = SNIPER_COVERS[Math.floor(tickIdx / 25) % SNIPER_COVERS.length];
          st.aimX = st.aimX * 0.9 + randCov.x * 0.1;
          st.aimY = st.aimY * 0.9 + (randCov.y - 34) * 0.1;
        }
      }

      const anyPeekerAlive = st.peekers.some((pk) => !pk.eliminated);
      if (!turnEndScheduled && (st.timeLeftMs <= 0 || !anyPeekerAlive)) {
        turnEndScheduled = true;
        room.sniperTurnEnding = true;

        for (const p of room.players) {
          scoresThisGame[p.id] = st.scoresThisGame[p.id] ?? 0;
        }
        broadcastRoom(room);

        addRoomTimeout(room, () => {
          clearInterval(iv);
          room.intervals.delete(iv);
          if (turnIndex + 1 < totalTurns) {
            runTurn(turnIndex + 1);
          } else {
            const summary: RoundSummaryEntry[] = room.players.map((p) => {
              const rawPts = scoresThisGame[p.id] ?? 0;
              return {
                playerId: p.id,
                delta: Math.max(0, rawPts),
                reason: `مجموع نقاط الظهور والقنص: ${rawPts} نقطة`,
              };
            });
            concludeRound(room, summary);
          }
        }, 1150);
        return;
      }

      broadcastRoom(room, true);
    }, 50);
  };

  runTurn(0);
}

function handleSniperShoot(room: RoomInternal, playerId: string, rawX: number, rawY: number): void {
  const st = room.miniGame;
  if (!st || st.type !== 'sniper' || st.shooterId !== playerId || room.sniperTurnEnding) return;
  const now = Date.now();
  if (now < st.reloadUntil) return;

  const x = Math.max(20, Math.min(780, rawX));
  const y = Math.max(20, Math.min(460, rawY));
  st.aimX = x;
  st.aimY = y;
  st.reloadUntil = now + 650;
  room.sniperShotCounter += 1;

  let hitPeeker: SniperPeeker | null = null;
  for (const pk of st.peekers) {
    if (!pk.peeking || pk.eliminated || now < pk.movingUntil) continue;
    const cov = SNIPER_COVERS[pk.coverIndex];
    if (!cov) continue;
    const headX = cov.x;
    const headY = cov.y - 36;
    if (Math.hypot(x - headX, y - headY) <= 34) {
      hitPeeker = pk;
      break;
    }
  }

  if (hitPeeker) {
    hitPeeker.eliminated = true;
    hitPeeker.peeking = false;
    st.scoresThisGame[st.shooterId] = (st.scoresThisGame[st.shooterId] ?? 0) + 60;
    st.scoresThisGame[hitPeeker.playerId] = (st.scoresThisGame[hitPeeker.playerId] ?? 0) - 20;
    const pl = room.players.find((p) => p.id === hitPeeker.playerId);
    st.lastShot = {
      x,
      y,
      hitName: pl?.name ?? 'لاعب',
      shotId: room.sniperShotCounter,
    };
  } else {
    st.lastShot = {
      x,
      y,
      hitName: null,
      shotId: room.sniperShotCounter,
    };
  }

  if (!st.peekers.some((pk) => !pk.eliminated)) {
    room.sniperTurnEnding = true;
  }

  broadcastRoom(room);
}

// ============================================================================
// MINI-GAME 14: LISS AL-MATHAF (MUSEUM HEIST & SECURITY CAMERAS)
// ============================================================================
const MUSEUM_STATUES: MuseumStatue[] = [
  { id: 1, x: 245, y: 240, radius: 34 },
  { id: 2, x: 555, y: 240, radius: 34 },
  { id: 3, x: 400, y: 140, radius: 32 },
];

const MUSEUM_PEDESTAL_SPOTS = [
  { id: 1, x: 115, y: 105 },
  { id: 2, x: 685, y: 105 },
  { id: 3, x: 115, y: 375 },
  { id: 4, x: 685, y: 375 },
  { id: 5, x: 400, y: 365 },
];

function startMuseumGame(room: RoomInternal): void {
  const totalTurns = room.players.length;
  const scoresThisGame: Record<string, number> = {};
  for (const p of room.players) scoresThisGame[p.id] = 0;

  const runTurn = (turnIndex: number) => {
    clearRoomAsync(room);
    room.moveInputs = {};
    room.museumTurnEnding = false;

    const chief = room.players[turnIndex % room.players.length];
    const turnDuration = 14500;
    const turnEndAt = Date.now() + turnDuration;
    room.phaseEndsAt = turnEndAt;

    const pedestals: MuseumPedestal[] = MUSEUM_PEDESTAL_SPOTS.map((p) => ({
      ...p,
      active: true,
      respawnAt: 0,
    }));

    const thiefSpawns = [
      { x: 245, y: 240 },
      { x: 555, y: 240 },
      { x: 400, y: 140 },
      { x: 245, y: 280 },
    ];
    const thieves: MuseumThief[] = room.players
      .filter((p) => p.id !== chief.id)
      .map((p, idx) => ({
        playerId: p.id,
        x: thiefSpawns[idx % thiefSpawns.length].x,
        y: thiefSpawns[idx % thiefSpawns.length].y,
        angle: 0,
        hidden: true,
        caught: false,
        diamonds: 0,
      }));

    const state: MuseumState = {
      type: 'museum',
      turnIndex,
      totalTurns,
      chiefId: chief.id,
      aimX: 400,
      aimY: 260,
      scansLeft: 5,
      scanCooldownUntil: 0,
      lastScan: null,
      statues: MUSEUM_STATUES,
      pedestals,
      thieves,
      scoresThisGame: { ...scoresThisGame },
      timeLeftMs: turnDuration,
    };
    room.miniGame = state;
    broadcastRoom(room);

    let botScanAfter = 0;
    let botSweepT = Math.random() * 10;
    let turnEndScheduled = false;

    const iv = addRoomInterval(room, () => {
      const st = room.miniGame;
      if (!st || st.type !== 'museum') return;
      const now = Date.now();
      if (!turnEndScheduled) {
        st.timeLeftMs = Math.max(0, turnEndAt - now);
      }

      // Respawn pedestals
      for (const ped of st.pedestals) {
        if (!ped.active && now >= ped.respawnAt) {
          ped.active = true;
        }
      }

      // Move thieves
      for (const th of st.thieves) {
        if (th.caught) continue;
        const pl = room.players.find((p) => p.id === th.playerId);
        let dx = 0;
        let dy = 0;

        if (pl?.isBot) {
          // Bot thief: grab nearest active pedestal, or hide at nearest statue if chief aim is close
          const aimDist = Math.hypot(th.x - st.aimX, th.y - st.aimY);
          const nearStatue = st.statues.reduce((best, s) =>
            Math.hypot(s.x - th.x, s.y - th.y) < Math.hypot(best.x - th.x, best.y - th.y) ? s : best
          );
          if (aimDist < 125) {
            const ds = Math.hypot(nearStatue.x - th.x, nearStatue.y - th.y) || 1;
            if (ds > 18) {
              dx = (nearStatue.x - th.x) / ds;
              dy = (nearStatue.y - th.y) / ds;
            }
          } else {
            const activePeds = st.pedestals.filter((p) => p.active);
            if (activePeds.length > 0) {
              const target = activePeds.reduce((best, p) =>
                Math.hypot(p.x - th.x, p.y - th.y) < Math.hypot(best.x - th.x, best.y - th.y) ? p : best
              );
              const dp = Math.hypot(target.x - th.x, target.y - th.y) || 1;
              dx = (target.x - th.x) / dp;
              dy = (target.y - th.y) / dp;
            }
          }
        } else {
          const inp = room.moveInputs[th.playerId];
          if (inp) {
            dx = inp.dx;
            dy = inp.dy;
          }
        }

        if (Math.hypot(dx, dy) > 0.05) th.angle = Math.atan2(dy, dx);
        th.x = Math.max(34, Math.min(766, th.x + dx * 3.4));
        th.y = Math.max(34, Math.min(446, th.y + dy * 3.4));

        // Check statue cover hiding
        th.hidden = st.statues.some((s) => Math.hypot(th.x - s.x, th.y - s.y) <= s.radius + 14);

        // Steal diamond from active pedestal
        for (const ped of st.pedestals) {
          if (ped.active && Math.hypot(th.x - ped.x, th.y - ped.y) < 34) {
            ped.active = false;
            ped.respawnAt = now + 3800;
            th.diamonds += 1;
            st.scoresThisGame[th.playerId] = (st.scoresThisGame[th.playerId] ?? 0) + 35;
          }
        }
      }

      // Bot Chief AI
      if (chief.isBot && !turnEndScheduled && !room.museumTurnEnding && st.scansLeft > 0) {
        const exposed = st.thieves.filter((th) => !th.caught && !th.hidden);
        if (exposed.length > 0) {
          const target = exposed[0];
          st.aimX = st.aimX * 0.72 + target.x * 0.28;
          st.aimY = st.aimY * 0.72 + target.y * 0.28;
          if (botScanAfter === 0) botScanAfter = now + 450;
          if (now >= botScanAfter && now >= st.scanCooldownUntil) {
            handleMuseumScan(
              room,
              chief.id,
              target.x + (Math.random() - 0.5) * 32,
              target.y + (Math.random() - 0.5) * 32
            );
            botScanAfter = 0;
          }
        } else {
          botScanAfter = 0;
          botSweepT += 0.06;
          st.aimX = 400 + Math.cos(botSweepT) * 240;
          st.aimY = 240 + Math.sin(botSweepT * 1.4) * 140;
        }
      }

      const anyAlive = st.thieves.some((th) => !th.caught);
      if (!turnEndScheduled && (st.timeLeftMs <= 0 || !anyAlive || st.scansLeft <= 0)) {
        turnEndScheduled = true;
        room.museumTurnEnding = true;

        for (const th of st.thieves) {
          if (!th.caught) {
            st.scoresThisGame[th.playerId] = (st.scoresThisGame[th.playerId] ?? 0) + 20;
          }
        }
        for (const p of room.players) {
          scoresThisGame[p.id] = st.scoresThisGame[p.id] ?? 0;
        }
        broadcastRoom(room);

        addRoomTimeout(room, () => {
          clearInterval(iv);
          room.intervals.delete(iv);
          if (turnIndex + 1 < totalTurns) {
            runTurn(turnIndex + 1);
          } else {
            const summary: RoundSummaryEntry[] = room.players.map((p) => {
              const rawPts = scoresThisGame[p.id] ?? 0;
              return {
                playerId: p.id,
                delta: Math.max(0, rawPts),
                reason: `نقاط المتحف والسرقة: ${rawPts} نقطة`,
              };
            });
            concludeRound(room, summary);
          }
        }, 1200);
        return;
      }

      broadcastRoom(room, true);
    }, 50);
  };

  runTurn(0);
}

function handleMuseumScan(room: RoomInternal, playerId: string, rawX: number, rawY: number): void {
  const st = room.miniGame;
  if (!st || st.type !== 'museum' || st.chiefId !== playerId || room.museumTurnEnding) return;
  const now = Date.now();
  if (st.scansLeft <= 0 || now < st.scanCooldownUntil) return;

  const x = Math.max(25, Math.min(775, rawX));
  const y = Math.max(25, Math.min(455, rawY));
  st.aimX = x;
  st.aimY = y;
  st.scansLeft -= 1;
  st.scanCooldownUntil = now + 750;
  room.museumScanCounter += 1;

  let hitThief: MuseumThief | null = null;
  for (const th of st.thieves) {
    if (th.caught || th.hidden) continue;
    if (Math.hypot(x - th.x, y - th.y) <= 58) {
      hitThief = th;
      break;
    }
  }

  if (hitThief) {
    hitThief.caught = true;
    st.scoresThisGame[st.chiefId] = (st.scoresThisGame[st.chiefId] ?? 0) + 55;
    st.scoresThisGame[hitThief.playerId] = (st.scoresThisGame[hitThief.playerId] ?? 0) - 15;
    const pl = room.players.find((p) => p.id === hitThief.playerId);
    st.lastScan = { x, y, hitName: pl?.name ?? 'لص', scanId: room.museumScanCounter };
  } else {
    st.lastScan = { x, y, hitName: null, scanId: room.museumScanCounter };
  }

  if (!st.thieves.some((th) => !th.caught) || st.scansLeft <= 0) {
    room.museumTurnEnding = true;
  }
  broadcastRoom(room);
}

// ============================================================================
// MINI-GAME 15: MUBARAZAT AL-GHARB (WESTERN QUICK DRAW DUEL)
// ============================================================================
function startDuelGame(room: RoomInternal): void {
  const totalSubRounds = 3;
  const scoresThisGame: Record<string, number> = {};
  for (const p of room.players) scoresThisGame[p.id] = 0;

  const fakeCues = ['تمويه! لا تطلق!', 'انتظر… ليس الآن!', 'هدوء… لا تتحرك!'];

  const runSubRound = (subRound: number) => {
    clearRoomAsync(room);
    room.duelSubRoundResolved = false;
    room.duelDrawAt = null;

    const falseStarts: Record<string, boolean> = {};
    const reactionTimesMs: Record<string, number> = {};
    for (const p of room.players) {
      falseStarts[p.id] = false;
    }

    const roundMaxMs = 8000;
    const endAt = Date.now() + roundMaxMs;
    room.phaseEndsAt = endAt;

    const state: DuelState = {
      type: 'duel',
      subRound,
      totalSubRounds,
      phase: 'WAIT',
      cueText: 'ضع يدك على المسدس… انتظر الإشارة!',
      drawOrder: [],
      reactionTimesMs,
      falseStarts,
      scoresThisGame: { ...scoresThisGame },
      timeLeftMs: roundMaxMs,
    };
    room.miniGame = state;
    broadcastRoom(room);

    // Optional fake cue before real draw
    const doFake = Math.random() < 0.72;
    const fakeDelay = 1200 + Math.floor(Math.random() * 1400);
    const drawDelay = doFake
      ? fakeDelay + 1150 + Math.floor(Math.random() * 1200)
      : 1700 + Math.floor(Math.random() * 1900);

    if (doFake) {
      addRoomTimeout(room, () => {
        const st = room.miniGame;
        if (!st || st.type !== 'duel' || room.duelSubRoundResolved) return;
        st.phase = 'FAKE';
        st.cueText = fakeCues[Math.floor(Math.random() * fakeCues.length)];
        broadcastRoom(room);

        // Occasional bot false start on fake cue (~12%)
        for (const p of room.players) {
          if (p.isBot && Math.random() < 0.12) {
            addRoomTimeout(room, () => handleDuelFire(room, p.id), 180 + Math.random() * 220);
          }
        }

        addRoomTimeout(room, () => {
          const st2 = room.miniGame;
          if (!st2 || st2.type !== 'duel' || st2.phase !== 'FAKE') return;
          st2.phase = 'WAIT';
          st2.cueText = 'أحسنت الثبات… استعد!';
          broadcastRoom(room);
        }, 720);
      }, fakeDelay);
    }

    addRoomTimeout(room, () => {
      const st = room.miniGame;
      if (!st || st.type !== 'duel' || room.duelSubRoundResolved) return;
      st.phase = 'DRAW';
      st.cueText = 'أطلق النار الآن!';
      room.duelDrawAt = Date.now();
      broadcastRoom(room);

      for (const p of room.players) {
        if (p.isBot) {
          const botDelay = 250 + Math.floor(Math.random() * 340);
          addRoomTimeout(room, () => handleDuelFire(room, p.id), botDelay);
        }
      }
    }, drawDelay);

    const resolveSubRound = () => {
      if (room.duelSubRoundResolved) return;
      const st = room.miniGame;
      if (!st || st.type !== 'duel') return;
      room.duelSubRoundResolved = true;
      st.phase = 'SHOWDOWN';
      st.cueText =
        st.drawOrder.length > 0
          ? `أسرع سحب: ${room.players.find((p) => p.id === st.drawOrder[0])?.name ?? 'مبارز'}`
          : 'انتهى وقت المبارزة!';

      const rewards = [90, 65, 45, 30, 20];
      st.drawOrder.forEach((pid, idx) => {
        const gain = rewards[idx] ?? 20;
        st.scoresThisGame[pid] = (st.scoresThisGame[pid] ?? 0) + gain;
      });

      for (const p of room.players) {
        scoresThisGame[p.id] = st.scoresThisGame[p.id] ?? 0;
      }
      broadcastRoom(room);

      addRoomTimeout(room, () => {
        if (subRound < totalSubRounds) {
          runSubRound(subRound + 1);
        } else {
          const summary: RoundSummaryEntry[] = room.players.map((p) => {
            const rawPts = scoresThisGame[p.id] ?? 0;
            return {
              playerId: p.id,
              delta: Math.max(0, rawPts),
              reason: `نقاط المبارزة السريعة: ${rawPts} نقطة`,
            };
          });
          concludeRound(room, summary);
        }
      }, 1750);
    };

    const iv = addRoomInterval(room, () => {
      const st = room.miniGame;
      if (!st || st.type !== 'duel') return;
      st.timeLeftMs = Math.max(0, endAt - Date.now());
      const allDone = room.players.every(
        (p) => st.drawOrder.includes(p.id) || st.falseStarts[p.id]
      );
      if (!room.duelSubRoundResolved && (st.timeLeftMs <= 0 || allDone)) {
        clearInterval(iv);
        room.intervals.delete(iv);
        resolveSubRound();
        return;
      }
      broadcastRoom(room);
    }, 120);
  };

  runSubRound(1);
}

function handleDuelFire(room: RoomInternal, playerId: string): void {
  const st = room.miniGame;
  if (!st || st.type !== 'duel' || room.duelSubRoundResolved) return;
  if (st.falseStarts[playerId] || st.drawOrder.includes(playerId)) return;

  if (st.phase === 'WAIT' || st.phase === 'FAKE') {
    st.falseStarts[playerId] = true;
    st.scoresThisGame[playerId] = (st.scoresThisGame[playerId] ?? 0) - 25;
    broadcastRoom(room);
    return;
  }

  if (st.phase === 'DRAW') {
    st.drawOrder.push(playerId);
    st.reactionTimesMs[playerId] = room.duelDrawAt
      ? Math.max(40, Date.now() - room.duelDrawAt)
      : 100;
    broadcastRoom(room);
  }
}

// ============================================================================
// MINI-GAME 16: AL-RAQSA AL-MUTAZAMINA (SYNCHRONIZED DANCE IMPOSTOR)
// ============================================================================
const DANCE_DIRS: DanceDirection[] = ['UP', 'DOWN', 'LEFT', 'RIGHT'];

function startDanceGame(room: RoomInternal): void {
  const totalTurns = room.players.length;
  const scoresThisGame: Record<string, number> = {};
  for (const p of room.players) scoresThisGame[p.id] = 0;

  const runTurn = (turnIndex: number) => {
    clearRoomAsync(room);
    room.moveInputs = {};
    room.danceTurnEnding = false;

    const dj = room.players[turnIndex % room.players.length];
    const turnDuration = 16000;
    const turnEndAt = Date.now() + turnDuration;
    room.phaseEndsAt = turnEndAt;

    const dancers: DancePerson[] = [];
    for (let i = 0; i < 18; i++) {
      dancers.push({
        id: `npc_dance_${i}`,
        isNpc: true,
        playerId: null,
        x: 90 + Math.random() * 620,
        y: 85 + Math.random() * 315,
        variant: i % 5,
        pose: 'IDLE',
        stumbledUntil: 0,
        eliminated: false,
      });
    }

    for (const p of room.players) {
      if (p.id === dj.id) continue;
      dancers.push({
        id: `pl_dance_${p.id}`,
        isNpc: false,
        playerId: p.id,
        x: 130 + Math.random() * 540,
        y: 100 + Math.random() * 280,
        variant: Math.floor(Math.random() * 5),
        pose: 'IDLE',
        stumbledUntil: 0,
        eliminated: false,
      });
    }

    const shuffledDancers = shuffle(dancers);

    const npcTargets = new Map<string, { tx: number; ty: number; nextAt: number }>();
    const npcPoseReadyAt = new Map<string, number>();
    const playerSteppedBeat = new Map<string, number>();

    for (const d of shuffledDancers) {
      if (d.isNpc) {
        npcTargets.set(d.id, { tx: d.x, ty: d.y, nextAt: Date.now() + 800 + Math.random() * 2200 });
      }
    }

    const firstDir = DANCE_DIRS[Math.floor(Math.random() * DANCE_DIRS.length)];
    const state: DanceState = {
      type: 'dance',
      turnIndex,
      totalTurns,
      djId: dj.id,
      attemptsLeft: 5,
      aimX: 400,
      aimY: 240,
      beatId: 1,
      beatDir: firstDir,
      beatActive: true,
      beatExpiresAt: Date.now() + 1700,
      lastCatch: null,
      dancers: shuffledDancers,
      scoresThisGame: { ...scoresThisGame },
      timeLeftMs: turnDuration,
    };
    room.miniGame = state;
    broadcastRoom(room);

    // Trigger NPC reactions to initial beat
    for (const d of shuffledDancers) {
      if (d.isNpc) npcPoseReadyAt.set(d.id, Date.now() + 110 + Math.random() * 260);
    }

    let nextBeatAt = Date.now() + 2250;
    let botDjScanAt = Date.now() + 1900;
    let turnEndScheduled = false;

    const iv = addRoomInterval(room, () => {
      const st = room.miniGame;
      if (!st || st.type !== 'dance') return;
      const now = Date.now();
      if (!turnEndScheduled) {
        st.timeLeftMs = Math.max(0, turnEndAt - now);
      }

      // Beat expiry check: any real player who failed to match beatId stumbles!
      if (st.beatActive && now >= st.beatExpiresAt) {
        st.beatActive = false;
        for (const d of st.dancers) {
          if (d.eliminated || d.isNpc || !d.playerId) continue;
          if (playerSteppedBeat.get(d.playerId) !== st.beatId) {
            d.stumbledUntil = now + 1350;
            d.pose = 'IDLE';
          }
        }
      }

      // Spawn next beat
      if (!turnEndScheduled && now >= nextBeatAt && st.timeLeftMs > 1600) {
        st.beatId += 1;
        st.beatDir = DANCE_DIRS[Math.floor(Math.random() * DANCE_DIRS.length)];
        st.beatActive = true;
        st.beatExpiresAt = now + 1550;
        nextBeatAt = now + 2200;

        for (const d of st.dancers) {
          if (d.eliminated) continue;
          d.pose = 'IDLE';
          if (d.isNpc) {
            npcPoseReadyAt.set(d.id, now + 90 + Math.random() * 240);
          } else if (d.playerId) {
            const pl = room.players.find((p) => p.id === d.playerId);
            if (pl?.isBot) {
              const botDelay = 250 + Math.random() * 550;
              const wrongChance = Math.random() < 0.14;
              const chosenDir = wrongChance
                ? DANCE_DIRS[(DANCE_DIRS.indexOf(st.beatDir) + 1) % DANCE_DIRS.length]
                : st.beatDir;
              const beatCapture = st.beatId;
              addRoomTimeout(room, () => {
                const cur = room.miniGame;
                if (!cur || cur.type !== 'dance' || cur.beatId !== beatCapture) return;
                handleDanceStep(room, pl.id, chosenDir, playerSteppedBeat);
              }, botDelay);
            }
          }
        }
      }

      // Update dancers movement & NPC poses
      for (const d of st.dancers) {
        if (d.eliminated) continue;

        if (d.isNpc) {
          if (st.beatActive) {
            const readyAt = npcPoseReadyAt.get(d.id) ?? Infinity;
            if (now >= readyAt) d.pose = st.beatDir;
          }
          const tgt = npcTargets.get(d.id);
          if (tgt) {
            if (now >= tgt.nextAt) {
              tgt.tx = 80 + Math.random() * 640;
              tgt.ty = 80 + Math.random() * 320;
              tgt.nextAt = now + 1800 + Math.random() * 2500;
            }
            const dist = Math.hypot(tgt.tx - d.x, tgt.ty - d.y);
            if (dist > 6) {
              d.x += ((tgt.tx - d.x) / dist) * 1.15;
              d.y += ((tgt.ty - d.y) / dist) * 1.15;
            }
          }
        } else if (d.playerId) {
          const pl = room.players.find((p) => p.id === d.playerId);
          if (pl?.isBot) {
            if (Math.random() < 0.04) {
              d.x = Math.max(60, Math.min(740, d.x + (Math.random() - 0.5) * 14));
              d.y = Math.max(70, Math.min(410, d.y + (Math.random() - 0.5) * 14));
            }
          } else {
            const inp = room.moveInputs[d.playerId];
            if (inp) {
              d.x = Math.max(60, Math.min(740, d.x + inp.dx * 1.8));
              d.y = Math.max(70, Math.min(410, d.y + inp.dy * 1.8));
            }
          }
        }
      }

      // Bot DJ AI
      if (dj.isBot && !turnEndScheduled && !room.danceTurnEnding && st.attemptsLeft > 0 && now >= botDjScanAt) {
        const stumbling = st.dancers.find((d) => !d.eliminated && now < d.stumbledUntil);
        const target =
          stumbling ??
          st.dancers.filter((d) => !d.eliminated)[
            Math.floor(Math.random() * st.dancers.filter((d) => !d.eliminated).length)
          ];
        if (target) {
          st.aimX = target.x;
          st.aimY = target.y;
          handleDanceCatch(room, dj.id, target.x, target.y);
        }
        botDjScanAt = now + 2000 + Math.random() * 1400;
      }

      const anyPlayerLeft = st.dancers.some((d) => !d.isNpc && !d.eliminated);
      if (!turnEndScheduled && (st.timeLeftMs <= 0 || !anyPlayerLeft || st.attemptsLeft <= 0)) {
        turnEndScheduled = true;
        room.danceTurnEnding = true;

        for (const d of st.dancers) {
          if (!d.isNpc && !d.eliminated && d.playerId) {
            st.scoresThisGame[d.playerId] = (st.scoresThisGame[d.playerId] ?? 0) + 30;
          }
        }
        for (const p of room.players) {
          scoresThisGame[p.id] = st.scoresThisGame[p.id] ?? 0;
        }
        broadcastRoom(room);

        addRoomTimeout(room, () => {
          clearInterval(iv);
          room.intervals.delete(iv);
          if (turnIndex + 1 < totalTurns) {
            runTurn(turnIndex + 1);
          } else {
            const summary: RoundSummaryEntry[] = room.players.map((p) => {
              const rawPts = scoresThisGame[p.id] ?? 0;
              return {
                playerId: p.id,
                delta: Math.max(0, rawPts),
                reason: `نقاط الرقص والتمويه: ${rawPts} نقطة`,
              };
            });
            concludeRound(room, summary);
          }
        }, 1250);
        return;
      }

      broadcastRoom(room, true);
    }, 55);

    danceBeatStepsMap.set(room.code, playerSteppedBeat);
  };

  runTurn(0);
}

const danceBeatStepsMap = new Map<string, Map<string, number>>();

function handleDanceStep(
  room: RoomInternal,
  playerId: string,
  dir: DanceDirection,
  overrideMap?: Map<string, number>
): void {
  const st = room.miniGame;
  if (!st || st.type !== 'dance' || st.djId === playerId || room.danceTurnEnding) return;
  const dancer = st.dancers.find((d) => d.playerId === playerId && !d.eliminated);
  if (!dancer) return;
  const now = Date.now();
  const steppedMap = overrideMap ?? danceBeatStepsMap.get(room.code);
  if (!steppedMap) return;

  if (!st.beatActive || now > st.beatExpiresAt) {
    dancer.stumbledUntil = now + 900;
    dancer.pose = dir;
    return;
  }

  if (steppedMap.get(playerId) === st.beatId) return;
  steppedMap.set(playerId, st.beatId);

  if (dir === st.beatDir) {
    dancer.pose = dir;
    st.scoresThisGame[playerId] = (st.scoresThisGame[playerId] ?? 0) + 15;
  } else {
    dancer.pose = dir;
    dancer.stumbledUntil = now + 1350;
  }
  broadcastRoom(room);
}

function handleDanceCatch(room: RoomInternal, playerId: string, rawX: number, rawY: number): void {
  const st = room.miniGame;
  if (!st || st.type !== 'dance' || st.djId !== playerId || room.danceTurnEnding) return;
  if (st.attemptsLeft <= 0) return;

  const x = Math.max(30, Math.min(770, rawX));
  const y = Math.max(30, Math.min(450, rawY));
  st.aimX = x;
  st.aimY = y;
  st.attemptsLeft -= 1;
  room.danceCatchCounter += 1;

  let nearest: DancePerson | null = null;
  let minD = 38;
  for (const d of st.dancers) {
    if (d.eliminated) continue;
    const dist = Math.hypot(d.x - x, d.y - y);
    if (dist < minD) {
      minD = dist;
      nearest = d;
    }
  }

  if (nearest && !nearest.isNpc && nearest.playerId) {
    nearest.eliminated = true;
    st.scoresThisGame[st.djId] = (st.scoresThisGame[st.djId] ?? 0) + 55;
    st.scoresThisGame[nearest.playerId] = (st.scoresThisGame[nearest.playerId] ?? 0) - 10;
    const pl = room.players.find((p) => p.id === nearest.playerId);
    st.lastCatch = {
      x: nearest.x,
      y: nearest.y,
      outcome: 'PLAYER',
      targetName: pl?.name ?? 'راقص',
      catchId: room.danceCatchCounter,
    };
  } else if (nearest && nearest.isNpc) {
    nearest.eliminated = true;
    st.scoresThisGame[st.djId] = (st.scoresThisGame[st.djId] ?? 0) - 10;
    st.lastCatch = {
      x: nearest.x,
      y: nearest.y,
      outcome: 'NPC',
      targetName: null,
      catchId: room.danceCatchCounter,
    };
  } else {
    st.lastCatch = {
      x,
      y,
      outcome: 'MISS',
      targetName: null,
      catchId: room.danceCatchCounter,
    };
  }

  if (!st.dancers.some((d) => !d.isNpc && !d.eliminated) || st.attemptsLeft <= 0) {
    room.danceTurnEnding = true;
  }
  broadcastRoom(room);
}

// ============================================================================
// MINI-GAME 17: SABAQ AL-ARABAT (TOP-DOWN KART RACING WITH GADGET CRATES)
// ============================================================================
const KART_CHECKPOINTS = [
  { x: 130, y: 250 }, // 0: Left straight
  { x: 400, y: 92 },  // 1: Top straight
  { x: 670, y: 250 }, // 2: Right straight
  { x: 400, y: 408 }, // 3: Bottom finish line
];

function startKartGame(room: RoomInternal): void {
  const duration = 24000;
  const endAt = Date.now() + duration;
  room.phaseEndsAt = endAt;

  const scores: Record<string, number> = {};
  const karts: KartPlayer[] = room.players.map((p, idx) => {
    scores[p.id] = 0;
    return {
      playerId: p.id,
      x: 340 - (idx % 3) * 38,
      y: 382 + Math.floor(idx / 3) * 34,
      vx: 0,
      vy: 0,
      angle: Math.PI, // Heading left -> top -> right -> bottom clockwise
      nextCheckpoint: 0,
      laps: 0,
      heldItem: null,
      turboUntil: 0,
      spunOutUntil: 0,
    };
  });

  const crateSpots = [
    { id: 1, x: 135, y: 155 },
    { id: 2, x: 665, y: 155 },
    { id: 3, x: 665, y: 345 },
    { id: 4, x: 135, y: 345 },
  ];
  const crates: KartCrate[] = crateSpots.map((s) => ({ ...s, active: true, respawnAt: 0 }));

  const coinSpots = [
    { id: 1, x: 250, y: 95 },
    { id: 2, x: 550, y: 95 },
    { id: 3, x: 685, y: 250 },
    { id: 4, x: 550, y: 405 },
    { id: 5, x: 250, y: 405 },
    { id: 6, x: 115, y: 250 },
  ];
  const coins: KartCoin[] = coinSpots.map((s) => ({ ...s, active: true, respawnAt: 0 }));

  const state: KartState = {
    type: 'kart',
    karts,
    crates,
    coins,
    oilSlicks: [],
    lastShock: null,
    scores,
    timeLeftMs: duration,
  };
  room.miniGame = state;
  broadcastRoom(room);

  const itemsPool: KartItemType[] = ['TURBO', 'OIL', 'SHOCK'];

  addRoomInterval(room, () => {
    const st = room.miniGame;
    if (!st || st.type !== 'kart') return;
    const now = Date.now();
    st.timeLeftMs = Math.max(0, endAt - now);

    // Respawn crates & coins, prune expired oil slicks
    for (const c of st.crates) {
      if (!c.active && now >= c.respawnAt) c.active = true;
    }
    for (const cn of st.coins) {
      if (!cn.active && now >= cn.respawnAt) cn.active = true;
    }
    st.oilSlicks = st.oilSlicks.filter((o) => now < o.expiresAt);

    for (const k of st.karts) {
      const pl = room.players.find((p) => p.id === k.playerId);
      const spun = now < k.spunOutUntil;
      const turbo = now < k.turboUntil;

      let dx = 0;
      let dy = 0;
      if (!spun) {
        if (pl?.isBot) {
          const cp = KART_CHECKPOINTS[k.nextCheckpoint];
          const d = Math.hypot(cp.x - k.x, cp.y - k.y) || 1;
          dx = (cp.x - k.x) / d;
          dy = (cp.y - k.y) / d;

          if (k.heldItem) {
            if (k.heldItem === 'TURBO' || k.heldItem === 'OIL') {
              handleKartUseItem(room, k.playerId);
            } else if (k.heldItem === 'SHOCK') {
              const rivalClose = st.karts.some(
                (o) => o.playerId !== k.playerId && Math.hypot(o.x - k.x, o.y - k.y) < 105
              );
              if (rivalClose) handleKartUseItem(room, k.playerId);
            }
          }
        } else {
          const inp = room.moveInputs[k.playerId];
          if (inp) {
            dx = inp.dx;
            dy = inp.dy;
          }
        }
      }

      const accel = turbo ? 1.85 : 1.15;
      const maxSpeed = turbo ? 9.4 : 6.4;
      k.vx = (k.vx + dx * accel) * (spun ? 0.92 : 0.88);
      k.vy = (k.vy + dy * accel) * (spun ? 0.92 : 0.88);
      const spd = Math.hypot(k.vx, k.vy);
      if (spd > maxSpeed) {
        k.vx = (k.vx / spd) * maxSpeed;
        k.vy = (k.vy / spd) * maxSpeed;
      }
      if (spd > 0.3 && !spun) {
        k.angle = Math.atan2(k.vy, k.vx);
      }

      k.x += k.vx;
      k.y += k.vy;

      // Outer arena wall clamp
      if (k.x < 64) { k.x = 64; k.vx = Math.abs(k.vx) * 0.5; }
      if (k.x > 736) { k.x = 736; k.vx = -Math.abs(k.vx) * 0.5; }
      if (k.y < 58) { k.y = 58; k.vy = Math.abs(k.vy) * 0.5; }
      if (k.y > 442) { k.y = 442; k.vy = -Math.abs(k.vy) * 0.5; }

      // Inner central island barrier (220..580, 175..325)
      const ixMin = 205;
      const ixMax = 595;
      const iyMin = 165;
      const iyMax = 335;
      if (k.x > ixMin && k.x < ixMax && k.y > iyMin && k.y < iyMax) {
        const dLeft = Math.abs(k.x - ixMin);
        const dRight = Math.abs(ixMax - k.x);
        const dTop = Math.abs(k.y - iyMin);
        const dBot = Math.abs(iyMax - k.y);
        const minPen = Math.min(dLeft, dRight, dTop, dBot);
        if (minPen === dLeft) { k.x = ixMin; k.vx = -Math.abs(k.vx) * 0.5; }
        else if (minPen === dRight) { k.x = ixMax; k.vx = Math.abs(k.vx) * 0.5; }
        else if (minPen === dTop) { k.y = iyMin; k.vy = -Math.abs(k.vy) * 0.5; }
        else { k.y = iyMax; k.vy = Math.abs(k.vy) * 0.5; }
      }

      // Checkpoints & laps
      const cp = KART_CHECKPOINTS[k.nextCheckpoint];
      if (Math.hypot(k.x - cp.x, k.y - cp.y) < 78) {
        st.scores[k.playerId] = (st.scores[k.playerId] ?? 0) + 25;
        if (k.nextCheckpoint === 3) {
          k.laps += 1;
          st.scores[k.playerId] = (st.scores[k.playerId] ?? 0) + 35;
        }
        k.nextCheckpoint = (k.nextCheckpoint + 1) % KART_CHECKPOINTS.length;
      }

      // Mystery crates
      if (!k.heldItem) {
        for (const c of st.crates) {
          if (c.active && Math.hypot(k.x - c.x, k.y - c.y) < 32) {
            c.active = false;
            c.respawnAt = now + 4000;
            k.heldItem = itemsPool[Math.floor(Math.random() * itemsPool.length)];
            break;
          }
        }
      }

      // Coins
      for (const cn of st.coins) {
        if (cn.active && Math.hypot(k.x - cn.x, k.y - cn.y) < 28) {
          cn.active = false;
          cn.respawnAt = now + 3500;
          st.scores[k.playerId] = (st.scores[k.playerId] ?? 0) + 15;
        }
      }

      // Oil slick hazard
      if (!spun) {
        for (const oil of st.oilSlicks) {
          if (oil.ownerId !== k.playerId && Math.hypot(k.x - oil.x, k.y - oil.y) < 28) {
            k.spunOutUntil = now + 1150;
            oil.expiresAt = 0;
            break;
          }
        }
      }
    }

    // Kart-to-kart collisions
    for (let i = 0; i < st.karts.length; i++) {
      for (let j = i + 1; j < st.karts.length; j++) {
        const a = st.karts[i];
        const b = st.karts[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 1;
        if (d < 36) {
          const nx = dx / d;
          const ny = dy / d;
          const overlap = (36 - d) / 2;
          a.x -= nx * overlap;
          a.y -= ny * overlap;
          b.x += nx * overlap;
          b.y += ny * overlap;
          const pvx = nx * 3.2;
          const pvy = ny * 3.2;
          a.vx -= pvx;
          a.vy -= pvy;
          b.vx += pvx;
          b.vy += pvy;
        }
      }
    }

    if (st.timeLeftMs <= 0) {
      const summary: RoundSummaryEntry[] = room.players.map((p) => {
        const kp = st.karts.find((k) => k.playerId === p.id);
        const pts = st.scores[p.id] ?? 0;
        return {
          playerId: p.id,
          delta: Math.max(0, pts),
          reason: `أكمل ${kp?.laps ?? 0} لفات (${pts} نقطة)`,
        };
      });
      concludeRound(room, summary);
      return;
    }

    broadcastRoom(room, true);
  }, 50);
}

function handleKartUseItem(room: RoomInternal, playerId: string): void {
  const st = room.miniGame;
  if (!st || st.type !== 'kart') return;
  const k = st.karts.find((x) => x.playerId === playerId);
  if (!k || !k.heldItem) return;
  const now = Date.now();
  if (now < k.spunOutUntil) return;

  const item = k.heldItem;
  k.heldItem = null;

  if (item === 'TURBO') {
    k.turboUntil = now + 2000;
    k.vx += Math.cos(k.angle) * 4.5;
    k.vy += Math.sin(k.angle) * 4.5;
  } else if (item === 'OIL') {
    st.oilSlicks.push({
      id: Date.now() + Math.random(),
      x: k.x - Math.cos(k.angle) * 28,
      y: k.y - Math.sin(k.angle) * 28,
      ownerId: k.playerId,
      expiresAt: now + 6500,
    });
  } else if (item === 'SHOCK') {
    room.kartShockCounter += 1;
    st.lastShock = { x: k.x, y: k.y, shockId: room.kartShockCounter };
    for (const other of st.karts) {
      if (other.playerId === k.playerId) continue;
      const d = Math.hypot(other.x - k.x, other.y - k.y);
      if (d < 120) {
        const nx = (other.x - k.x) / (d || 1);
        const ny = (other.y - k.y) / (d || 1);
        other.vx = nx * 8.5;
        other.vy = ny * 8.5;
        other.spunOutUntil = now + 900;
        st.scores[k.playerId] = (st.scores[k.playerId] ?? 0) + 15;
      }
    }
  }
  broadcastRoom(room);
}

// ============================================================================
// MINI-GAME 18: AL-MAZAD AL-SIRRI (SECRET BLIND AUCTION)
// ============================================================================
function buildAuctionVault(subRound: number): AuctionVault {
  const templates: AuctionVault[] = [
    {
      title: 'خزنة السبائك الذهبية',
      clue: 'قيمة مضمونة: +110 نقاط صافية',
      isRisky: false,
      guaranteedOrMax: 110,
      actualValue: 110,
    },
    {
      title: 'صندوق الغامضين',
      clue: 'احتمال 75% كنز (+165) · 25% فخ (-40)',
      isRisky: true,
      guaranteedOrMax: 165,
      actualValue: Math.random() < 0.75 ? 165 : -40,
    },
    {
      title: 'حقيبة الألماس الملكي',
      clue: 'قيمة مضمونة: +135 نقطة',
      isRisky: false,
      guaranteedOrMax: 135,
      actualValue: 135,
    },
    {
      title: 'الخزنة الأسطورية المقفلة',
      clue: 'احتمال 70% جائزة كبرى (+190) · 30% قنبلة (-50)',
      isRisky: true,
      guaranteedOrMax: 190,
      actualValue: Math.random() < 0.7 ? 190 : -50,
    },
  ];
  return templates[(subRound - 1) % templates.length];
}

function startAuctionGame(room: RoomInternal): void {
  const totalSubRounds = 4;
  const scoresThisGame: Record<string, number> = {};
  for (const p of room.players) scoresThisGame[p.id] = 40;

  const runSubRound = (subRound: number) => {
    clearRoomAsync(room);
    const vault = buildAuctionVault(subRound);
    const bidDuration = 8000;
    const endAt = Date.now() + bidDuration;
    room.phaseEndsAt = endAt;

    const bids: Record<string, number | null> = {};
    const hasBid: Record<string, boolean> = {};
    for (const p of room.players) {
      bids[p.id] = null;
      hasBid[p.id] = false;
    }

    const state: AuctionState = {
      type: 'auction',
      subRound,
      totalSubRounds,
      vault,
      bids,
      hasBid,
      revealed: false,
      winnerIds: [],
      scoresThisGame: { ...scoresThisGame },
      timeLeftMs: bidDuration,
    };
    room.miniGame = state;
    broadcastRoom(room);

    // Bot strategic blind bids
    const bidOptions = [0, 15, 30, 50, 75];
    for (const p of room.players) {
      if (p.isBot) {
        addRoomTimeout(room, () => {
          const st = room.miniGame;
          if (!st || st.type !== 'auction' || st.revealed) return;
          const expected = st.vault.isRisky ? st.vault.guaranteedOrMax * 0.65 : st.vault.guaranteedOrMax;
          const affordable = bidOptions.filter((b) => b <= expected * 0.65);
          const pick = affordable[Math.floor(Math.random() * affordable.length)] ?? 15;
          st.bids[p.id] = pick;
          st.hasBid[p.id] = true;
          broadcastRoom(room);
        }, 1200 + Math.floor(Math.random() * 2600));
      }
    }

    const revealAuction = () => {
      const st = room.miniGame;
      if (!st || st.type !== 'auction' || st.revealed) return;
      st.revealed = true;

      for (const p of room.players) {
        if (st.bids[p.id] === null) {
          st.bids[p.id] = 0;
          st.hasBid[p.id] = true;
        }
      }

      const maxBid = Math.max(...room.players.map((p) => st.bids[p.id] ?? 0));
      if (maxBid > 0) {
        const winners = room.players.filter((p) => (st.bids[p.id] ?? 0) === maxBid).map((p) => p.id);
        st.winnerIds = winners;
        const share = Math.round(st.vault.actualValue / winners.length);
        for (const wid of winners) {
          const net = share - maxBid;
          st.scoresThisGame[wid] = (st.scoresThisGame[wid] ?? 0) + net;
        }
      }

      for (const p of room.players) {
        scoresThisGame[p.id] = st.scoresThisGame[p.id] ?? 0;
      }
      broadcastRoom(room);

      addRoomTimeout(room, () => {
        if (subRound < totalSubRounds) {
          runSubRound(subRound + 1);
        } else {
          const summary: RoundSummaryEntry[] = room.players.map((p) => {
            const rawPts = scoresThisGame[p.id] ?? 0;
            return {
              playerId: p.id,
              delta: Math.max(0, rawPts),
              reason: `رصيد المزاد النهائي: ${rawPts} نقطة`,
            };
          });
          concludeRound(room, summary);
        }
      }, 2800);
    };

    const iv = addRoomInterval(room, () => {
      const st = room.miniGame;
      if (!st || st.type !== 'auction' || st.revealed) return;
      st.timeLeftMs = Math.max(0, endAt - Date.now());
      const everyoneBid = room.players.every((p) => st.hasBid[p.id]);
      if (st.timeLeftMs <= 0 || everyoneBid) {
        clearInterval(iv);
        room.intervals.delete(iv);
        revealAuction();
        return;
      }
      broadcastRoom(room);
    }, 200);
  };

  runSubRound(1);
}

// ============================================================================
// WEBSOCKET MESSAGE HANDLER
// ============================================================================
function handleClientMessage(ws: WebSocket, raw: string): void {
  let msg: ClientMessage;
  try {
    msg = JSON.parse(raw) as ClientMessage;
  } catch {
    sendMsg(ws, { type: 'room:error', message: 'رسالة غير صالحة.' });
    return;
  }

  if (msg.type === 'room:create') {
    const name = msg.playerName.trim().slice(0, 16) || 'لاعب 1';
    const code = generateRoomCode();
    const player: ServerPlayer = {
      id: randomId(8),
      name,
      color: PLAYER_COLORS[0],
      avatar: msg.avatar || 'gear',
      isHost: true,
      isBot: false,
      connected: true,
      score: 0,
      roundScore: 0,
      wins: 0,
      stats: createEmptyStats(),
      sessionToken: msg.sessionToken || randomId(16),
      ws,
    };

    const room: RoomInternal = {
      code,
      phase: 'LOBBY',
      players: [player],
      totalRounds: 6,
      currentRound: 0,
      selectedGames: [...ALL_GAMES],
      gameQueue: [],
      currentGameId: null,
      phaseEndsAt: null,
      miniGame: null,
      lastRoundSummary: null,
      awards: null,
      timers: new Set(),
      intervals: new Set(),
      cleanupTimer: null,
      scannerMoving: {},
      bombEndAt: 0,
      chronoStartAt: 0,
      reflexSignalCounter: 0,
      reflexRoundResolved: false,
      reflexTargetShownAt: null,
      memoryWaveScores: {},
      readyPlayers: new Set(),
      introLaunching: false,
      moveInputs: {},
      fishingCastCounter: 0,
      fishingTurnEnding: false,
      crowdShotCounter: 0,
      crowdTurnEnding: false,
      sniperShotCounter: 0,
      sniperTurnEnding: false,
      lanternTurnEnding: false,
      museumScanCounter: 0,
      museumTurnEnding: false,
      duelSubRoundResolved: false,
      duelDrawAt: null,
      danceCatchCounter: 0,
      danceTurnEnding: false,
      kartShockCounter: 0,
    };

    rooms.set(code, room);
    socketToRoom.set(ws, { code, playerId: player.id });
    broadcastRoom(room);
    return;
  }

  if (msg.type === 'room:join') {
    const code = msg.code.trim().toUpperCase();
    const room = rooms.get(code);
    if (!room) {
      sendMsg(ws, { type: 'room:error', message: `لم يتم العثور على غرفة بالرمز « ${code} ».` });
      return;
    }

    // Rejoin existing session if token matches
    const existing = room.players.find((p) => p.sessionToken === msg.sessionToken && !p.isBot);
    if (existing) {
      existing.ws = ws;
      existing.connected = true;
      if (msg.playerName.trim()) existing.name = msg.playerName.trim().slice(0, 16);
      if (msg.avatar) existing.avatar = msg.avatar;
      socketToRoom.set(ws, { code, playerId: existing.id });
      scheduleCleanupIfEmpty(room);
      broadcastRoom(room);
      return;
    }

    if (room.phase !== 'LOBBY') {
      sendMsg(ws, { type: 'room:error', message: 'بدأت اللعبة بالفعل في هذه الغرفة.' });
      return;
    }

    if (room.players.length >= MAX_PLAYERS) {
      sendMsg(ws, { type: 'room:error', message: 'هذه الغرفة ممتلئة (الحد الأقصى 5 لاعبين).' });
      return;
    }

    const name = msg.playerName.trim().slice(0, 16) || `لاعب ${room.players.length + 1}`;
    const player: ServerPlayer = {
      id: randomId(8),
      name,
      color: nextAvailableColor(room),
      avatar: msg.avatar || AVATARS[room.players.length % AVATARS.length],
      isHost: false,
      isBot: false,
      connected: true,
      score: 0,
      roundScore: 0,
      wins: 0,
      stats: createEmptyStats(),
      sessionToken: msg.sessionToken || randomId(16),
      ws,
    };

    room.players.push(player);
    socketToRoom.set(ws, { code, playerId: player.id });
    scheduleCleanupIfEmpty(room);
    broadcastRoom(room);
    return;
  }

  if (msg.type === 'room:reconnect') {
    const code = msg.code.trim().toUpperCase();
    const room = rooms.get(code);
    if (!room) {
      sendMsg(ws, { type: 'room:left' });
      return;
    }
    const existing = room.players.find((p) => p.sessionToken === msg.sessionToken && !p.isBot);
    if (!existing) {
      sendMsg(ws, { type: 'room:left' });
      return;
    }
    existing.ws = ws;
    existing.connected = true;
    socketToRoom.set(ws, { code, playerId: existing.id });
    scheduleCleanupIfEmpty(room);
    broadcastRoom(room);
    return;
  }

  const ref = socketToRoom.get(ws);
  if (!ref) return;
  const room = rooms.get(ref.code);
  if (!room) return;
  const player = room.players.find((p) => p.id === ref.playerId);
  if (!player) return;

  switch (msg.type) {
    case 'room:leave': {
      socketToRoom.delete(ws);
      room.players = room.players.filter((p) => p.id !== player.id);
      if (player.isHost) {
        const nextHost = room.players.find((p) => !p.isBot);
        if (nextHost) nextHost.isHost = true;
      }
      sendMsg(ws, { type: 'room:left' });
      if (!room.players.some((p) => !p.isBot)) {
        clearRoomAsync(room);
        rooms.delete(room.code);
      } else {
        broadcastRoom(room);
      }
      return;
    }

    case 'room:updateSettings': {
      if (!player.isHost || room.phase !== 'LOBBY') return;
      if (msg.totalRounds && [4, 6, 8, 10].includes(msg.totalRounds)) {
        room.totalRounds = msg.totalRounds;
      }
      if (msg.selectedGames && msg.selectedGames.length > 0) {
        room.selectedGames = msg.selectedGames.filter((g) => ALL_GAMES.includes(g));
        if (room.selectedGames.length === 0) room.selectedGames = [...ALL_GAMES];
      }
      broadcastRoom(room);
      return;
    }

    case 'room:addBot': {
      if (!player.isHost || room.phase !== 'LOBBY') return;
      if (room.players.length >= MAX_PLAYERS) return;
      const usedNames = new Set(room.players.map((p) => p.name));
      const botName = BOT_NAMES.find((n) => !usedNames.has(n)) ?? `روبوت ${room.players.length + 1}`;
      const bot: ServerPlayer = {
        id: `bot_${randomId(6)}`,
        name: botName,
        color: nextAvailableColor(room),
        avatar: AVATARS[room.players.length % AVATARS.length],
        isHost: false,
        isBot: true,
        connected: true,
        score: 0,
        roundScore: 0,
        wins: 0,
        stats: createEmptyStats(),
        sessionToken: '',
        ws: null,
      };
      room.players.push(bot);
      broadcastRoom(room);
      return;
    }

    case 'room:removeBot': {
      if (!player.isHost || room.phase !== 'LOBBY') return;
      room.players = room.players.filter((p) => !(p.id === msg.botId && p.isBot));
      broadcastRoom(room);
      return;
    }

    case 'room:start': {
      if (!player.isHost || room.phase !== 'LOBBY') return;
      if (room.players.length < MIN_PLAYERS) {
        sendMsg(ws, { type: 'room:error', message: 'تحتاج إلى لاعبين اثنين على الأقل (أو روبوت واحد) لبدء اللعب.' });
        return;
      }
      for (const p of room.players) {
        p.score = 0;
        p.roundScore = 0;
        p.wins = 0;
        p.stats = createEmptyStats();
      }
      room.currentRound = 0;
      room.awards = null;
      room.gameQueue = buildQueue(room.selectedGames, room.totalRounds);
      startNextRound(room);
      return;
    }

    case 'room:restart': {
      if (!player.isHost) return;
      clearRoomAsync(room);
      room.phase = 'LOBBY';
      room.currentRound = 0;
      room.currentGameId = null;
      room.miniGame = null;
      room.phaseEndsAt = null;
      room.lastRoundSummary = null;
      room.awards = null;
      for (const p of room.players) {
        p.score = 0;
        p.roundScore = 0;
        p.wins = 0;
        p.stats = createEmptyStats();
      }
      broadcastRoom(room);
      return;
    }

    case 'room:forceStartRound': {
      if (!player.isHost || room.phase !== 'INTRO' || !room.currentGameId || room.introLaunching) return;
      room.introLaunching = true;
      const gameToLaunch = room.currentGameId;
      room.phaseEndsAt = Date.now() + 800;
      broadcastRoom(room);
      addRoomTimeout(room, () => {
        launchMiniGame(room, gameToLaunch);
      }, 800);
      return;
    }

    case 'game:ready': {
      if (room.phase !== 'INTRO' || room.introLaunching) return;
      if (msg.ready) {
        room.readyPlayers.add(player.id);
      } else {
        room.readyPlayers.delete(player.id);
      }
      broadcastRoom(room);
      checkAllReadyAndLaunch(room);
      return;
    }

    case 'room:reaction': {
      const allowed = ['🔥', '😂', '😱', '👏', '💥', '👑'];
      if (!allowed.includes(msg.emoji)) return;
      const reaction = {
        id: randomId(8),
        playerId: player.id,
        playerName: player.name,
        emoji: msg.emoji,
        timestamp: Date.now(),
      };
      for (const p of room.players) {
        if (!p.isBot && p.ws) {
          sendMsg(p.ws, { type: 'room:reaction', reaction });
        }
      }
      return;
    }

    case 'game:bombSymbol': {
      const st = room.miniGame;
      if (!st || st.type !== 'bomb' || st.explodedPlayerId) return;
      if (st.holderId !== player.id) return;
      const now = Date.now();
      if (now < (st.jammedUntilByPlayer[player.id] ?? 0)) return;
      const prog = st.progressByPlayer[player.id] ?? 0;
      if (prog >= 3) return;
      if (msg.symbol === st.targetCode[prog]) {
        st.progressByPlayer[player.id] = prog + 1;
        if (prog + 1 >= 3) {
          st.codeExpiresAt = now + 2500;
        }
      } else {
        st.progressByPlayer[player.id] = 0;
        st.jammedUntilByPlayer[player.id] = now + 750;
      }
      broadcastRoom(room);
      return;
    }

    case 'game:bombPass': {
      passBomb(room, player.id, msg.targetPlayerId);
      return;
    }

    case 'game:scannerMove': {
      if (room.miniGame?.type !== 'scanner') return;
      room.scannerMoving[player.id] = Boolean(msg.active);
      return;
    }

    case 'game:chronoStop': {
      const st = room.miniGame;
      if (!st || st.type !== 'chrono' || st.revealed) return;
      if (st.hasStopped[player.id]) return;
      const elapsed = Date.now() - room.chronoStartAt;
      if (elapsed < 400) return;
      st.stoppedAt[player.id] = elapsed;
      st.hasStopped[player.id] = true;
      broadcastRoom(room);
      return;
    }

    case 'game:chestPick': {
      const st = room.miniGame;
      if (!st || st.type !== 'chests' || st.revealed) return;
      if (!st.chests.some((c) => c.id === msg.chestId)) return;
      st.picks[player.id] = msg.chestId;
      st.hasPicked[player.id] = true;
      broadcastRoom(room);
      return;
    }

    case 'game:memoryPress': {
      const st = room.miniGame;
      if (!st || st.type !== 'memory' || st.phase !== 'INPUT') return;
      if (st.eliminated[player.id] || st.completedWave[player.id]) return;
      const prog = st.playerProgress[player.id] ?? 0;
      if (msg.padIndex === st.sequence[prog]) {
        st.playerProgress[player.id] = prog + 1;
        if (prog + 1 >= st.sequence.length) {
          st.completedWave[player.id] = true;
          room.memoryWaveScores[player.id] = (room.memoryWaveScores[player.id] ?? 0) + 40;
          player.stats.memoryWaves += 1;
        }
      } else {
        st.eliminated[player.id] = true;
      }
      broadcastRoom(room);
      return;
    }

    case 'game:reflexTrigger': {
      const st = room.miniGame;
      if (!st || st.type !== 'reflex' || room.reflexRoundResolved) return;
      if (st.currentSignal?.isTarget) {
        if (!st.hitsThisRound.includes(player.id)) {
          st.hitsThisRound.push(player.id);
          st.hitTimesMs[player.id] = room.reflexTargetShownAt
            ? Math.max(10, Date.now() - room.reflexTargetShownAt)
            : 0;
          player.stats.reflexHits += 1;
          broadcastRoom(room);
        }
      } else {
        st.penaltiesThisRound[player.id] = (st.penaltiesThisRound[player.id] ?? 0) + 1;
        broadcastRoom(room);
      }
      return;
    }

    case 'game:moveInput': {
      const len = Math.hypot(msg.dx, msg.dy);
      if (len > 1) {
        room.moveInputs[player.id] = { dx: msg.dx / len, dy: msg.dy / len };
      } else {
        room.moveInputs[player.id] = { dx: msg.dx, dy: msg.dy };
      }
      return;
    }

    case 'game:npcAction': {
      applyNpcAction(room, player.id, msg.action);
      return;
    }

    case 'game:npcAttack': {
      handleNpcAttack(room, player.id);
      return;
    }

    case 'game:fishingAim': {
      const st = room.miniGame;
      if (!st || st.type !== 'fishing' || st.fisherId !== player.id) return;
      st.aimX = Math.max(40, Math.min(760, msg.x));
      st.aimY = Math.max(40, Math.min(440, msg.y));
      return;
    }

    case 'game:fishingCast': {
      handleFishingCast(room, player.id, msg.x, msg.y);
      return;
    }

    case 'game:crowdAim': {
      const st = room.miniGame;
      if (!st || st.type !== 'crowd' || st.sniperId !== player.id) return;
      st.aimX = Math.max(CROWD_MIN_X, Math.min(CROWD_MAX_X, msg.x));
      st.aimY = Math.max(CROWD_MIN_Y, Math.min(CROWD_MAX_Y, msg.y));
      return;
    }

    case 'game:crowdShoot': {
      handleCrowdShoot(room, player.id, msg.x, msg.y);
      return;
    }

    case 'game:arenaDash': {
      if (room.miniGame?.type === 'sumo') {
        handleSumoDash(room, player.id);
      } else if (room.miniGame?.type === 'kitchen') {
        handleKitchenAction(room, player.id);
      }
      return;
    }

    case 'game:lanternAim': {
      const st = room.miniGame;
      if (!st || st.type !== 'lantern' || st.guardId !== player.id) return;
      st.guardAngle = msg.angle;
      return;
    }

    case 'game:lanternZap': {
      handleLanternZap(room, player.id);
      return;
    }

    case 'game:sniperAim': {
      const st = room.miniGame;
      if (!st || st.type !== 'sniper' || st.shooterId !== player.id) return;
      st.aimX = Math.max(20, Math.min(780, msg.x));
      st.aimY = Math.max(20, Math.min(460, msg.y));
      return;
    }

    case 'game:sniperShoot': {
      handleSniperShoot(room, player.id, msg.x, msg.y);
      return;
    }

    case 'game:sniperPeek': {
      const st = room.miniGame;
      if (!st || st.type !== 'sniper') return;
      const pk = st.peekers.find((x) => x.playerId === player.id);
      if (!pk || pk.eliminated || Date.now() < pk.movingUntil) return;
      pk.peeking = Boolean(msg.peeking);
      return;
    }

    case 'game:sniperMoveCover': {
      const st = room.miniGame;
      if (!st || st.type !== 'sniper') return;
      if (msg.coverIndex < 0 || msg.coverIndex >= SNIPER_COVERS.length) return;
      const pk = st.peekers.find((x) => x.playerId === player.id);
      if (!pk || pk.eliminated) return;
      const occupied = st.peekers.some((x) => x.playerId !== player.id && x.coverIndex === msg.coverIndex);
      if (occupied) return;
      pk.coverIndex = msg.coverIndex;
      pk.peeking = false;
      pk.movingUntil = Date.now() + 450;
      broadcastRoom(room);
      return;
    }

    case 'game:museumAim': {
      const st = room.miniGame;
      if (!st || st.type !== 'museum' || st.chiefId !== player.id) return;
      st.aimX = Math.max(25, Math.min(775, msg.x));
      st.aimY = Math.max(25, Math.min(455, msg.y));
      return;
    }

    case 'game:museumScan': {
      handleMuseumScan(room, player.id, msg.x, msg.y);
      return;
    }

    case 'game:duelFire': {
      handleDuelFire(room, player.id);
      return;
    }

    case 'game:danceStep': {
      handleDanceStep(room, player.id, msg.dir);
      return;
    }

    case 'game:danceAim': {
      const st = room.miniGame;
      if (!st || st.type !== 'dance' || st.djId !== player.id) return;
      st.aimX = Math.max(30, Math.min(770, msg.x));
      st.aimY = Math.max(30, Math.min(450, msg.y));
      return;
    }

    case 'game:danceCatch': {
      handleDanceCatch(room, player.id, msg.x, msg.y);
      return;
    }

    case 'game:kartUseItem': {
      handleKartUseItem(room, player.id);
      return;
    }

    case 'game:auctionBid': {
      const st = room.miniGame;
      if (!st || st.type !== 'auction' || st.revealed) return;
      const validBids = [0, 15, 30, 50, 75];
      if (!validBids.includes(msg.amount)) return;
      st.bids[player.id] = msg.amount;
      st.hasBid[player.id] = true;
      broadcastRoom(room);
      return;
    }
  }
}

async function bootstrap(): Promise<void> {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/room/:code', (req, res) => {
    const code = String(req.params.code || '').trim().toUpperCase();
    const room = rooms.get(code);
    if (!room) {
      res.json({ exists: false });
      return;
    }
    res.json({
      exists: true,
      playerCount: room.players.length,
      maxPlayers: MAX_PLAYERS,
      phase: room.phase,
    });
  });

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    ws.on('message', (data) => {
      handleClientMessage(ws, data.toString());
    });

    ws.on('close', () => {
      const ref = socketToRoom.get(ws);
      if (!ref) return;
      socketToRoom.delete(ws);
      const room = rooms.get(ref.code);
      if (!room) return;
      const player = room.players.find((p) => p.id === ref.playerId);
      if (player) {
        player.connected = false;
        player.ws = null;
        broadcastRoom(room);
        scheduleCleanupIfEmpty(room);
      }
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Party All Gangstars server listening on http://localhost:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Server startup failed:', err);
  process.exit(1);
});
