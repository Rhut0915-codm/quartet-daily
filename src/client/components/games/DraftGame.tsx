import { useEffect, useMemo, useRef, useState } from 'react';
import {
  createInitialDraftGrid,
  evaluateDraftGrid,
  generateDraftPuzzle,
  previewPlacementDelta,
  type CellContent,
  type TerrainType,
} from '../../../shared/games/draft';
import type { MedalTier } from '../../../shared/types';
import { playTap, playVictory, playWoodClack } from '../../lib/audio';

type DraftGameProps = {
  dateKey: string;
  twoTapConfirm: boolean;
  onStatusChange: (label: string) => void;
  onComplete: (payload: {
    score: number;
    medal: MedalTier;
    summaryText: string;
    metricLabel: string;
    attempts: number;
    shareGrid: string;
  }) => void;
};

const TERRAIN_INFO: Record<
  TerrainType,
  { label: string; rule: string; bg: string; emoji: string }
> = {
  cottage: {
    label: 'Cottage',
    rule: '2 pts + 4 per distinct neighbor type',
    bg: '#F8E3DC',
    emoji: '🏠',
  },
  meadow: {
    label: 'Meadow',
    rule: '2 pts + 4 per Cottage + 2 if by River',
    bg: '#F7ECD3',
    emoji: '🌼',
  },
  pine: {
    label: 'Pine Grove',
    rule: '2 pts + 3 per adjacent Pine',
    bg: '#DFECE4',
    emoji: '🌲',
  },
  river: {
    label: 'Stream',
    rule: '2 pts + 3 per River (+6 edge-to-edge)',
    bg: '#DCE7F2',
    emoji: '🌊',
  },
};

