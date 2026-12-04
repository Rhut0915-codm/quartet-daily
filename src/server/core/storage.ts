import { redis } from '@devvit/web/server';
import { GAME_IDS, getPreviousDateKey } from '../../shared/daily';
import type {
  CommunityGameStats,
  CommunityStats,
  CompleteGameRequest,
  GameCompletion,
  GameId,
} from '../../shared/types';

type StreakRecord = {
  currentStreak: number;
  bestStreak: number;
  lastCompletedDate: string;
};

function dayMetaKey(dateKey: string): string {
  return `q:day:${dateKey}:meta`;
}

function dayPlayersKey(dateKey: string): string {
  return `q:day:${dateKey}:players`;
}

function dayFinishersKey(dateKey: string): string {
  return `q:day:${dateKey}:finishers`;
}

function dayScoresKey(dateKey: string, gameId: GameId): string {
  return `q:day:${dateKey}:scores:${gameId}`;
}

function userDayKey(userKey: string, dateKey: string): string {
  return `q:u:${userKey}:day:${dateKey}`;
}

function userStreakKey(userKey: string): string {
  return `q:u:${userKey}:streak`;
}

function parseIntSafe(val: string | undefined): number {
  if (!val) return 0;
  const n = Number.parseInt(val, 10);
  return Number.isFinite(n) ? n : 0;
}

function isGameCompletion(value: unknown): value is GameCompletion {
  if (typeof value !== 'object' || value === null) return false;
  return (
    'gameId' in value &&
    'dateKey' in value &&
    'score' in value &&
    'medal' in value &&
    'summaryText' in value &&
    'metricLabel' in value &&
    'attempts' in value &&
    'shareGrid' in value &&
    'completedAt' in value &&
    typeof value.score === 'number' &&
    typeof value.dateKey === 'string' &&
    typeof value.summaryText === 'string' &&
    typeof value.metricLabel === 'string' &&
    typeof value.attempts === 'number' &&
    typeof value.shareGrid === 'string' &&
    typeof value.completedAt === 'number'
  );
}

function parseCompletionsRecord(
  raw: Record<string, string>
): Partial<Record<GameId, GameCompletion>> {
  const result: Partial<Record<GameId, GameCompletion>> = {};
  for (const gameId of GAME_IDS) {
    const serialized = raw[gameId];
    if (!serialized) continue;
    try {
      const parsed: unknown = JSON.parse(serialized);
      if (isGameCompletion(parsed)) {
        result[gameId] = parsed;
      }
    } catch {
      // Ignore malformed stored entry
    }
  }
  return result;
}

export async function getCommunityStats(dateKey: string): Promise<CommunityStats> {
  const meta = await redis.hGetAll(dayMetaKey(dateKey));
  const playersToday = parseIntSafe(meta['playersToday']);
  const quartetFinishers = parseIntSafe(meta['quartetFinishers']);

  const buildGameStat = (gameId: GameId): CommunityGameStats => {
    const completions = parseIntSafe(meta[`${gameId}:count`]);
    const scoreSum = parseIntSafe(meta[`${gameId}:scoreSum`]);
    const goldCount = parseIntSafe(meta[`${gameId}:goldCount`]);
    return {
      completions,
      averageScore: completions > 0 ? Math.round(scoreSum / completions) : 0,
      goldRate:
        completions > 0 ? Math.round((goldCount / completions) * 100) : 0,
    };
  };

  return {
    playersToday,
    quartetFinishers,
    byGame: {
      shadowplay: buildGameStat('shadowplay'),
      draft: buildGameStat('draft'),
      bankshot: buildGameStat('bankshot'),
      fulcrum: buildGameStat('fulcrum'),
    },
  };
}

export async function getUserStreak(
  userKey: string,
  todayKey: string
): Promise<{ streak: number; bestStreak: number }> {
  const raw = await redis.hGetAll(userStreakKey(userKey));
  const storedCurrent = parseIntSafe(raw['currentStreak']);
  const bestStreak = parseIntSafe(raw['bestStreak']);
  const lastCompletedDate = raw['lastCompletedDate'] ?? '';

  if (!lastCompletedDate) {
    return { streak: 0, bestStreak };
  }
  const yesterdayKey = getPreviousDateKey(todayKey);
  if (lastCompletedDate === todayKey || lastCompletedDate === yesterdayKey) {
    return { streak: storedCurrent, bestStreak };
  }
  return { streak: 0, bestStreak };
}

