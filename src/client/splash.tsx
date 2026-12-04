import './index.css';

import {
  StrictMode,
  useEffect,
  useState,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import { createRoot } from 'react-dom/client';
import { GAME_IDS, GAME_META, getDailyEdition } from '../shared/daily';
import type { GameId, InitResponse } from '../shared/types';
import { BannerDiorama } from './components/BannerDioramas';
import { playTap } from './lib/audio';
import { fetchInitState, openExpandedGame } from './lib/devvitBridge';

export const Splash = () => {
  const [initData, setInitData] = useState<InitResponse | null>(null);
  const [focusedGame, setFocusedGame] = useState<GameId>('shadowplay');
  const [stageHovered, setStageHovered] = useState(false);

  useEffect(() => {
    void fetchInitState().then((data) => {
      setInitData(data);
      const nextUnplayed = GAME_IDS.find((id) => !data.completions[id]);
      if (nextUnplayed) setFocusedGame(nextUnplayed);
    });
  }, []);

  const edition = initData?.edition ?? getDailyEdition();
  const completions = initData?.completions ?? {};
  const doneCount = GAME_IDS.filter((id) => Boolean(completions[id])).length;
  const meta = GAME_META[focusedGame];

  const handleLaunch = (
    e: ReactMouseEvent<HTMLElement>,
    gameId: GameId | null
  ) => {
    playTap();
    openExpandedGame(e.nativeEvent, gameId);
  };

  return (
    <div className="paper-grid h-full w-full flex items-center justify-center p-2.5 sm:p-3 overflow-hidden">
      <div className="console-chassis w-full h-full rounded-2xl overflow-hidden flex flex-col">
        <div className="h-2 w-full awning-stripes shrink-0" aria-hidden="true" />
        <div className="p-3 flex-1 min-h-0 flex flex-col justify-between gap-2">
          <header className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h1 className="font-display text-lg sm:text-xl font-bold tracking-tight leading-none text-(--ink)">
                Quartet
              </h1>
              <span className="ribbon-tag font-mono-num text-[10px] font-bold px-2 py-0.5 rounded">
                {edition.dateLabel} · #{edition.editionNumber}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              {initData && initData.streak > 0 && (
                <span className="lcd-pill font-mono-num text-[10px] font-bold px-2 py-0.5 rounded">
                  ★ {initData.streak}D
                </span>
              )}
              <span className="lcd-pill font-mono-num text-[10px] font-bold px-2 py-0.5 rounded">
                {doneCount}/4
              </span>
            </div>
          </header>

          {/* Dark Cocoa Display Window */}
          <div
            onMouseEnter={() => setStageHovered(true)}
            onMouseLeave={() => setStageHovered(false)}
            onClick={(e) => handleLaunch(e, focusedGame)}
            className="recessed-well flex-1 min-h-0 rounded-xl p-3 flex items-center justify-between gap-3 cursor-pointer"
          >
            <div className="min-w-0 flex-1 flex flex-col justify-between h-full">
              <div>
                <div className="font-mono-num text-[10px] uppercase tracking-wider text-[#E7BE83]">
                  {meta.subtitle}
                </div>
                <div className="font-display text-lg sm:text-xl font-bold leading-tight mt-0.5 text-[#FAF0DC]">
                  {meta.title}
                </div>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleLaunch(e, focusedGame);
                }}
                className="hw-action self-start px-3.5 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer mt-2"
              >
                Play
              </button>
            </div>
            <div className="w-36 sm:w-44 h-full max-h-[120px] shrink-0 flex items-center justify-center">
              <BannerDiorama gameId={focusedGame} active={stageHovered} compact />
            </div>
          </div>

          {/* 4 Chunky Selector Tiles */}
          <div className="grid grid-cols-4 gap-1.5">
            {GAME_IDS.map((id, idx) => {
              const gMeta = GAME_META[id];
              const isSel = id === focusedGame;
              const done = completions[id];
              return (
                <button
                  key={id}
                  type="button"
                  data-selected={isSel ? 'true' : 'false'}
                  onClick={(e) => {
                    if (isSel) {
                      handleLaunch(e, id);
                    } else {
                      playTap();
                      setFocusedGame(id);
                    }
                  }}
                  className="cartridge-key rounded-lg px-2 py-1.5 text-left cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono-num text-[9px] opacity-80">
                      0{idx + 1}
                    </span>
                    <span
                      className="w-2 h-2 rounded-full border border-black/30"
                      style={{
                        backgroundColor: done
                          ? '#8DD13E'
                          : isSel
                            ? '#FFFFFF'
                            : 'rgba(250,240,220,0.22)',
                      }}
                    />
                  </div>
                  <div className="font-display font-bold text-xs truncate mt-0.5">
                    {gMeta.title}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <Splash />
    </StrictMode>
  );
}