function TileIllustration({ cell }: { cell: Exclude<CellContent, null> }) {
  if (cell === 'peak') {
    return (
      <svg viewBox="0 0 48 48" className="w-full h-full" aria-hidden="true">
        <ellipse cx="24" cy="39" rx="16" ry="3.5" fill="rgba(32,28,24,0.12)" />
        <polygon
          points="33,15 19,38 43,38"
          fill="#787166"
          stroke="#201C18"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <polygon
          points="22,9 6,38 38,38"
          fill="#9B9386"
          stroke="#201C18"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <polygon
          points="22,9 15,22 21,20 24,23 29,21"
          fill="#FFFDF8"
          stroke="#201C18"
          strokeWidth="1"
          strokeLinejoin="round"
        />
        <circle cx="11" cy="35" r="2.2" fill="#5D8E72" stroke="#201C18" strokeWidth="0.9" />
      </svg>
    );
  }
  if (cell === 'pine') {
    return (
      <svg viewBox="0 0 48 48" className="w-full h-full" aria-hidden="true">
        <ellipse cx="24" cy="40" rx="14" ry="3.5" fill="#BFD7C7" />
        <polygon
          points="34,13 24,31 42,31"
          fill="#2D523D"
          stroke="#201C18"
          strokeWidth="1.3"
          strokeLinejoin="round"
        />
        <rect x="31.5" y="31" width="3.5" height="6" fill="#6B440B" />
        <polygon
          points="21,8 10,25 32,25"
          fill="#54896A"
          stroke="#201C18"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <polygon
          points="21,16 8,34 34,34"
          fill="#3E6B52"
          stroke="#201C18"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <rect x="18.5" y="34" width="5" height="6.5" fill="#6B440B" stroke="#201C18" strokeWidth="1.1" />
      </svg>
    );
  }
  if (cell === 'cottage') {
    return (
      <svg viewBox="0 0 48 48" className="w-full h-full" aria-hidden="true">
        <ellipse cx="24" cy="40" rx="14" ry="3" fill="rgba(32,28,24,0.12)" />
        {/* Chimney + curling smoke */}
        <path d="M32,12 Q35,8 32,4" fill="none" stroke="#9A9185" strokeWidth="1.8" strokeLinecap="round" className="animate-smoke" />
        <rect x="29" y="12" width="4.5" height="8" fill="#7E2B19" stroke="#201C18" strokeWidth="1.1" />
        {/* Pitched roof */}
        <polygon
          points="24,10 8,24 40,24"
          fill="#C84B31"
          stroke="#201C18"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        {/* Cottage body */}
        <rect
          x="12"
          y="24"
          width="24"
          height="15"
          rx="1.5"
          fill="#FFFDF8"
          stroke="#201C18"
          strokeWidth="1.5"
        />
        {/* Door + warm lit window */}
        <rect x="21" y="29" width="6" height="10" fill="#8C5A3C" stroke="#201C18" strokeWidth="1.1" />
        <rect x="15" y="27" width="4" height="4.5" fill="#F4C95D" stroke="#201C18" strokeWidth="1" />
        <rect x="29" y="27" width="4" height="4.5" fill="#F4C95D" stroke="#201C18" strokeWidth="1" />
      </svg>
    );
  }
  if (cell === 'river') {
    return (
      <svg viewBox="0 0 48 48" className="w-full h-full" aria-hidden="true">
        <path
          d="M11,7 C29,16 13,29 36,41"
          fill="none"
          stroke="#2A4866"
          strokeWidth="11"
          strokeLinecap="round"
        />
        <path
          d="M11,7 C29,16 13,29 36,41"
          fill="none"
          stroke="#48739B"
          strokeWidth="7.5"
          strokeLinecap="round"
        />
        <path
          d="M11,7 C29,16 13,29 36,41"
          fill="none"
          stroke="#C2DCF3"
          strokeWidth="2.2"
          strokeDasharray="4 6"
          strokeLinecap="round"
        />
        <circle cx="34" cy="14" r="2.8" fill="#A59D90" stroke="#201C18" strokeWidth="1" />
        <circle cx="13" cy="34" r="2.4" fill="#B9B2A6" stroke="#201C18" strokeWidth="1" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 48 48" className="w-full h-full" aria-hidden="true">
      <path d="M8,37 Q24,28 40,37" fill="#CBE0B8" />
      <path d="M12,35 Q24,30 36,35" fill="none" stroke="#3E6B52" strokeWidth="2" strokeLinecap="round" />
      <circle cx="15" cy="23" r="4.8" fill="#F2C94C" stroke="#201C18" strokeWidth="1.2" />
      <circle cx="15" cy="23" r="1.5" fill="#8C5A3C" />
      <circle cx="32" cy="28" r="4.5" fill="#C84B31" stroke="#201C18" strokeWidth="1.2" />
      <circle cx="32" cy="28" r="1.4" fill="#F4C95D" />
      <circle cx="25" cy="14" r="3.8" fill="#FFFDF8" stroke="#201C18" strokeWidth="1.1" />
      <circle cx="25" cy="14" r="1.3" fill="#F2C94C" />
    </svg>
  );
}

export function DraftGame({
  dateKey,
  twoTapConfirm,
  onStatusChange,
  onComplete,
}: DraftGameProps) {
  const puzzle = useMemo(() => generateDraftPuzzle(dateKey), [dateKey]);
  const [grid, setGrid] = useState<CellContent[][]>(() =>
    createInitialDraftGrid(puzzle)
  );
  const [turnIndex, setTurnIndex] = useState(0);
  const [hoverCell, setHoverCell] = useState<{
    row: number;
    col: number;
  } | null>(null);
  const [pinnedCell, setPinnedCell] = useState<{
    row: number;
    col: number;
  } | null>(null);
  const [undoLeft, setUndoLeft] = useState(1);
  const [lastPlaced, setLastPlaced] = useState<{
    row: number;
    col: number;
    delta: number;
    key: number;
  } | null>(null);
  const [prevSnapshot, setPrevSnapshot] = useState<{
    grid: CellContent[][];
    turnIndex: number;
  } | null>(null);

  const completedRef = useRef(false);
  const lastPointerTypeRef = useRef<string>('mouse');

  const evaluation = useMemo(() => evaluateDraftGrid(grid), [grid]);
  const currentTile = puzzle.deck[turnIndex] ?? null;
  const nextTile = puzzle.deck[turnIndex + 1] ?? null;
  const activePreviewCell = pinnedCell ?? hoverCell;

  useEffect(() => {
    const step = Math.min(12, turnIndex + 1);
    onStatusChange(
      turnIndex >= 12
        ? `Final · ${evaluation.totalScore} pts`
        : `Tile ${step}/12 · ${evaluation.totalScore} pts`
    );
  }, [evaluation.totalScore, onStatusChange, turnIndex]);

  const breakdownMap = useMemo(() => {
    const m = new Map<string, number>();
    for (const item of evaluation.tileBreakdown) {
      m.set(`${item.row},${item.col}`, item.points);
    }
    return m;
  }, [evaluation.tileBreakdown]);

  const previewDelta = useMemo(() => {
    if (!activePreviewCell || !currentTile) return null;
    if (grid[activePreviewCell.row]?.[activePreviewCell.col] !== null)
      return null;
    return previewPlacementDelta(
      grid,
      activePreviewCell.row,
      activePreviewCell.col,
      currentTile
    );
  }, [activePreviewCell, currentTile, grid]);

  const placeAt = (row: number, col: number) => {
    if (!currentTile || completedRef.current) return;
    if (grid[row]?.[col] !== null) return;

    const delta = previewPlacementDelta(grid, row, col, currentTile);
    const snapshot = grid.map((r) => [...r]);
    setPrevSnapshot({ grid: snapshot, turnIndex });

    const nextGrid = grid.map((r, rIdx) =>
      r.map((cell, cIdx) => (rIdx === row && cIdx === col ? currentTile : cell))
    );
    const nextTurn = turnIndex + 1;
    playWoodClack();
    setGrid(nextGrid);
    setTurnIndex(nextTurn);
    setHoverCell(null);
    setPinnedCell(null);
    setLastPlaced({ row, col, delta, key: nextTurn });

    if (nextTurn >= puzzle.deck.length) {
      completedRef.current = true;
      const finalEval = evaluateDraftGrid(nextGrid);
      const total = finalEval.totalScore;
      const medal: MedalTier =
        total >= puzzle.thresholds.gold
          ? 'gold'
          : total >= puzzle.thresholds.silver
            ? 'silver'
            : 'bronze';
      const shareGrid = nextGrid
        .map((r) =>
          r
            .map((cell) => {
              if (cell === 'peak') return '⛰️';
              if (cell === null) return '⬜';
              return TERRAIN_INFO[cell].emoji;
            })
            .join('')
        )
        .join('\n');

      playVictory();
      window.setTimeout(() => {
        onComplete({
          score: total,
          medal,
          summaryText:
            medal === 'gold'
              ? 'Thriving Clearing!'
              : medal === 'silver'
                ? 'Balanced Valley'
                : 'Clearing Settled',
          metricLabel: `${total} pts (Gold ${puzzle.thresholds.gold}+)`,
          attempts: 12,
          shareGrid,
        });
      }, 420);
    }
  };

  const handleCellClick = (row: number, col: number) => {
    if (!currentTile || grid[row]?.[col] !== null) return;
    const isMouseDirect =
      !twoTapConfirm && lastPointerTypeRef.current === 'mouse';
    if (
      isMouseDirect ||
      (pinnedCell && pinnedCell.row === row && pinnedCell.col === col)
    ) {
      placeAt(row, col);
    } else {
      playTap();
      setPinnedCell({ row, col });
    }
  };

  const handleUndo = () => {
    if (!prevSnapshot || undoLeft <= 0 || completedRef.current) return;
    playTap();
    setGrid(prevSnapshot.grid);
    setTurnIndex(prevSnapshot.turnIndex);
    setPrevSnapshot(null);
    setUndoLeft(0);
    setHoverCell(null);
    setPinnedCell(null);
  };

  const currentInfo = currentTile ? TERRAIN_INFO[currentTile] : null;
  const goldProgress = Math.min(
    100,
    Math.round((evaluation.totalScore / puzzle.thresholds.gold) * 100)
  );

  return (
    <div className="w-full max-w-md flex flex-col items-center gap-2.5 select-none">
      {/* Rank Target Strip */}
      <div className="w-full console-chassis rounded-xl px-3 py-1.5 flex items-center justify-between gap-3">
        <div className="flex-1">
          <div className="h-2.5 w-full recessed-well rounded-full overflow-hidden">
            <div
              className="h-full bg-[#74A82B] transition-all duration-300"
              style={{ width: `${goldProgress}%` }}
            />
          </div>
        </div>
        <div className="font-mono-num text-[11px] text-(--ink-muted) shrink-0">
          Silver <strong>{puzzle.thresholds.silver}</strong> · Gold{' '}
          <strong className="text-[#E28D1D]">{puzzle.thresholds.gold}</strong>
        </div>
      </div>

      {/* 4x4 Recessed Ceramic Survey Board */}
      <div className="w-full max-w-[326px] sm:max-w-[356px] console-chassis rounded-2xl p-2 sm:p-2.5 flex flex-col gap-1">
        <div className="grid grid-cols-4 pl-4 text-center font-mono-num text-[9.5px] font-bold text-(--ink-muted) tracking-widest">
          <span>A</span>
          <span>B</span>
          <span>C</span>
          <span>D</span>
        </div>
        <div className="flex items-stretch gap-1">
          <div className="flex flex-col justify-around font-mono-num text-[9.5px] font-bold text-(--ink-muted) pr-0.5">
            <span>1</span>
            <span>2</span>
            <span>3</span>
            <span>4</span>
          </div>
          <div
            className="flex-1 aspect-square grid grid-cols-4 grid-rows-4 gap-2"
            onMouseLeave={() => setHoverCell(null)}
          >
            {grid.map((rowArr, rIdx) =>
              rowArr.map((cell, cIdx) => {
                const isPreview =
                  activePreviewCell?.row === rIdx &&
                  activePreviewCell?.col === cIdx;
                const isNeighborOfPreview =
                  activePreviewCell !== null &&
                  cell !== null &&
                  Math.abs(activePreviewCell.row - rIdx) +
                    Math.abs(activePreviewCell.col - cIdx) ===
                    1;
                const tilePts = breakdownMap.get(`${rIdx},${cIdx}`);
                const justPlaced =
                  lastPlaced?.row === rIdx && lastPlaced?.col === cIdx;
                const bgColor =
                  cell === 'peak'
                    ? '#DFD7C8'
                    : cell
                      ? TERRAIN_INFO[cell].bg
                      : isPreview && currentInfo
                        ? currentInfo.bg
                        : undefined;

                const rightCell = cIdx < 3 ? grid[rIdx]?.[cIdx + 1] ?? null : null;
                const bottomCell = rIdx < 3 ? grid[rIdx + 1]?.[cIdx] ?? null : null;
                const riverRight = cell === 'river' && rightCell === 'river';
                const riverBottom = cell === 'river' && bottomCell === 'river';
                const pathRight =
                  (cell === 'cottage' && rightCell !== null && rightCell !== 'peak') ||
                  (rightCell === 'cottage' && cell !== null && cell !== 'peak');
                const pathBottom =
                  (cell === 'cottage' && bottomCell !== null && bottomCell !== 'peak') ||
                  (bottomCell === 'cottage' && cell !== null && cell !== 'peak');

                return (
                  <button
                    key={`${rIdx}-${cIdx}-${justPlaced ? lastPlaced?.key : 's'}`}
                    type="button"
                    onPointerDown={(e) => {
                      lastPointerTypeRef.current = e.pointerType || 'mouse';
                    }}
                    onMouseEnter={() => {
                      if (cell === null && currentTile) {
                        setHoverCell({ row: rIdx, col: cIdx });
                      }
                    }}
                    onClick={() => handleCellClick(rIdx, cIdx)}
                    disabled={cell !== null || !currentTile}
                    className={`relative rounded-xl flex items-center justify-center p-1 transition-all duration-150 ${
                      cell === null && currentTile
                        ? 'recessed-well cursor-pointer hover:brightness-95'
                        : 'cursor-default shadow-[0_3px_0_rgba(0,0,0,0.16),0_4px_8px_rgba(0,0,0,0.1)] border border-black/15'
                    } ${isPreview ? 'ring-2 ring-[#2C6B4F] scale-[1.03]' : ''} ${
                      isNeighborOfPreview ? 'ring-2 ring-[#C48824]/70' : ''
                    } ${justPlaced ? 'animate-pop-spring' : ''}`}
                    style={bgColor ? { backgroundColor: bgColor } : undefined}
                  >
                    {riverRight && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute -right-2.5 top-1/2 -translate-y-1/2 w-3 h-2 bg-[#48739B] z-10"
                      />
                    )}
                    {riverBottom && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute -bottom-3 left-1/2 -translate-x-1/2 w-2 h-3 bg-[#48739B] z-10"
                      />
                    )}
                    {!riverRight && pathRight && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute -right-2.5 top-1/2 -translate-y-1/2 w-3 h-1 bg-[#B88D63] z-10"
                      />
                    )}
                    {!riverBottom && pathBottom && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute -bottom-3 left-1/2 -translate-x-1/2 w-1 h-3 bg-[#B88D63] z-10"
                      />
                    )}

                    {cell ? (
                      <TileIllustration cell={cell} />
                    ) : isPreview && currentTile ? (
                      <div className="w-full h-full opacity-55">
                        <TileIllustration cell={currentTile} />
                      </div>
                    ) : null}

                    {typeof tilePts === 'number' && (
                      <span className="absolute -bottom-1 -right-1 lcd-pill font-mono-num text-[9px] font-bold px-1 rounded leading-tight z-20">
                        {tilePts}
                      </span>
                    )}

                    {isPreview && previewDelta !== null && (
                      <span className="absolute top-1 right-1 bg-[#2C6B4F] text-white font-mono-num text-[10px] font-bold px-1.5 py-0.5 rounded-md shadow z-20">
                        +{previewDelta}
                      </span>
                    )}

                    {justPlaced && lastPlaced && (
                      <span
                        key={lastPlaced.key}
                        className="animate-float-score pointer-events-none absolute top-1 left-1/2 -translate-x-1/2 bg-[#C94429] text-white font-mono-num text-[11px] font-bold px-1.5 py-0.5 rounded-md shadow z-20"
                      >
                        +{lastPlaced.delta}
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Active Tile Dock */}
      <div className="w-full console-chassis rounded-2xl p-2.5 flex items-center justify-between gap-2.5">
        {currentTile && currentInfo ? (
          <>
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className="w-12 h-12 rounded-xl border border-black/15 shadow-[0_3px_0_rgba(0,0,0,0.16)] p-1 shrink-0"
                style={{ backgroundColor: currentInfo.bg }}
              >
                <TileIllustration cell={currentTile} />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-display font-bold text-sm">
                    {currentInfo.label}
                  </span>
                  {pinnedCell && (
                    <button
                      type="button"
                      onClick={() => placeAt(pinnedCell.row, pinnedCell.col)}
                      className="hw-action text-[11px] font-bold px-2 py-0.5 rounded-lg cursor-pointer"
                    >
                      Place +{previewDelta ?? 0}
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-(--ink-muted) truncate">
                  {currentInfo.rule}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {nextTile && (
                <div className="flex flex-col items-center">
                  <span className="text-[9px] font-mono-num uppercase text-(--ink-muted)">
                    Next
                  </span>
                  <div
                    className="w-8 h-8 rounded-lg border border-black/15 p-0.5"
                    style={{ backgroundColor: TERRAIN_INFO[nextTile].bg }}
                  >
                    <TileIllustration cell={nextTile} />
                  </div>
                </div>
              )}
              <button
                type="button"
                onClick={handleUndo}
                disabled={undoLeft <= 0 || !prevSnapshot}
                className="press-btn rounded-xl px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer"
                title="Undo last placement (1 per round)"
              >
                Undo ({undoLeft})
              </button>
            </div>
          </>
        ) : (
          <div className="w-full text-center font-mono-num text-xs text-(--ink-muted) py-1">
            All 12 tiles placed · Channel bonus: +{evaluation.channelBonus}
          </div>
        )}
      </div>

      {/* Compact inline synergy legend */}
      <div className="w-full grid grid-cols-4 gap-1 text-center font-mono-num text-[9.5px] sm:text-[10px]">
        <div className="cream-well rounded-lg py-1 px-0.5 truncate">
          🏠 +4 diff
        </div>
        <div className="cream-well rounded-lg py-1 px-0.5 truncate">
          🌼 +4🏠/+2
        </div>
        <div className="cream-well rounded-lg py-1 px-0.5 truncate">
          🌲 +3🌲
        </div>
        <div className="cream-well rounded-lg py-1 px-0.5 truncate">
          🌊 +3🌊/+6
        </div>
      </div>
    </div>
  );
}
