import { Hono } from 'hono';
import { context, reddit } from '@devvit/web/server';
import { GAME_IDS, getDailyEdition } from '../../shared/daily';
import type {
  CommentShareRequest,
  CommentShareResponse,
  CompleteGameRequest,
  CompleteGameResponse,
  GameId,
  InitResponse,
  SubscribeResponse,
} from '../../shared/types';
import { loadPlayerDayState, recordGameCompletion } from '../core/storage';

type ErrorResponse = {
  status: 'error';
  message: string;
};

export const api = new Hono();

function isValidGameId(value: unknown): value is GameId {
  return typeof value === 'string' && GAME_IDS.some((id) => id === value);
}

api.get('/init', async (c) => {
  const { postId, subredditName, userId } = context;

  if (!postId) {
    return c.json<ErrorResponse>(
      {
        status: 'error',
        message: 'postId is required but missing from context',
      },
      400
    );
  }

  try {
    const edition = getDailyEdition();
    const username = (await reddit.getCurrentUsername()) ?? 'player';
    const userKey = userId ?? username;
    const state = await loadPlayerDayState(userKey, edition.dateKey);

    return c.json<InitResponse>({
      type: 'init',
      postId,
      username,
      subredditName: subredditName ?? 'Quartet',
      edition,
      streak: state.streak,
      bestStreak: state.bestStreak,
      completions: state.completions,
      community: state.community,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Initialization failed';
    return c.json<ErrorResponse>({ status: 'error', message }, 500);
  }
});

api.post('/complete', async (c) => {
  const { postId, userId } = context;
  if (!postId) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'postId is required' },
      400
    );
  }

  try {
    const body = await c.req.json<CompleteGameRequest>();
    if (!isValidGameId(body.gameId) || typeof body.dateKey !== 'string') {
      return c.json<ErrorResponse>(
        { status: 'error', message: 'Invalid completion payload' },
        400
      );
    }

    const username = (await reddit.getCurrentUsername()) ?? 'player';
    const userKey = userId ?? username;
    const result = await recordGameCompletion(userKey, body);

    return c.json<CompleteGameResponse>({
      type: 'complete',
      completion: result.completion,
      percentile: result.percentile,
      streak: result.streak,
      bestStreak: result.bestStreak,
      community: result.community,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Failed to save score';
    return c.json<ErrorResponse>({ status: 'error', message }, 500);
  }
});

api.post('/comment', async (c) => {
  const { postId } = context;
  if (!postId) {
    return c.json<CommentShareResponse>(
      { type: 'comment', ok: false, message: 'Missing postId' },
      400
    );
  }

  try {
    const body = await c.req.json<CommentShareRequest>();
    const trimmed = typeof body.text === 'string' ? body.text.trim() : '';
    if (!trimmed || trimmed.length > 900) {
      return c.json<CommentShareResponse>(
        { type: 'comment', ok: false, message: 'Invalid comment text' },
        400
      );
    }

    const comment = await reddit.submitComment({
      id: postId,
      text: trimmed,
      runAs: 'USER',
    });

    return c.json<CommentShareResponse>({
      type: 'comment',
      ok: true,
      commentId: comment.id,
      message: 'Posted to thread comments',
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Could not post comment';
    return c.json<CommentShareResponse>(
      { type: 'comment', ok: false, message },
      400
    );
  }
});

api.post('/subscribe', async (c) => {
  try {
    await reddit.subscribeToCurrentSubreddit();
    return c.json<SubscribeResponse>({
      type: 'subscribe',
      ok: true,
      message: 'Subscribed for daily editions',
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Subscription unavailable';
    return c.json<SubscribeResponse>(
      { type: 'subscribe', ok: false, message },
      400
    );
  }
});
