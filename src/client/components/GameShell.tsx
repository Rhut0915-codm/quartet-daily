import {
  useState,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from 'react';
import { GAME_IDS, GAME_META } from '../../shared/daily';
import { buildSingleGameComment } from '../../shared/shareCard';
import type {
  DailyEdition,
  GameCompletion,
  GameId,
  MedalTier,
} from '../../shared/types';
import { isSoundMuted, playTap, toggleSoundMuted } from '../lib/audio';
import {
  copyToClipboard,
  postResultComment,
  subscribeToSubreddit,
} from '../lib/devvitBridge';
import { CelebrationBurst } from './CelebrationBurst';

type GameShellProps = {
  gameId: GameId;
  edition: DailyEdition;
  isArchiveMode?: boolean | undefined;
  statusLabel: string;
  onBackToHub: () => void;
  onReset: () => void;
  children: ReactNode;
  result: {
    completion: GameCompletion;
    percentile: number;
    streak: number;
  } | null;
  completions: Partial<Record<GameId, GameCompletion>>;
  subredditName: string;
  onOpenGame: (id: GameId) => void;
  onReplay: () => void;
};

function MedalStars({ medal }: { medal: MedalTier }) {
  const filledCount = medal === 'gold' ? 3 : medal === 'silver' ? 2 : 1;
  return (
    <div className="flex items-center justify-center gap-1" aria-label={medal}>
      {[1, 2, 3].map((idx) => {
        const active = idx <= filledCount;
        return (
          <svg
            key={idx}
            viewBox="0 0 24 24"
            className={idx === 2 ? 'w-7 h-7 -mt-1' : 'w-6 h-6'}
            aria-hidden="true"
          >
            <path
              d="M12 2.5l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.3l-5.8 3.1 1.1-6.5L2.6 9.3l6.5-.9L12 2.5z"
              fill={active ? '#FFD34D' : '#5E3823'}
              stroke={active ? '#B86E08' : '#3B2214'}
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
          </svg>
        );
      })}
    </div>
  );
}

export function GameShell({
  gameId,
  edition,
  isArchiveMode = false,
  statusLabel,
  onBackToHub,
  onReset,
  children,
  result,
  completions,
  subredditName,
  onOpenGame,
  onReplay,
}: GameShellProps) {
  const meta = GAME_META[gameId];
  const [muted, setMuted] = useState<boolean>(() => isSoundMuted());
  const [showHint, setShowHint] = useState(false);
  const [postingComment, setPostingComment] = useState(false);
  const [subscribed, setSubscribed] = useState(false);

  const nextUnplayed = GAME_IDS.find(
    (id) => id !== gameId && !completions[id]
  );

  const handleToggleSound = () => {
    const next = toggleSoundMuted();
    setMuted(next);
  };

  const handlePostComment = async (e: ReactMouseEvent<HTMLButtonElement>) => {
    if (!result || postingComment) return;
    playTap();
    setPostingComment(true);
    const text = buildSingleGameComment(edition, result.completion);
    await postResultComment(e.nativeEvent, text);
    setPostingComment(false);
  };

  const handleCopy = async () => {
    if (!result) return;
    playTap();
    const text = buildSingleGameComment(edition, result.completion);
    await copyToClipboard(text);
  };

  const handleSubscribe = async (e: ReactMouseEvent<HTMLButtonElement>) => {
    playTap();
    const res = await subscribeToSubreddit(e.nativeEvent);
    if (res.ok) setSubscribed(true);
  };

  return (
    <div className="paper-grid h-full w-full flex flex-col overflow-hidden">
      {/* Coral & Cream Game Header */}
      <header
        className="shrink-0 h-12 px-2 sm:px-4 flex items-center justify-between gap-1.5 sm:gap-2 border-b-[3px]"
        style={{
          backgroundColor: 'var(--chassis)',
          borderColor: 'var(--chassis-rim)',
        }}
      >
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <button
            type="button"
            onClick={() => {
              playTap();
              onBackToHub();
            }}
            className="press-btn px-2 sm:px-2.5 h-7 rounded-lg text-xs font-bold flex items-center gap-1 shrink-0 cursor-pointer"
            aria-label="Back to Quartet menu"
          >
            <span aria-hidden="true">←</span>
            <span className="hidden min-[440px]:inline">Menu</span>
          </button>
          <div className="flex items-center gap-1.5 min-w-0">
            <h1 className="font-display font-bold text-sm sm:text-base leading-none truncate">
              {meta.title}
            </h1>
            <span className="hidden sm:inline-block ribbon-tag font-mono-num text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0">
              {isArchiveMode
                ? `Archive #${edition.editionNumber}`
                : `#${edition.editionNumber}`}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <span className="lcd-pill font-mono-num text-[10px] sm:text-[11px] font-bold px-2 py-1 rounded-md whitespace-nowrap">
            {statusLabel}
          </span>
          <button
            type="button"
            onClick={() => {
              playTap();
              onReset();
            }}
            className="amber-btn w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold cursor-pointer"
            title="Reset puzzle"
            aria-label="Reset puzzle"
          >
            ↺
          </button>
          <button
            type="button"
            onClick={() => {
              playTap();
              setShowHint((v) => !v);
            }}
            className="press-btn w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold cursor-pointer"
            title="How to play"
            aria-label="How to play"
          >
            ?
          </button>
          <button
            type="button"
            onClick={handleToggleSound}
            className="press-btn w-7 h-7 rounded-lg flex items-center justify-center text-xs cursor-pointer"
            title={muted ? 'Unmute sounds' : 'Mute sounds'}
            aria-label={muted ? 'Unmute sounds' : 'Mute sounds'}
          >
            {muted ? (
              <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.7">
                <path d="M2 6h3l4-3v10L5 10H2z" />
                <path d="M12 6l3 4m0-4l-3 4" />
              </svg>
            ) : (
              <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.7">
                <path d="M2 6h3l4-3v10L5 10H2z" />
                <path d="M11.5 5.5a4 4 0 0 1 0 5M13.5 3.5a7 7 0 0 1 0 9" />
              </svg>
            )}
          </button>
        </div>
      </header>

      {showHint && (
        <div className="shrink-0 cream-well px-3 py-2 flex items-center justify-between gap-3 text-xs animate-card-enter">
          <p className="leading-snug font-medium">{meta.shortRule}</p>
          <button
            type="button"
            onClick={() => setShowHint(false)}
            className="press-btn shrink-0 font-mono-num text-[11px] font-bold px-2 py-0.5 rounded cursor-pointer"
          >
            Close
          </button>
        </div>
      )}

      {/* Main playable stage */}
      <main className="relative flex-1 min-h-0 flex flex-col items-center justify-center overflow-y-auto px-2 py-2 sm:px-4 sm:py-3">
        {children}

        {/* Level Complete Card — Coral Frame + Purple Ribbon + Gold Stars */}
        {result && (
          <div className="fixed inset-0 z-30 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-3">
            <div className="relative animate-card-enter w-full max-w-sm console-chassis rounded-2xl p-4 pt-5 flex flex-col gap-3">
              <CelebrationBurst />

              <div className="flex flex-col items-center text-center gap-1.5 -mt-8">
                <MedalStars medal={result.completion.medal} />
                <div className="ribbon-tag px-4 py-1 rounded-lg font-display font-bold text-sm tracking-wide uppercase">
                  {meta.title} · #{edition.editionNumber}
                </div>
              </div>

              <h2 className="font-display text-2xl font-bold text-center leading-tight">
                {result.completion.summaryText}
              </h2>

              <div className="grid grid-cols-3 gap-2 cream-well rounded-xl p-2.5 text-center">
                <div>
                  <div className="font-mono-num text-base font-bold">
                    {result.completion.score}
                  </div>
                  <div className="text-[11px] text-(--ink-muted)">Score</div>
                </div>
                <div className="border-x border-black/10">
                  <div className="font-mono-num text-base font-bold">
                    Top {Math.max(1, 100 - result.percentile)}%
                  </div>
                  <div className="text-[11px] text-(--ink-muted)">Today</div>
                </div>
                <div>
                  <div className="font-mono-num text-base font-bold">
                    {result.streak}d
                  </div>
                  <div className="text-[11px] text-(--ink-muted)">Streak</div>
                </div>
              </div>

              <div className="recessed-well rounded-xl p-2.5 font-mono-num text-xs whitespace-pre-wrap text-center leading-relaxed">
                <div className="font-bold text-[#FFE3A8] mb-1">
                  {result.completion.metricLabel}
                </div>
                {result.completion.shareGrid}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handlePostComment}
                  disabled={postingComment}
                  className="hw-action rounded-xl py-2 px-3 text-xs font-extrabold cursor-pointer"
                >
                  {postingComment ? 'Posting...' : 'Post Comment'}
                </button>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="amber-btn rounded-xl py-2 px-3 text-xs font-extrabold cursor-pointer"
                >
                  Copy Result
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    playTap();
                    onReplay();
                  }}
                  className="press-btn rounded-xl py-2 px-3 text-xs font-bold cursor-pointer"
                >
                  Replay
                </button>
                {nextUnplayed ? (
                  <button
                    type="button"
                    onClick={() => {
                      playTap();
                      onOpenGame(nextUnplayed);
                    }}
                    className="hw-action flex-1 rounded-xl py-2 px-3 text-xs font-extrabold cursor-pointer"
                  >
                    Next: {GAME_META[nextUnplayed].title} →
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      playTap();
                      onBackToHub();
                    }}
                    className="press-btn flex-1 rounded-xl py-2 px-3 text-xs font-bold cursor-pointer"
                  >
                    Back to Menu
                  </button>
                )}
              </div>

              {!subscribed && (
                <button
                  type="button"
                  onClick={handleSubscribe}
                  className="text-[11px] font-semibold text-(--ink-muted) hover:opacity-80 underline underline-offset-2 text-center cursor-pointer pt-0.5"
                >
                  Join r/{subredditName} for daily editions
                </button>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
