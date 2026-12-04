import './index.css';

import {
  StrictMode,
  useCallback,
  useEffect,
  useState,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import { createRoot } from 'react-dom/client';
import { GAME_IDS, GAME_META, getDailyEdition } from '../shared/daily';
import { buildQuartetSummaryComment } from '../shared/shareCard';
import type {
  GameCompletion,
  GameId,
  InitResponse,
  MedalTier,
} from '../shared/types';
import { BannerDiorama } from './components/BannerDioramas';
import { GameShell } from './components/GameShell';
import { OptionsDrawer } from './components/OptionsDrawer';
import { BankshotGame } from './components/games/BankshotGame';
import { DraftGame } from './components/games/DraftGame';
import { FulcrumGame } from './components/games/FulcrumGame';
import { ShadowplayGame } from './components/games/ShadowplayGame';
import { isSoundMuted, playTap, toggleSoundMuted } from './lib/audio';
import {
  consumePendingGameLaunch,
  copyToClipboard,
  fetchInitState,
  postResultComment,
  subscribeFallbackToast,
  subscribeToSubreddit,
  submitGameCompletion,
} from './lib/devvitBridge';
import { loadPrefs, savePrefs, type PlayerPrefs } from './lib/prefs';

type ActiveResult = {
  completion: GameCompletion;
  percentile: number;
  streak: number;
} | null;

const GAME_NUMBERS: Record<GameId, string> = {
  shadowplay: '01',
  draft: '02',
  bankshot: '03',
  fulcrum: '04',
};

export const App = () => {
  const [initData, setInitData] = useState<InitResponse | null>(null);
  const [prefs, setPrefs] = useState<PlayerPrefs>(() => loadPrefs());
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [selectedDateKey, setSelectedDateKey] = useState<string>(
    () => getDailyEdition().dateKey
  );
  const [archiveCompletions, setArchiveCompletions] = useState<
    Record<string, Partial<Record<GameId, GameCompletion>>>
  >({});

  const [focusedGame, setFocusedGame] = useState<GameId>('shadowplay');
  const [activeGame, setActiveGame] = useState<GameId | null>(() =>
    consumePendingGameLaunch()
  );
  const [statusLabel, setStatusLabel] = useState('');
  const [resetToken, setResetToken] = useState(0);
  const [activeResult, setActiveResult] = useState<ActiveResult>(null);
  const [muted, setMuted] = useState(() => isSoundMuted());
  const [stageHovered, setStageHovered] = useState(false);
  const [pointerOffset, setPointerOffset] = useState<{ x: number; y: number }>({
    x: 0,
    y: 0,
  });
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [sharingAll, setSharingAll] = useState(false);
  const [subscribed, setSubscribed] = useState(false);

  useEffect(() => {
    void fetchInitState().then((data) => {
      setInitData(data);
      setSelectedDateKey(data.edition.dateKey);
      const nextUnplayed = GAME_IDS.find((id) => !data.completions[id]);
      if (nextUnplayed) {
        setFocusedGame(nextUnplayed);
      }
    });
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = prefs.deskTheme;
    document.documentElement.dataset.reducedMotion = prefs.reducedMotion
      ? 'true'
      : 'false';
  }, [prefs.deskTheme, prefs.reducedMotion]);

  useEffect(() => {
    return subscribeFallbackToast((msg) => {
      setToastMsg(msg);
      window.setTimeout(() => {
        setToastMsg((cur) => (cur === msg ? null : cur));
      }, 2400);
    });
  }, []);

  const updatePrefs = (next: PlayerPrefs) => {
    setPrefs(next);
    savePrefs(next);
  };

  const todayEdition = initData?.edition ?? getDailyEdition();
  const isArchiveMode = selectedDateKey !== todayEdition.dateKey;
  const activeEdition = isArchiveMode
    ? getDailyEdition(selectedDateKey)
    : todayEdition;
  const completions = isArchiveMode
    ? archiveCompletions[selectedDateKey] ?? {}
    : initData?.completions ?? {};
  const streak = initData?.streak ?? 0;
  const subredditName = initData?.subredditName ?? 'Quartet';
  const doneCount = GAME_IDS.filter((id) => Boolean(completions[id])).length;

  const openGame = useCallback((id: GameId) => {
    setFocusedGame(id);
    setActiveResult(null);
    setResetToken((t) => t + 1);
    setActiveGame(id);
  }, []);

  const handleGameComplete = useCallback(
    async (
      gameId: GameId,
      payload: {
        score: number;
        medal: MedalTier;
        summaryText: string;
        metricLabel: string;
        attempts: number;
        shareGrid: string;
      }
    ) => {
      if (isArchiveMode) {
        const archiveEntry: GameCompletion = {
          gameId,
          dateKey: activeEdition.dateKey,
          ...payload,
          completedAt: Date.now(),
        };
        setArchiveCompletions((prev) => ({
          ...prev,
          [activeEdition.dateKey]: {
            ...prev[activeEdition.dateKey],
            [gameId]: archiveEntry,
          },
        }));
        setActiveResult({
          completion: archiveEntry,
          percentile:
            payload.medal === 'gold'
              ? 90
              : payload.medal === 'silver'
                ? 72
                : 50,
          streak,
        });
        return;
      }

      const res = await submitGameCompletion({
        gameId,
        dateKey: activeEdition.dateKey,
        ...payload,
      });

      setInitData((prev) =>
        prev
          ? {
              ...prev,
              streak: res.streak,
              bestStreak: res.bestStreak,
              community: res.community,
              completions: {
                ...prev.completions,
                [gameId]: res.completion,
              },
            }
          : prev
      );

      setActiveResult({
        completion: res.completion,
        percentile: res.percentile,
        streak: res.streak,
      });
    },
    [activeEdition.dateKey, isArchiveMode, streak]
  );

  const handleShareAll = async (e: ReactMouseEvent<HTMLButtonElement>) => {
    if (sharingAll) return;
    playTap();
    setSharingAll(true);
    const text = buildQuartetSummaryComment(activeEdition, completions, streak);
    await postResultComment(e.nativeEvent, text);
    setSharingAll(false);
  };

  const handleCopyAll = async () => {
    playTap();
    const text = buildQuartetSummaryComment(activeEdition, completions, streak);
    await copyToClipboard(text);
  };

  const handleSubscribe = async (e: ReactMouseEvent<HTMLButtonElement>) => {
    playTap();
    const res = await subscribeToSubreddit(e.nativeEvent);
    if (res.ok) setSubscribed(true);
  };

  const focusedMeta = GAME_META[focusedGame];
  const focusedDone = completions[focusedGame];
  const focusedComm = !isArchiveMode
    ? initData?.community.byGame[focusedGame]
    : undefined;

  return (
    <div
      className="relative h-full w-full overflow-hidden"
      data-theme={prefs.deskTheme}
      data-reduced-motion={prefs.reducedMotion ? 'true' : 'false'}
    >
      {activeGame ? (
        <GameShell
          gameId={activeGame}
          edition={activeEdition}
          isArchiveMode={isArchiveMode}
          statusLabel={statusLabel}
          onBackToHub={() => {
            setActiveResult(null);
            setActiveGame(null);
          }}
          onReset={() => {
            setActiveResult(null);
            setResetToken((t) => t + 1);
          }}
          result={activeResult}
          completions={completions}
          subredditName={subredditName}
          onOpenGame={openGame}
          onReplay={() => {
            setActiveResult(null);
            setResetToken((t) => t + 1);
          }}
        >
          {activeGame === 'shadowplay' && (
            <ShadowplayGame
              key={`shadowplay-${activeEdition.dateKey}-${resetToken}`}
              dateKey={activeEdition.dateKey}
              onStatusChange={setStatusLabel}
              onComplete={(payload) =>
                void handleGameComplete('shadowplay', payload)
              }
            />
          )}
          {activeGame === 'draft' && (
            <DraftGame
              key={`draft-${activeEdition.dateKey}-${resetToken}`}
              dateKey={activeEdition.dateKey}
              twoTapConfirm={prefs.draftTwoTap}
              onStatusChange={setStatusLabel}
              onComplete={(payload) => void handleGameComplete('draft', payload)}
            />
          )}
          {activeGame === 'bankshot' && (
            <BankshotGame
              key={`bankshot-${activeEdition.dateKey}-${resetToken}`}
              dateKey={activeEdition.dateKey}
              showAimGuide={prefs.bankshotGuide}
              onStatusChange={setStatusLabel}
              onComplete={(payload) =>
                void handleGameComplete('bankshot', payload)
              }
            />
          )}
          {activeGame === 'fulcrum' && (
            <FulcrumGame
              key={`fulcrum-${activeEdition.dateKey}-${resetToken}`}
              dateKey={activeEdition.dateKey}
              onStatusChange={setStatusLabel}
              onComplete={(payload) =>
                void handleGameComplete('fulcrum', payload)
              }
            />
          )}
        </GameShell>
      ) : (
        <div className="paper-grid h-full w-full flex items-center justify-center p-2.5 sm:p-5 overflow-y-auto">
          {/* Coral-Rim & Warm Cream Console Chassis */}
          <div className="console-chassis w-full max-w-2xl rounded-[24px] overflow-hidden flex flex-col">
            <div className="h-2.5 w-full awning-stripes shrink-0" aria-hidden="true" />
            <div className="p-3.5 sm:p-5 flex flex-col gap-3.5">
              {/* Top Hardware Bezel */}
              <header className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight leading-none text-(--ink)">
                        Quartet
                      </h1>
                      <span className="ribbon-tag font-mono-num text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md">
                        {activeEdition.dateLabel} · #{activeEdition.editionNumber}
                      </span>
                    </div>
                    <p className="text-[11px] text-(--ink-muted) mt-1 truncate">
                      {isArchiveMode
                        ? 'Archive practice deck'
                        : initData?.username && initData.username !== 'player'
                          ? `Player u/${initData.username}`
                          : 'Four daily tabletop puzzles'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                  {streak > 0 && (
                    <div className="lcd-pill font-mono-num text-[11px] font-bold px-2.5 py-1 rounded-lg">
                      ★ {streak}D
                    </div>
                  )}
                  <div className="lcd-pill font-mono-num text-[11px] font-bold px-2.5 py-1 rounded-lg flex items-center gap-1.5">
                    <span>{doneCount}/4</span>
                    <span className="flex items-center gap-0.5">
                      {GAME_IDS.map((id) => (
                        <span
                          key={id}
                          className="w-2 h-2 rounded-xs"
                          style={{
                            backgroundColor: completions[id]
                              ? '#8DD13E'
                              : '#613E2A',
                          }}
                        />
                      ))}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      playTap();
                      setOptionsOpen(true);
                    }}
                    className="amber-btn px-2.5 h-8 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer"
                    aria-label="Open console preferences"
                  >
                    <svg
                      viewBox="0 0 16 16"
                      className="w-3.5 h-3.5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.7"
                    >
                      <circle cx="8" cy="8" r="2.2" />
                      <path d="M8 1.6v1.8m0 9.2v1.8M1.6 8h1.8m9.2 0h1.8M3.5 3.5l1.3 1.3m6.4 6.4l1.3 1.3M12.5 3.5l-1.3 1.3M4.8 11.2l-1.3 1.3" />
                    </svg>
                    <span className="hidden sm:inline">Options</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMuted(toggleSoundMuted())}
                    className="press-btn w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer"
                    aria-label={muted ? 'Unmute sounds' : 'Mute sounds'}
                  >
                    {muted ? (
                      <svg viewBox="0 0 16 16" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.7">
                        <path d="M2 6h3l4-3v10L5 10H2z" />
                        <path d="M12 6l3 4m0-4l-3 4" />
                      </svg>
                    ) : (
                      <svg viewBox="0 0 16 16" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.7">
                        <path d="M2 6h3l4-3v10L5 10H2z" />
                        <path d="M11.5 5.5a4 4 0 0 1 0 5M13.5 3.5a7 7 0 0 1 0 9" />
                      </svg>
                    )}
                  </button>
                </div>
              </header>

              {isArchiveMode && (
                <div className="cream-well rounded-xl px-3 py-1.5 flex items-center justify-between text-xs">
                  <span className="font-mono-num text-[11px] font-bold">
                    Archive Mode · Edition #{activeEdition.editionNumber} (
                    {activeEdition.dateLabel})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      playTap();
                      setSelectedDateKey(todayEdition.dateKey);
                    }}
                    className="font-mono-num text-[11px] font-bold underline underline-offset-2 cursor-pointer"
                  >
                    Return to Today
                  </button>
                </div>
              )}

              {/* Central Dark Cocoa Recessed Stage */}
              <div
                onMouseEnter={() => setStageHovered(true)}
                onMouseLeave={() => {
                  setStageHovered(false);
                  setPointerOffset({ x: 0, y: 0 });
                }}
                onMouseMove={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
                  const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
                  setPointerOffset({ x: nx, y: ny });
                }}
                onClick={() => {
                  playTap();
                  openGame(focusedGame);
                }}
                className="recessed-well rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-2.5 cursor-pointer transition-all min-h-[245px] sm:min-h-[275px]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="font-mono-num text-[10px] tracking-widest uppercase text-[#E7BE83]">
                      Game {GAME_NUMBERS[focusedGame]} · {focusedMeta.subtitle}
                    </div>
                    <h2 className="font-display text-2xl sm:text-3xl font-bold leading-tight mt-0.5 text-[#FAF0DC]">
                      {focusedMeta.title}
                    </h2>
                    <p className="text-xs text-[#DEC5A1] mt-1 max-w-md leading-relaxed">
                      {focusedMeta.shortRule}
                    </p>
                  </div>

                  {focusedDone && (
                    <div className="ribbon-tag px-2.5 py-1 rounded-md font-mono-num text-[11px] font-bold shrink-0">
                      {focusedDone.medal === 'gold' ? '★ ' : ''}
                      {focusedDone.medal.toUpperCase()} · {focusedDone.score}
                    </div>
                  )}
                </div>

                <div className="w-full h-36 sm:h-44 flex items-center justify-center my-0.5">
                  <BannerDiorama
                    gameId={focusedGame}
                    active={stageHovered}
                    pointerOffset={stageHovered ? pointerOffset : undefined}
                  />
                </div>

                <div className="flex items-center justify-between gap-3 pt-1">
                  <span className="font-mono-num text-[11px] text-[#DFC39B] truncate">
                    {focusedDone
                      ? focusedDone.metricLabel
                      : focusedComm && focusedComm.completions > 0
                        ? `${focusedComm.completions} cleared today · ${focusedComm.goldRate}% gold`
                        : 'Select a puzzle below or press Play'}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      playTap();
                      openGame(focusedGame);
                    }}
                    className="hw-action px-5 py-2 rounded-xl text-xs font-extrabold tracking-wide shrink-0 cursor-pointer"
                  >
                    {focusedDone ? 'Replay' : 'Play'}
                  </button>
                </div>
              </div>

              {/* Bottom 4 Chunky Espresso / Amber Selector Keys */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {GAME_IDS.map((id) => {
                  const meta = GAME_META[id];
                  const isSelected = id === focusedGame;
                  const done = completions[id];
                  return (
                    <button
                      key={id}
                      type="button"
                      data-selected={isSelected ? 'true' : 'false'}
                      onClick={() => {
                        playTap();
                        if (focusedGame === id) {
                          openGame(id);
                        } else {
                          setFocusedGame(id);
                        }
                      }}
                      className="cartridge-key rounded-xl px-3 py-2.5 text-left cursor-pointer flex flex-col justify-between gap-1.5"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-mono-num text-[10px] opacity-80">
                          {GAME_NUMBERS[id]}
                        </span>
                        <span
                          className="w-2.5 h-2.5 rounded-full border border-black/30"
                          style={{
                            backgroundColor: done
                              ? '#8DD13E'
                              : isSelected
                                ? '#FFFFFF'
                                : 'rgba(250,240,220,0.22)',
                          }}
                        />
                      </div>
                      <div>
                        <div className="font-display font-bold text-sm leading-tight">
                          {meta.title}
                        </div>
                        <div className="text-[10px] opacity-80 truncate mt-0.5">
                          {done ? done.metricLabel : meta.subtitle}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Daily Completion Strip */}
              {doneCount > 0 && (
                <div className="cream-well rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold">
                    {doneCount === 4
                      ? `★ Quartet #${activeEdition.editionNumber} Complete!`
                      : `${doneCount} of 4 tables cleared`}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopyAll}
                      className="press-btn rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer"
                    >
                      Copy Card
                    </button>
                    {!isArchiveMode && (
                      <button
                        type="button"
                        onClick={handleShareAll}
                        disabled={sharingAll}
                        className="hw-action rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer"
                      >
                        {sharingAll ? 'Posting…' : 'Post Summary'}
                      </button>
                    )}
                    {!subscribed && (
                      <button
                        type="button"
                        onClick={handleSubscribe}
                        className="amber-btn rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer"
                      >
                        Join r/{subredditName}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <OptionsDrawer
        open={optionsOpen}
        onClose={() => setOptionsOpen(false)}
        prefs={prefs}
        onChangePrefs={updatePrefs}
        todayKey={todayEdition.dateKey}
        selectedDateKey={selectedDateKey}
        onSelectDateKey={(dk) => {
          setSelectedDateKey(dk);
          setOptionsOpen(false);
        }}
        onToggleMute={() => setMuted(isSoundMuted())}
      />

      {toastMsg && (
        <div className="animate-card-enter fixed bottom-4 left-1/2 -translate-x-1/2 z-50 lcd-pill px-4 py-2 rounded-full text-xs font-semibold shadow-lg pointer-events-none">
          {toastMsg}
        </div>
      )}
    </div>
  );
};

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <App />
    </StrictMode>
  );
}
