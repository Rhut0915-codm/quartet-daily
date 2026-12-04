import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  canPlacePieces,
  computeShadows,
  generateShadowplayPuzzle,
  getNormalizedOffsets,
  getWorldVoxels,
  isShadowplaySolved,
  type PlacedPiece,
  type ShadowGrid,
} from '../../../shared/games/shadowplay';
import type { MedalTier } from '../../../shared/types';
import {
  playBlocked,
  playRotate,
  playTap,
  playVictory,
  playWoodClack,
} from '../../lib/audio';

type ShadowplayGameProps = {
  dateKey: string;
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

const ORIGIN_X = 180;
const ORIGIN_Y = 128;
const TW = 28;
const TH = 14;
const CH = 26;

function iso(x: number, y: number, z: number): { sx: number; sy: number } {
  return {
    sx: ORIGIN_X + (x - y) * TW,
    sy: ORIGIN_Y + (x + y) * TH - z * CH,
  };
}

function screenToFloorCell(
  svgX: number,
  svgY: number
): { fx: number; fy: number } | null {
  const dx = (svgX - ORIGIN_X) / TW;
  const dy = (svgY - ORIGIN_Y) / TH;
  const x = (dx + dy) / 2;
  const y = (dy - dx) / 2;
  const fx = Math.floor(x);
  const fy = Math.floor(y);
  if (fx < 0 || fx > 3 || fy < 0 || fy > 3) return null;
  return { fx, fy };
}

function pts(points: Array<{ sx: number; sy: number }>): string {
  return points.map((p) => `${p.sx.toFixed(1)},${p.sy.toFixed(1)}`).join(' ');
}

function countMatches(
  current: ShadowGrid,
  target: ShadowGrid
): { matched: number; total: number; extras: number } {
  let matched = 0;
  let total = 0;
  let extras = 0;
  for (let z = 0; z < 3; z++) {
    for (let c = 0; c < 4; c++) {
      const t = Boolean(target[z]?.[c]);
      const cur = Boolean(current[z]?.[c]);
      if (t) total++;
      if (t && cur) matched++;
      if (!t && cur) extras++;
    }
  }
  return { matched, total, extras };
}

function formatShadowAscii(grid: ShadowGrid): string {
  const rows: string[] = [];
  for (let z = 2; z >= 0; z--) {
    let line = '';
    for (let c = 0; c < 4; c++) {
      line += grid[z]?.[c] ? '■' : '□';
    }
    rows.push(line);
  }
  return rows.join('\n');
}

function PieceMiniGlyph({ piece }: { piece: PlacedPiece }) {
  const offsets = getNormalizedOffsets(piece.baseVoxels, piece.rot);
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
      {offsets.map((o, idx) => (
        <rect
          key={idx}
          x={4 + o.dx * 6}
          y={15 - o.dz * 5 - o.dy * 4}
          width="5"
          height="5"
          rx="1"
          fill={piece.color}
          stroke="#201C18"
          strokeWidth="0.9"
        />
      ))}
    </svg>
  );
}

