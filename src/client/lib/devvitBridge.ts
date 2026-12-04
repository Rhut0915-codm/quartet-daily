import {
  canRunAsUser,
  context,
  navigateTo,
  requestExpandedMode,
  showToast,
} from '@devvit/web/client';
import { getDailyEdition, GAME_IDS, getPreviousDateKey } from '../../shared/daily';
import type {
  CommentShareResponse,
  CompleteGameRequest,
  CompleteGameResponse,
  GameCompletion,
  GameId,
  InitResponse,
  SubscribeResponse,
} from '../../shared/types';

const SELECTED_GAME_KEY = 'quartet:selectedGame';
const LOCAL_DAY_PREFIX = 'quartet:localDay:';
const LOCAL_STREAK_KEY = 'quartet:localStreak';

type ToastListener = (msg: string) => void;
const toastListeners = new Set<ToastListener>();

export function subscribeFallbackToast(listener: ToastListener): () => void {
  toastListeners.add(listener);
  return () => {
    toastListeners.delete(listener);
  };
}

export function notifyToast(message: string): void {
  try {
    showToast(message);
  } catch {
    // Standalone browser preview without Reddit host
  }
  toastListeners.forEach((fn) => fn(message));
}

export function safeOpenUrl(url: string): void {
  try {
    navigateTo(url);
  } catch {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

export function getContextUsername(): string {
  try {
    return context.username ?? 'player';
  } catch {
    return 'player';
  }
}

export function setPendingGameLaunch(gameId: GameId | null): void {
  try {
    if (gameId) {
      window.localStorage.setItem(
        SELECTED_GAME_KEY,
        JSON.stringify({ gameId, ts: Date.now() })
      );
    } else {
      window.localStorage.removeItem(SELECTED_GAME_KEY);
    }
  } catch {
    // Ignore storage restriction
  }
}

export function consumePendingGameLaunch(): GameId | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const qGame = params.get('game');
    if (qGame && GAME_IDS.some((id) => id === qGame)) {
      return qGame as GameId;
    }
    const raw = window.localStorage.getItem(SELECTED_GAME_KEY);
    if (!raw) return null;
    window.localStorage.removeItem(SELECTED_GAME_KEY);
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'gameId' in parsed &&
      'ts' in parsed &&
      typeof parsed.ts === 'number' &&
      Date.now() - parsed.ts < 30_000 &&
      typeof parsed.gameId === 'string' &&
      GAME_IDS.some((id) => id === parsed.gameId)
    ) {
      return parsed.gameId as GameId;
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

export function openExpandedGame(
  event: MouseEvent,
  gameId: GameId | null
): void {
  setPendingGameLaunch(gameId);
  try {
    requestExpandedMode(event, 'game');
  } catch {
    const suffix = gameId ? `?game=${encodeURIComponent(gameId)}` : '';
    window.location.href = `/game.html${suffix}`;
  }
}

function readLocalCompletions(
  dateKey: string
): Partial<Record<GameId, GameCompletion>> {
  try {
    const raw = window.localStorage.getItem(`${LOCAL_DAY_PREFIX}${dateKey}`);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return {};
    return parsed as Partial<Record<GameId, GameCompletion>>;
  } catch {
    return {};
  }
}

function writeLocalCompletion(completion: GameCompletion): void {
  try {
    const current = readLocalCompletions(completion.dateKey);
    const prev = current[completion.gameId];
    if (!prev || completion.score > prev.score) {
      current[completion.gameId] = completion;
      window.localStorage.setItem(
        `${LOCAL_DAY_PREFIX}${completion.dateKey}`,
        JSON.stringify(current)
      );
    }
  } catch {
    // Ignore storage errors
  }
}

function updateLocalStreak(dateKey: string): {
  streak: number;
  bestStreak: number;
} {
  try {
    const raw = window.localStorage.getItem(LOCAL_STREAK_KEY);
    const parsed: {
      current?: number;
      best?: number;
      lastDate?: string;
    } = raw ? (JSON.parse(raw) as { current?: number; best?: number; lastDate?: string }) : {};
    const prevCur = parsed.current ?? 0;
    const prevBest = parsed.best ?? 0;
    const lastDate = parsed.lastDate ?? '';

    let nextCur = 1;
    if (lastDate === dateKey) {
      nextCur = Math.max(1, prevCur);
    } else if (lastDate === getPreviousDateKey(dateKey)) {
      nextCur = prevCur + 1;
    }
    const nextBest = Math.max(prevBest, nextCur);
    window.localStorage.setItem(
      LOCAL_STREAK_KEY,
      JSON.stringify({ current: nextCur, best: nextBest, lastDate: dateKey })
    );
    return { streak: nextCur, bestStreak: nextBest };
  } catch {
    return { streak: 1, bestStreak: 1 };
  }
}

function readLocalStreak(dateKey: string): {
  streak: number;
  bestStreak: number;
} {
  try {
    const raw = window.localStorage.getItem(LOCAL_STREAK_KEY);
    if (!raw) return { streak: 0, bestStreak: 0 };
    const parsed = JSON.parse(raw) as {
      current?: number;
      best?: number;
      lastDate?: string;
    };
    const lastDate = parsed.lastDate ?? '';
    const valid =
      lastDate === dateKey || lastDate === getPreviousDateKey(dateKey);
    return {
      streak: valid ? parsed.current ?? 0 : 0,
      bestStreak: parsed.best ?? 0,
    };
  } catch {
    return { streak: 0, bestStreak: 0 };
  }
}

export async function fetchInitState(): Promise<InitResponse> {
  const edition = getDailyEdition();
  const localCompletions = readLocalCompletions(edition.dateKey);
  const localStreak = readLocalStreak(edition.dateKey);

  try {
    const res = await fetch('/api/init');
    if (res.ok) {
      const data = (await res.json()) as InitResponse;
      if (data.type === 'init') {
        // Merge any local completion if server is empty
        const mergedCompletions: Partial<Record<GameId, GameCompletion>> = {
          ...localCompletions,
          ...data.completions,
        };
        return {
          ...data,
          completions: mergedCompletions,
        };
      }
    }
  } catch {
    // Fallback below for standalone preview
  }

  return {
    type: 'init',
    postId: 'local-preview',
    username: getContextUsername(),
    subredditName: 'Quartet',
    edition,
    streak: localStreak.streak,
    bestStreak: localStreak.bestStreak,
    completions: localCompletions,
    community: {
      playersToday: Object.keys(localCompletions).length > 0 ? 1 : 0,
      quartetFinishers:
        GAME_IDS.every((id) => Boolean(localCompletions[id])) ? 1 : 0,
      byGame: {
        shadowplay: { completions: 0, averageScore: 0, goldRate: 0 },
        draft: { completions: 0, averageScore: 0, goldRate: 0 },
        bankshot: { completions: 0, averageScore: 0, goldRate: 0 },
        fulcrum: { completions: 0, averageScore: 0, goldRate: 0 },
      },
    },
  };
}

export async function submitGameCompletion(
  payload: CompleteGameRequest
): Promise<CompleteGameResponse> {
  const optimisticCompletion: GameCompletion = {
    ...payload,
    completedAt: Date.now(),
  };
  writeLocalCompletion(optimisticCompletion);
  const localStreak = updateLocalStreak(payload.dateKey);

  try {
    const res = await fetch('/api/complete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const data = (await res.json()) as CompleteGameResponse;
      if (data.type === 'complete') {
        writeLocalCompletion(data.completion);
        return data;
      }
    }
  } catch {
    // Standalone fallback below
  }

  return {
    type: 'complete',
    completion: optimisticCompletion,
    percentile: payload.medal === 'gold' ? 92 : payload.medal === 'silver' ? 74 : 52,
    streak: localStreak.streak,
    bestStreak: localStreak.bestStreak,
    community: {
      playersToday: 1,
      quartetFinishers: 0,
      byGame: {
        shadowplay: { completions: 0, averageScore: 0, goldRate: 0 },
        draft: { completions: 0, averageScore: 0, goldRate: 0 },
        bankshot: { completions: 0, averageScore: 0, goldRate: 0 },
        fulcrum: { completions: 0, averageScore: 0, goldRate: 0 },
      },
    },
  };
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    notifyToast('Copied score card to clipboard');
    return true;
  } catch {
    return false;
  }
}

export async function postResultComment(
  event: Event,
  text: string
): Promise<CommentShareResponse> {
  try {
    const allowed = await canRunAsUser(event);
    if (!allowed) {
      await copyToClipboard(text);
      return {
        type: 'comment',
        ok: false,
        message: 'Copied to clipboard instead',
      };
    }
    const res = await fetch('/api/comment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    });
    const data = (await res.json()) as CommentShareResponse;
    if (data.ok) {
      notifyToast('Posted to comments!');
    } else {
      await copyToClipboard(text);
    }
    return data;
  } catch {
    await copyToClipboard(text);
    return {
      type: 'comment',
      ok: false,
      message: 'Copied score card (post unavailable in preview)',
    };
  }
}

export async function subscribeToSubreddit(
  event: Event
): Promise<SubscribeResponse> {
  try {
    const allowed = await canRunAsUser(event);
    if (!allowed) {
      return {
        type: 'subscribe',
        ok: false,
        message: 'Permission cancelled',
      };
    }
    const res = await fetch('/api/subscribe', { method: 'POST' });
    const data = (await res.json()) as SubscribeResponse;
    notifyToast(data.message);
    return data;
  } catch {
    notifyToast('Daily notifications available on Reddit');
    return {
      type: 'subscribe',
      ok: false,
      message: 'Available inside Reddit',
    };
  }
}