export async function loadPlayerDayState(
  userKey: string,
  dateKey: string
): Promise<{
  completions: Partial<Record<GameId, GameCompletion>>;
  streak: number;
  bestStreak: number;
  community: CommunityStats;
}> {
  const [rawCompletions, streakData, community] = await Promise.all([
    redis.hGetAll(userDayKey(userKey, dateKey)),
    getUserStreak(userKey, dateKey),
    getCommunityStats(dateKey),
  ]);

  return {
    completions: parseCompletionsRecord(rawCompletions),
    streak: streakData.streak,
    bestStreak: streakData.bestStreak,
    community,
  };
}

async function updateStreakOnPlay(
  userKey: string,
  dateKey: string
): Promise<StreakRecord> {
  const key = userStreakKey(userKey);
  const raw = await redis.hGetAll(key);
  const prevCurrent = parseIntSafe(raw['currentStreak']);
  const prevBest = parseIntSafe(raw['bestStreak']);
  const lastDate = raw['lastCompletedDate'] ?? '';

  let currentStreak: number;
  if (lastDate === dateKey) {
    currentStreak = Math.max(1, prevCurrent);
  } else if (lastDate === getPreviousDateKey(dateKey)) {
    currentStreak = prevCurrent + 1;
  } else {
    currentStreak = 1;
  }

  const bestStreak = Math.max(prevBest, currentStreak);

  await redis.hSet(key, {
    currentStreak: String(currentStreak),
    bestStreak: String(bestStreak),
    lastCompletedDate: dateKey,
  });

  return {
    currentStreak,
    bestStreak,
    lastCompletedDate: dateKey,
  };
}

export async function recordGameCompletion(
  userKey: string,
  payload: CompleteGameRequest
): Promise<{
  completion: GameCompletion;
  percentile: number;
  streak: number;
  bestStreak: number;
  community: CommunityStats;
}> {
  const { dateKey, gameId } = payload;
  const uDayKey = userDayKey(userKey, dateKey);
  const existingRaw = await redis.hGetAll(uDayKey);
  const existingMap = parseCompletionsRecord(existingRaw);
  const prevEntry = existingMap[gameId];

  const completion: GameCompletion = {
    gameId,
    dateKey,
    score: Math.max(0, Math.round(payload.score)),
    medal: payload.medal,
    summaryText: payload.summaryText,
    metricLabel: payload.metricLabel,
    attempts: Math.max(1, Math.round(payload.attempts)),
    shareGrid: payload.shareGrid,
    completedAt: Date.now(),
  };

  const shouldSave = !prevEntry || completion.score > prevEntry.score;
  const effectiveEntry = shouldSave ? completion : prevEntry;

  if (shouldSave) {
    await redis.hSet(uDayKey, {
      [gameId]: JSON.stringify(effectiveEntry),
    });
  }

  // Track unique players today
  const addedPlayer = await redis.hSetNX(
    dayPlayersKey(dateKey),
    userKey,
    '1'
  );
  if (addedPlayer === 1) {
    await redis.hIncrBy(dayMetaKey(dateKey), 'playersToday', 1);
  }

  // Only record community first-attempt stats once per player per game per day
  if (!prevEntry) {
    await Promise.all([
      redis.hIncrBy(dayMetaKey(dateKey), `${gameId}:count`, 1),
      redis.hIncrBy(dayMetaKey(dateKey), `${gameId}:scoreSum`, completion.score),
      completion.medal === 'gold'
        ? redis.hIncrBy(dayMetaKey(dateKey), `${gameId}:goldCount`, 1)
        : Promise.resolve(0),
      redis.zAdd(dayScoresKey(dateKey, gameId), {
        member: userKey,
        score: completion.score,
      }),
    ]);
  } else if (shouldSave) {
    await redis.zAdd(dayScoresKey(dateKey, gameId), {
      member: userKey,
      score: completion.score,
    });
  }

  // Check if all 4 games completed today
  const allDoneAfter = GAME_IDS.every((id) =>
    id === gameId ? true : Boolean(existingMap[id])
  );
  if (allDoneAfter) {
    const addedFinisher = await redis.hSetNX(
      dayFinishersKey(dateKey),
      userKey,
      '1'
    );
    if (addedFinisher === 1) {
      await redis.hIncrBy(dayMetaKey(dateKey), 'quartetFinishers', 1);
    }
  }

  const [streakInfo, rank, totalInGame, community] = await Promise.all([
    updateStreakOnPlay(userKey, dateKey),
    redis.zRank(dayScoresKey(dateKey, gameId), userKey),
    redis.zCard(dayScoresKey(dateKey, gameId)),
    getCommunityStats(dateKey),
  ]);

  const percentile =
    totalInGame > 0 && typeof rank === 'number'
      ? Math.max(1, Math.min(99, Math.round(((rank + 1) / totalInGame) * 100)))
      : 100;

  return {
    completion: effectiveEntry,
    percentile,
    streak: streakInfo.currentStreak,
    bestStreak: streakInfo.bestStreak,
    community,
  };
}