export function ShadowplayGame({
  dateKey,
  onStatusChange,
  onComplete,
}: ShadowplayGameProps) {
  const puzzle = useMemo(() => generateShadowplayPuzzle(dateKey), [dateKey]);
  const [pieces, setPieces] = useState<PlacedPiece[]>(() => puzzle.initialPieces);
  const [undoStack, setUndoStack] = useState<PlacedPiece[][]>([]);
  const [selectedId, setSelectedId] = useState<string>(
    () => puzzle.initialPieces[0]?.id ?? 'step'
  );
  const [moves, setMoves] = useState(0);
  const [solved, setSolved] = useState(false);
  const [shakeBoard, setShakeBoard] = useState(false);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragCell, setDragCell] = useState<{ fx: number; fy: number } | null>(
    null
  );

  const svgRef = useRef<SVGSVGElement | null>(null);
  const [dragStartCell, setDragStartCell] = useState<{
    fx: number;
    fy: number;
  } | null>(null);

  useEffect(() => {
    onStatusChange(`Moves ${moves} · Par ${puzzle.par}`);
  }, [moves, puzzle.par, onStatusChange]);

  const { left: currentLeft, right: currentRight } = useMemo(
    () => computeShadows(pieces),
    [pieces]
  );

  const leftMatch = useMemo(
    () => countMatches(currentLeft, puzzle.targetLeft),
    [currentLeft, puzzle.targetLeft]
  );
  const rightMatch = useMemo(
    () => countMatches(currentRight, puzzle.targetRight),
    [currentRight, puzzle.targetRight]
  );

  const leftDone =
    leftMatch.matched === leftMatch.total && leftMatch.extras === 0;
  const rightDone =
    rightMatch.matched === rightMatch.total && rightMatch.extras === 0;

  const checkWin = useCallback(
    (nextPieces: PlacedPiece[], nextMoves: number) => {
      if (solved) return;
      if (
        isShadowplaySolved(nextPieces, puzzle.targetLeft, puzzle.targetRight)
      ) {
        setSolved(true);
        playVictory();
        const medal: MedalTier =
          nextMoves <= puzzle.par
            ? 'gold'
            : nextMoves <= puzzle.par + 3
              ? 'silver'
              : 'bronze';
        const score = Math.max(
          400,
          1000 - Math.max(0, nextMoves - puzzle.par) * 75
        );
        const leftTxt = formatShadowAscii(puzzle.targetLeft).split('\n');
        const rightTxt = formatShadowAscii(puzzle.targetRight).split('\n');
        const combinedGrid = leftTxt
          .map((l, idx) => `${l}  ${rightTxt[idx] ?? ''}`)
          .join('\n');

        window.setTimeout(() => {
          onComplete({
            score,
            medal,
            summaryText:
              nextMoves <= puzzle.par ? 'Crisp Silhouette!' : 'Walls Aligned',
            metricLabel: `${nextMoves} moves (Par ${puzzle.par})`,
            attempts: nextMoves,
            shareGrid: combinedGrid,
          });
        }, 380);
      }
    },
    [onComplete, puzzle.par, puzzle.targetLeft, puzzle.targetRight, solved]
  );

  const triggerBlocked = useCallback(() => {
    playBlocked();
    setShakeBoard(true);
    window.setTimeout(() => setShakeBoard(false), 280);
  }, []);

  const tryMovePiece = useCallback(
    (pieceId: string, nextX: number, nextY: number) => {
      if (solved) return;
      const current = pieces.find((p) => p.id === pieceId);
      if (!current || (current.x === nextX && current.y === nextY)) return;

      const candidate = pieces.map((p) =>
        p.id === pieceId ? { ...p, x: nextX, y: nextY } : p
      );
      if (!canPlacePieces(candidate)) {
        triggerBlocked();
        return;
      }
      playWoodClack();
      const nextMoves = moves + 1;
      setUndoStack((prev) => [...prev, pieces]);
      setPieces(candidate);
      setMoves(nextMoves);
      checkWin(candidate, nextMoves);
    },
    [checkWin, moves, pieces, solved, triggerBlocked]
  );

  const rotateSelected = useCallback(() => {
    if (solved) return;
    const current = pieces.find((p) => p.id === selectedId);
    if (!current) return;
    const nextRot = ((current.rot + 1) % 4) as 0 | 1 | 2 | 3;

    const shifts = [
      [0, 0],
      [-1, 0],
      [0, -1],
      [-1, -1],
      [1, 0],
      [0, 1],
    ] as const;

    for (const [dx, dy] of shifts) {
      const candidate = pieces.map((p) =>
        p.id === selectedId
          ? { ...p, rot: nextRot, x: p.x + dx, y: p.y + dy }
          : p
      );
      if (canPlacePieces(candidate)) {
        playRotate();
        const nextMoves = moves + 1;
        setUndoStack((prev) => [...prev, pieces]);
        setPieces(candidate);
        setMoves(nextMoves);
        checkWin(candidate, nextMoves);
        return;
      }
    }
    triggerBlocked();
  }, [checkWin, moves, pieces, selectedId, solved, triggerBlocked]);

  const handleUndoMove = () => {
    if (solved || undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    if (!prev) return;
    playTap();
    setUndoStack((s) => s.slice(0, -1));
    setPieces(prev);
    setMoves((m) => Math.max(0, m - 1));
  };

  const nudgeSelected = useCallback(
    (dx: number, dy: number) => {
      const current = pieces.find((p) => p.id === selectedId);
      if (!current) return;
      tryMovePiece(selectedId, current.x + dx, current.y + dy);
    },
    [pieces, selectedId, tryMovePiece]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (solved) return;
      if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        rotateSelected();
      } else if (e.key === 'ArrowUp' || e.key === 'w') {
        e.preventDefault();
        nudgeSelected(0, -1);
      } else if (e.key === 'ArrowDown' || e.key === 's') {
        e.preventDefault();
        nudgeSelected(0, 1);
      } else if (e.key === 'ArrowLeft' || e.key === 'a') {
        e.preventDefault();
        nudgeSelected(-1, 0);
      } else if (e.key === 'ArrowRight' || e.key === 'd') {
        e.preventDefault();
        nudgeSelected(1, 0);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [nudgeSelected, rotateSelected, solved]);

  const clientToSvgCell = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const svgX = ((clientX - rect.left) / rect.width) * 360;
    const svgY = ((clientY - rect.top) / rect.height) * 265;
    return screenToFloorCell(svgX, svgY);
  };

  const handlePointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!draggingId || solved) return;
    const cell = clientToSvgCell(e.clientX, e.clientY);
    setDragCell(cell);
  };

  const handlePointerUp = () => {
    const pieceId = draggingId;
    setDraggingId(null);
    const targetCell = dragCell;
    const startCell = dragStartCell;
    setDragStartCell(null);
    setDragCell(null);

    if (pieceId && targetCell && startCell) {
      if (targetCell.fx !== startCell.fx || targetCell.fy !== startCell.fy) {
        tryMovePiece(pieceId, targetCell.fx, targetCell.fy);
      }
    }
  };

  const sortedVoxels = useMemo(() => {
    const list: Array<{
      pieceId: string;
      x: number;
      y: number;
      z: number;
      color: string;
      shade: string;
      highlight: string;
      selected: boolean;
    }> = [];
    for (const piece of pieces) {
      const voxels = getWorldVoxels(piece);
      for (const v of voxels) {
        list.push({
          pieceId: piece.id,
          x: v.x,
          y: v.y,
          z: v.z,
          color: piece.color,
          shade: piece.shade,
          highlight: piece.highlight,
          selected: piece.id === selectedId,
        });
      }
    }
    list.sort((a, b) => a.x + a.y - (b.x + b.y) || a.z - b.z);
    return list;
  }, [pieces, selectedId]);

  const dragPreview = useMemo(() => {
    if (!dragCell || !draggingId) return null;
    const piece = pieces.find((p) => p.id === draggingId);
    if (!piece) return null;
    const offsets = getNormalizedOffsets(piece.baseVoxels, piece.rot);
    const cells = offsets.map((o) => ({
      x: dragCell.fx + o.dx,
      y: dragCell.fy + o.dy,
    }));
    const valid = canPlacePieces(
      pieces.map((p) =>
        p.id === piece.id ? { ...p, x: dragCell.fx, y: dragCell.fy } : p
      )
    );
    return { cells, valid };
  }, [dragCell, draggingId, pieces]);

  const selectedPiece = pieces.find((p) => p.id === selectedId);
  const selectedFootprint = useMemo(() => {
    if (!selectedPiece) return [];
    const offsets = getNormalizedOffsets(selectedPiece.baseVoxels, selectedPiece.rot);
    const seen = new Set<string>();
    const out: Array<{ x: number; y: number }> = [];
    for (const o of offsets) {
      const k = `${selectedPiece.x + o.dx},${selectedPiece.y + o.dy}`;
      if (!seen.has(k)) {
        seen.add(k);
        out.push({ x: selectedPiece.x + o.dx, y: selectedPiece.y + o.dy });
      }
    }
    return out;
  }, [selectedPiece]);

  return (
    <div className="w-full max-w-md flex flex-col items-center gap-2.5 select-none">
      {/* Stage card — Coral-rimmed dark cocoa projection box */}
      <div
        className={`w-full console-chassis rounded-2xl p-2.5 sm:p-3 ${
          shakeBoard ? 'animate-shake' : ''
        }`}
      >
        <div className="recessed-well rounded-xl p-2">
          <div className="flex items-center justify-between px-1 pb-1 text-[11px] font-mono-num text-[#E7BE83]">
            <span
              className={`px-2 py-0.5 rounded-md ${
                leftDone
                  ? 'bg-[#74A82B] text-white font-bold'
                  : 'bg-black/30 text-[#FAF0DC]'
              }`}
            >
              Left: {leftMatch.matched}/{leftMatch.total}
              {leftMatch.extras > 0 ? ` (+${leftMatch.extras})` : leftDone ? ' ✓' : ''}
            </span>
            <span className="hidden sm:inline text-[10px] tracking-wider uppercase opacity-75">
              Double-tap block to spin
            </span>
            <span
              className={`px-2 py-0.5 rounded-md ${
                rightDone
                  ? 'bg-[#74A82B] text-white font-bold'
                  : 'bg-black/30 text-[#FAF0DC]'
              }`}
            >
              Right: {rightMatch.matched}/{rightMatch.total}
              {rightMatch.extras > 0 ? ` (+${rightMatch.extras})` : rightDone ? ' ✓' : ''}
            </span>
          </div>

          <svg
            ref={svgRef}
            viewBox="0 0 360 265"
            className="w-full max-h-[44vh] touch-none"
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
          >
          <defs>
            <linearGradient id="stage-wall-l" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#264C72" />
              <stop offset="100%" stopColor="#1B3957" />
            </linearGradient>
            <linearGradient id="stage-wall-r" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#1E4163" />
              <stop offset="100%" stopColor="#152F49" />
            </linearGradient>
            <radialGradient id="stage-lamp" cx="50%" cy="62%" r="55%">
              <stop offset="0%" stopColor="#F5CA68" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#F5CA68" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Soft diorama stage shadow */}
          <polygon
            points={pts([
              iso(0, 4, -0.25),
              iso(4, 4, -0.25),
              iso(4, 0, -0.25),
              iso(0, 0, -0.25),
            ])}
            fill="rgba(10, 18, 28, 0.35)"
          />

          {/* Left Wall Base */}
          <polygon
            points={pts([
              iso(0, 0, 3),
              iso(0, 4, 3),
              iso(0, 4, 0),
              iso(0, 0, 0),
            ])}
            fill="url(#stage-wall-l)"
            stroke="#FAF4E6"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />

          {/* Right Wall Base */}
          <polygon
            points={pts([
              iso(0, 0, 3),
              iso(4, 0, 3),
              iso(4, 0, 0),
              iso(0, 0, 0),
            ])}
            fill="url(#stage-wall-r)"
            stroke="#FAF4E6"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />

          {/* Left Wall Target & Live Shadow Cells */}
          {[0, 1, 2].map((z) =>
            [0, 1, 2, 3].map((y) => {
              const isTarget = Boolean(puzzle.targetLeft[z]?.[y]);
              const isCast = Boolean(currentLeft[z]?.[y]);
              const p = pts([
                iso(0, y, z + 1),
                iso(0, y + 1, z + 1),
                iso(0, y + 1, z),
                iso(0, y, z),
              ]);
              let fill = 'transparent';
              let stroke = 'rgba(250,244,230,0.18)';
              let dash: string | undefined;
              let strokeW = 1;

              if (isTarget && isCast) {
                fill = '#59A679';
                stroke = '#FAF4E6';
                strokeW = 1.3;
              } else if (isTarget && !isCast) {
                fill = 'rgba(250, 244, 230, 0.14)';
                stroke = '#F5CA68';
                dash = '3 2';
                strokeW = 1.5;
              } else if (!isTarget && isCast) {
                fill = 'rgba(224, 96, 68, 0.56)';
                stroke = '#FFB4A2';
                strokeW = 1.25;
              }

              return (
                <polygon
                  key={`lw-${z}-${y}`}
                  points={p}
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={strokeW}
                  strokeDasharray={dash}
                />
              );
            })
          )}

          {/* Right Wall Target & Live Shadow Cells */}
          {[0, 1, 2].map((z) =>
            [0, 1, 2, 3].map((x) => {
              const isTarget = Boolean(puzzle.targetRight[z]?.[x]);
              const isCast = Boolean(currentRight[z]?.[x]);
              const p = pts([
                iso(x, 0, z + 1),
                iso(x + 1, 0, z + 1),
                iso(x + 1, 0, z),
                iso(x, 0, z),
              ]);
              let fill = 'transparent';
              let stroke = 'rgba(250,244,230,0.18)';
              let dash: string | undefined;
              let strokeW = 1;

              if (isTarget && isCast) {
                fill = '#59A679';
                stroke = '#FAF4E6';
                strokeW = 1.3;
              } else if (isTarget && !isCast) {
                fill = 'rgba(250, 244, 230, 0.14)';
                stroke = '#F5CA68';
                dash = '3 2';
                strokeW = 1.5;
              } else if (!isTarget && isCast) {
                fill = 'rgba(224, 96, 68, 0.56)';
                stroke = '#FFB4A2';
                strokeW = 1.25;
              }

              return (
                <polygon
                  key={`rw-${z}-${x}`}
                  points={p}
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={strokeW}
                  strokeDasharray={dash}
                />
              );
            })
          )}

          {/* Floor 4x4 Interactive Grid */}
          {[0, 1, 2, 3].map((y) =>
            [0, 1, 2, 3].map((x) => {
              const isPreview = dragPreview?.cells.some(
                (c) => c.x === x && c.y === y
              );
              let fill = (x + y) % 2 === 0 ? '#2B5780' : '#244A6E';
              if (isPreview) {
                fill = dragPreview?.valid ? '#4F8F6D' : '#A94432';
              }
              return (
                <polygon
                  key={`fl-${x}-${y}`}
                  points={pts([
                    iso(x, y, 0),
                    iso(x + 1, y, 0),
                    iso(x + 1, y + 1, 0),
                    iso(x, y + 1, 0),
                  ])}
                  fill={fill}
                  stroke="#FAF4E6"
                  strokeOpacity="0.65"
                  strokeWidth="1.15"
                  className="cursor-pointer transition-colors duration-100"
                  onClick={() => {
                    if (solved) return;
                    tryMovePiece(selectedId, x, y);
                  }}
                />
              );
            })
          )}

          {/* Warm ambient tabletop light glow */}
          <polygon
            points={pts([iso(0, 0, 0), iso(4, 0, 0), iso(4, 4, 0), iso(0, 4, 0)])}
            fill="url(#stage-lamp)"
            className="pointer-events-none"
          />

          {/* Soft floor shadow directly underneath lifted selected piece */}
          {selectedFootprint.map((cell) => (
            <polygon
              key={`sh-${cell.x}-${cell.y}`}
              points={pts([
                iso(cell.x + 0.08, cell.y + 0.08, 0),
                iso(cell.x + 0.92, cell.y + 0.08, 0),
                iso(cell.x + 0.92, cell.y + 0.92, 0),
                iso(cell.x + 0.08, cell.y + 0.92, 0),
              ])}
              fill="rgba(32, 28, 24, 0.24)"
              className="pointer-events-none"
            />
          ))}

          {/* Sorted 2.5D Wooden Voxels */}
          {sortedVoxels.map((v) => {
            const lift = v.selected ? 0.16 : 0;
            const z0 = v.z + lift;
            const z1 = v.z + 1 + lift;
            const topPts = pts([
              iso(v.x, v.y, z1),
              iso(v.x + 1, v.y, z1),
              iso(v.x + 1, v.y + 1, z1),
              iso(v.x, v.y + 1, z1),
            ]);
            const leftPts = pts([
              iso(v.x, v.y + 1, z1),
              iso(v.x + 1, v.y + 1, z1),
              iso(v.x + 1, v.y + 1, z0),
              iso(v.x, v.y + 1, z0),
            ]);
            const rightPts = pts([
              iso(v.x + 1, v.y, z1),
              iso(v.x + 1, v.y + 1, z1),
              iso(v.x + 1, v.y + 1, z0),
              iso(v.x + 1, v.y, z0),
            ]);

            // Subtle timber edge highlight along top ridge
            const ridgeA = iso(v.x + 0.15, v.y + 0.15, z1);
            const ridgeB = iso(v.x + 0.85, v.y + 0.15, z1);

            return (
              <g
                key={`vox-${v.pieceId}-${v.x}-${v.y}-${v.z}`}
                className="cursor-grab active:cursor-grabbing"
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  if (solved) return;
                  setSelectedId(v.pieceId);
                  rotateSelected();
                }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  if (solved) return;
                  if (selectedId !== v.pieceId) {
                    playTap();
                  }
                  setSelectedId(v.pieceId);
                  setDraggingId(v.pieceId);
                  const cell = clientToSvgCell(e.clientX, e.clientY);
                  setDragStartCell(cell ?? { fx: v.x, fy: v.y });
                  setDragCell(cell);
                }}
              >
                <polygon
                  points={leftPts}
                  fill={v.color}
                  stroke="#201C18"
                  strokeWidth={v.selected ? 1.8 : 1.3}
                  strokeLinejoin="round"
                />
                <polygon
                  points={rightPts}
                  fill={v.shade}
                  stroke="#201C18"
                  strokeWidth={v.selected ? 1.8 : 1.3}
                  strokeLinejoin="round"
                />
                <polygon
                  points={topPts}
                  fill={v.highlight}
                  stroke="#201C18"
                  strokeWidth={v.selected ? 1.8 : 1.3}
                  strokeLinejoin="round"
                />
                <line
                  x1={ridgeA.sx}
                  y1={ridgeA.sy}
                  x2={ridgeB.sx}
                  y2={ridgeB.sy}
                  stroke="rgba(255,253,248,0.45)"
                  strokeWidth="1.2"
                  strokeLinecap="round"
                />
              </g>
            );
          })}
        </svg>
        </div>
      </div>

      {/* Tactile Piece Selector & Controls */}
      <div className="w-full flex flex-col gap-2">
        <div className="grid grid-cols-4 gap-1.5">
          {pieces.map((p) => {
            const active = p.id === selectedId;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  playTap();
                  setSelectedId(p.id);
                }}
                className={`cartridge-key rounded-xl py-1.5 px-2 flex items-center justify-center gap-1.5 text-xs font-semibold cursor-pointer`}
                data-selected={active ? 'true' : 'false'}
              >
                <PieceMiniGlyph piece={p} />
                <span className="truncate">{p.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-2 console-chassis rounded-2xl p-2">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => nudgeSelected(-1, 0)}
              disabled={solved}
              className="press-btn w-8 h-8 rounded-lg text-xs font-bold cursor-pointer"
              aria-label="Move West"
            >
              ↖
            </button>
            <button
              type="button"
              onClick={() => nudgeSelected(0, 1)}
              disabled={solved}
              className="press-btn w-8 h-8 rounded-lg text-xs font-bold cursor-pointer"
              aria-label="Move South"
            >
              ↙
            </button>
            <button
              type="button"
              onClick={() => nudgeSelected(0, -1)}
              disabled={solved}
              className="press-btn w-8 h-8 rounded-lg text-xs font-bold cursor-pointer"
              aria-label="Move North"
            >
              ↗
            </button>
            <button
              type="button"
              onClick={() => nudgeSelected(1, 0)}
              disabled={solved}
              className="press-btn w-8 h-8 rounded-lg text-xs font-bold cursor-pointer"
              aria-label="Move East"
            >
              ↘
            </button>
          </div>

          <div className="text-[11px] text-(--ink-muted) text-center hidden sm:block">
            Drag or tap floor · <span className="font-mono-num">R</span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleUndoMove}
              disabled={solved || undoStack.length === 0}
              className="press-btn px-2.5 h-8 rounded-xl text-xs font-semibold cursor-pointer"
            >
              Undo
            </button>
            <button
              type="button"
              onClick={rotateSelected}
              disabled={solved}
              className="hw-action px-3.5 h-8 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <span>Rotate 90°</span>
              <span className="font-mono-num opacity-85">
                {selectedPiece ? `${selectedPiece.rot * 90}°` : ''}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
