import { useEffect, useMemo, useRef, useState } from 'react';
import {
  computeFulcrumTilt,
  generateFulcrumPuzzle,
  NOTCHES,
  type ArtifactMaterial,
} from '../../../shared/games/fulcrum';
import type { MedalTier } from '../../../shared/types';
import {
  playScaleSettle,
  playTap,
  playVictory,
  playWoodClack,
} from '../../lib/audio';

type FulcrumGameProps = {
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

type WeighAttempt = {
  attempt: number;
  angleDeg: number;
  placements: Record<string, number>;
};

const MATERIAL_STYLE: Record<
  ArtifactMaterial,
  { fill: string; stroke: string; tag: string }
> = {
  cork: { fill: '#E6C69E', stroke: '#7A542B', tag: 'Light' },
  oak: { fill: '#9A633C', stroke: '#4A2B16', tag: 'Med' },
  brass: { fill: '#E0A53C', stroke: '#63430B', tag: 'Heavy' },
};

function notchToX(notch: number): number {
  return 180 + notch * 20;
}

export function FulcrumGame({
  dateKey,
  onStatusChange,
  onComplete,
}: FulcrumGameProps) {
  const puzzle = useMemo(() => generateFulcrumPuzzle(dateKey), [dateKey]);
  const [placements, setPlacements] = useState<Record<string, number>>({});
  const [selectedId, setSelectedId] = useState<string>(
    () => puzzle.artifacts[0]?.id ?? 'cork'
  );
  const [history, setHistory] = useState<WeighAttempt[]>([]);
  const [displayAngle, setDisplayAngle] = useState<number>(
    puzzle.initialAngleDeg
  );
  const [settledAngle, setSettledAngle] = useState<number>(
    puzzle.initialAngleDeg
  );
  const [weighing, setWeighing] = useState(false);

  const animRef = useRef<number | null>(null);
  const completedRef = useRef(false);

  useEffect(() => {
    onStatusChange(
      `Drops ${history.length}/${puzzle.maxAttempts} · ${Math.abs(settledAngle).toFixed(1)}°`
    );
  }, [history.length, onStatusChange, puzzle.maxAttempts, settledAngle]);

  useEffect(() => {
    return () => {
      if (animRef.current !== null) cancelAnimationFrame(animRef.current);
    };
  }, []);

  const anchorNotchSet = useMemo(() => {
    const s = new Set<number>();
    for (const a of puzzle.anchors) s.add(a.notch);
    return s;
  }, [puzzle.anchors]);

  const anchorTorque = useMemo(
    () =>
      puzzle.anchors.reduce((sum, a) => sum + a.mass * a.notch, 0),
    [puzzle.anchors]
  );

  const placedCount = puzzle.artifacts.filter(
    (a) => typeof placements[a.id] === 'number'
  ).length;
  const allPlaced = placedCount === puzzle.artifacts.length;

  const finishWithBest = (attemptsList: WeighAttempt[]) => {
    if (completedRef.current) return;
    completedRef.current = true;
    const best = attemptsList.reduce((acc, cur) =>
      Math.abs(cur.angleDeg) < Math.abs(acc.angleDeg) ? cur : acc
    );
    const absDeg = Math.abs(best.angleDeg);
    const medal: MedalTier =
      absDeg <= 0.15 ? 'gold' : absDeg <= 1.5 ? 'silver' : 'bronze';
    const score = Math.max(
      350,
      Math.round(1000 - absDeg * 95 - (attemptsList.length - 1) * 45)
    );
    const logGrid = attemptsList
      .map(
        (h) =>
          `#${h.attempt}: ${Math.abs(h.angleDeg).toFixed(1)}° ${
            h.angleDeg === 0 ? '⚖️' : h.angleDeg < 0 ? '↙' : '↘'
          }`
      )
      .join('  ');

    playVictory();
    window.setTimeout(() => {
      onComplete({
        score,
        medal,
        summaryText:
          absDeg <= 0.15
            ? 'Dead Level Balance!'
            : absDeg <= 1.5
              ? 'Steady Calibration'
              : 'Scale Settled',
        metricLabel: `Best tilt ${absDeg.toFixed(1)}° in ${attemptsList.length}/${puzzle.maxAttempts} drop${attemptsList.length === 1 ? '' : 's'}`,
        attempts: attemptsList.length,
        shareGrid: logGrid,
      });
    }, 420);
  };

  const assignNotch = (notch: number) => {
    if (weighing || completedRef.current) return;
    if (anchorNotchSet.has(notch)) return;

    const occupant = puzzle.artifacts.find((a) => placements[a.id] === notch);
    playWoodClack();

    setPlacements((prev) => {
      const next = { ...prev };
      const prevNotchOfSelected = next[selectedId];
      if (occupant && occupant.id !== selectedId) {
        if (typeof prevNotchOfSelected === 'number') {
          next[occupant.id] = prevNotchOfSelected;
        } else {
          delete next[occupant.id];
        }
      }
      next[selectedId] = notch;
      return next;
    });

    const nextUnplaced = puzzle.artifacts.find(
      (a) => a.id !== selectedId && typeof placements[a.id] !== 'number'
    );
    if (nextUnplaced) {
      setSelectedId(nextUnplaced.id);
    }
  };

  const runWeighDrop = () => {
    if (!allPlaced || weighing || completedRef.current) return;
    playTap();
    setWeighing(true);

    const { angleDeg: targetAngle } = computeFulcrumTilt(puzzle, placements);
    const startAngle = displayAngle;
    const startTime = performance.now();
    const durationMs = 950;

    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / durationMs);
      const decay = Math.exp(-5.2 * t);
      const osc = Math.cos(t * Math.PI * 3.5);
      const cur = targetAngle + (startAngle - targetAngle) * decay * osc;
      setDisplayAngle(cur);

      if (t < 1) {
        animRef.current = requestAnimationFrame(step);
        return;
      }

      setDisplayAngle(targetAngle);
      setSettledAngle(targetAngle);
      setWeighing(false);
      const isExact = Math.abs(targetAngle) <= 0.15;
      playScaleSettle(isExact);

      const nextEntry: WeighAttempt = {
        attempt: history.length + 1,
        angleDeg: targetAngle,
        placements: { ...placements },
      };
      const nextHistory = [...history, nextEntry];
      setHistory(nextHistory);

      if (isExact || nextHistory.length >= puzzle.maxAttempts) {
        finishWithBest(nextHistory);
      }
    };

    animRef.current = requestAnimationFrame(step);
  };

  const tiltLabel =
    Math.abs(settledAngle) <= 0.15
      ? '0.0° LEVEL'
      : `${Math.abs(settledAngle).toFixed(1)}° ${settledAngle < 0 ? 'LEFT' : 'RIGHT'}`;

  // Spirit level bubble position inside central vial (-12..+12 px)
  const bubbleOffset = Math.max(-11, Math.min(11, -displayAngle * 0.45));
  const isLevel = Math.abs(displayAngle) <= 0.6;

  return (
    <div className="w-full max-w-md flex flex-col items-center gap-2.5 select-none">
      {/* Calibration Stage */}
      <div className="w-full console-chassis rounded-2xl p-2.5 sm:p-3">
        <div className="flex items-center justify-between px-1 pb-1">
          <div className="flex items-center gap-1.5">
            {[0, 1, 2].map((idx) => {
              const item = history[idx];
              return (
                <span
                  key={idx}
                  className={`font-mono-num text-[11px] px-2 py-0.5 rounded-md ${
                    item
                      ? Math.abs(item.angleDeg) <= 0.15
                        ? 'bg-[#74A82B] text-white font-bold'
                        : 'lcd-pill'
                      : 'cream-well text-(--ink-muted)'
                  }`}
                >
                  {item
                    ? `#${item.attempt} ${Math.abs(item.angleDeg).toFixed(1)}°`
                    : `#${idx + 1} —`}
                </span>
              );
            })}
          </div>
          <span
            className={`font-mono-num text-xs font-bold px-2.5 py-0.5 rounded-md ${
              Math.abs(settledAngle) <= 0.15
                ? 'bg-[#74A82B] text-white'
                : 'lcd-pill'
            }`}
          >
            {tiltLabel}
          </span>
        </div>

        <div className="cream-well rounded-xl p-1.5 mt-1">
          <svg viewBox="0 0 360 220" className="w-full max-h-[42vh]">
          <defs>
            <linearGradient id="fulc-brass" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#F6D172" />
              <stop offset="55%" stopColor="#C98E2B" />
              <stop offset="100%" stopColor="#8E5F13" />
            </linearGradient>
            <linearGradient id="fulc-wood" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#9B6644" />
              <stop offset="100%" stopColor="#6E442A" />
            </linearGradient>
          </defs>

          {/* Calibrated protractor dial arc behind pivot */}
          <path
            d="M 124 112 A 56 56 0 0 1 236 112"
            fill="none"
            stroke="rgba(32, 28, 24, 0.15)"
            strokeWidth="1.5"
          />
          {[-30, -15, 0, 15, 30].map((deg) => {
            const rad = ((deg - 90) * Math.PI) / 180;
            const x1 = 180 + Math.cos(rad) * 52;
            const y1 = 112 + Math.sin(rad) * 52;
            const x2 = 180 + Math.cos(rad) * 58;
            const y2 = 112 + Math.sin(rad) * 58;
            return (
              <line
                key={deg}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={deg === 0 ? '#3E6B52' : 'rgba(32,28,24,0.35)'}
                strokeWidth={deg === 0 ? 2.4 : 1.3}
                strokeLinecap="round"
              />
            );
          })}
          <line
            x1="28"
            y1="112"
            x2="332"
            y2="112"
            stroke="rgba(32, 28, 24, 0.14)"
            strokeWidth="1.2"
            strokeDasharray="4 4"
          />

          {/* Pedestal base with engraved brass nameplate */}
          <ellipse cx="180" cy="204" rx="94" ry="4" fill="rgba(32,28,24,0.12)" />
          <rect
            x="92"
            y="186"
            width="176"
            height="16"
            rx="6"
            fill="url(#fulc-wood)"
            stroke="#201C18"
            strokeWidth="1.7"
          />
          <polygon
            points="180,116 154,186 206,186"
            fill="url(#fulc-brass)"
            stroke="#201C18"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          {/* Plumb bob suspended down center pillar */}
          <g
            style={{
              transform: `rotate(${(-displayAngle * 0.45).toFixed(2)}deg)`,
              transformOrigin: '180px 116px',
            }}
          >
            <line
              x1="180"
              y1="120"
              x2="180"
              y2="173"
              stroke="#201C18"
              strokeWidth="1.3"
            />
            <polygon
              points="180,180 175.5,171 184.5,171"
              fill="#F6D172"
              stroke="#201C18"
              strokeWidth="1.2"
            />
          </g>
          <circle cx="180" cy="116" r="5" fill="#201C18" />

          {/* Tilting beam, spirit level, & perched weights */}
          <g
            style={{
              transform: `rotate(${displayAngle.toFixed(2)}deg)`,
              transformOrigin: '180px 114px',
            }}
          >
            {/* Swinging pointer needle upward into dial */}
            <line
              x1="180"
              y1="108"
              x2="180"
              y2="68"
              stroke="#C84B31"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <circle cx="180" cy="68" r="2.2" fill="#C84B31" />

            {/* Beam body */}
            <rect
              x="24"
              y="108"
              width="312"
              height="11"
              rx="5.5"
              fill="#F3EBDA"
              stroke="#201C18"
              strokeWidth="1.8"
            />
            <line
              x1="30"
              y1="111"
              x2="330"
              y2="111"
              stroke="rgba(255,255,255,0.75)"
              strokeWidth="1.2"
            />

            {/* Spirit level vial at center */}
            <rect
              x="164"
              y="109.5"
              width="32"
              height="8"
              rx="4"
              fill="#DCEAE1"
              stroke="#201C18"
              strokeWidth="1.1"
            />
            <circle
              cx={180 + bubbleOffset}
              cy="113.5"
              r="3"
              fill={isLevel ? '#3E6B52' : '#96BEA6'}
            />
            <line x1="176" y1="109.5" x2="176" y2="117.5" stroke="#201C18" strokeWidth="0.8" />
            <line x1="184" y1="109.5" x2="184" y2="117.5" stroke="#201C18" strokeWidth="0.8" />

            {/* Notch pegs */}
            {NOTCHES.map((notch) => {
              const x = notchToX(notch);
              const isAnchor = anchorNotchSet.has(notch);
              const playerHere = puzzle.artifacts.find(
                (a) => placements[a.id] === notch
              );
              return (
                <g
                  key={notch}
                  className={isAnchor ? 'cursor-not-allowed' : 'cursor-pointer'}
                  onClick={() => assignNotch(notch)}
                >
                  <rect
                    x={x - 9.5}
                    y="58"
                    width="19"
                    height="76"
                    fill="transparent"
                  />
                  <line
                    x1={x}
                    y1="103"
                    x2={x}
                    y2="112"
                    stroke="#201C18"
                    strokeWidth="1.8"
                  />
                  <text
                    x={x}
                    y="132"
                    textAnchor="middle"
                    fontSize="8.5"
                    fontWeight="700"
                    fill={playerHere ? '#C84B31' : '#655C51'}
                    fontFamily="JetBrains Mono Variable, monospace"
                  >
                    {notch > 0 ? `+${notch}` : notch}
                  </text>
                </g>
              );
            })}

            {/* Fixed anchor artifacts with engraved mass */}
            {puzzle.anchors.map((anchor) => {
              const x = notchToX(anchor.notch);
              const st = MATERIAL_STYLE[anchor.material];
              return (
                <g key={anchor.id}>
                  <rect
                    x={x - 10}
                    y="78"
                    width="20"
                    height="26"
                    rx="3"
                    fill={st.fill}
                    stroke="#201C18"
                    strokeWidth="1.5"
                  />
                  <line
                    x1={x - 7}
                    y1="81"
                    x2={x + 7}
                    y2="81"
                    stroke="rgba(255,255,255,0.45)"
                    strokeWidth="1"
                  />
                  <text
                    x={x}
                    y="95"
                    textAnchor="middle"
                    fontSize="9"
                    fontWeight="700"
                    fill="#201C18"
                    fontFamily="JetBrains Mono Variable, monospace"
                  >
                    {anchor.mass}
                  </text>
                </g>
              );
            })}

            {/* Placed player mystery artifacts */}
            {puzzle.artifacts.map((art) => {
              const notch = placements[art.id];
              if (typeof notch !== 'number') return null;
              const x = notchToX(notch);
              const st = MATERIAL_STYLE[art.material];
              const isSel = art.id === selectedId;
              return (
                <g
                  key={art.id}
                  className="cursor-pointer"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (weighing) return;
                    playTap();
                    setSelectedId(art.id);
                  }}
                >
                  {art.material === 'cork' && (
                    <g>
                      <polygon
                        points={`${x - 8},104 ${x - 9.5},87 ${x + 9.5},87 ${x + 8},104`}
                        fill={st.fill}
                        stroke={isSel ? '#C84B31' : '#201C18'}
                        strokeWidth={isSel ? 2.4 : 1.5}
                        strokeLinejoin="round"
                      />
                      <circle cx={x - 3} cy="93" r="1" fill="#7A542B" />
                      <circle cx={x + 3} cy="98" r="1" fill="#7A542B" />
                    </g>
                  )}
                  {art.material === 'oak' && (
                    <g>
                      <rect
                        x={x - 10}
                        y="81"
                        width="20"
                        height="23"
                        rx="3.5"
                        fill={st.fill}
                        stroke={isSel ? '#C84B31' : '#201C18'}
                        strokeWidth={isSel ? 2.4 : 1.5}
                      />
                      <line
                        x1={x - 6}
                        y1="88"
                        x2={x + 6}
                        y2="88"
                        stroke="rgba(32,28,24,0.3)"
                        strokeWidth="1"
                      />
                      <line
                        x1={x - 5}
                        y1="96"
                        x2={x + 5}
                        y2="96"
                        stroke="rgba(32,28,24,0.3)"
                        strokeWidth="1"
                      />
                    </g>
                  )}
                  {art.material === 'brass' && (
                    <g>
                      <circle
                        cx={x}
                        cy="72"
                        r="3.2"
                        fill="none"
                        stroke="#201C18"
                        strokeWidth="1.5"
                      />
                      <polygon
                        points={`${x - 11.5},104 ${x - 8},75 ${x + 8},75 ${x + 11.5},104`}
                        fill="url(#fulc-brass)"
                        stroke={isSel ? '#C84B31' : '#201C18'}
                        strokeWidth={isSel ? 2.4 : 1.5}
                        strokeLinejoin="round"
                      />
                    </g>
                  )}
                </g>
              );
            })}
          </g>
        </svg>
        </div>
      </div>

      {/* Mystery Artifact Tray & Action Controls */}
      <div className="w-full flex flex-col gap-2">
        <div className="grid grid-cols-3 gap-2">
          {puzzle.artifacts.map((art) => {
            const notch = placements[art.id];
            const isSelected = art.id === selectedId;
            const st = MATERIAL_STYLE[art.material];
            return (
              <button
                key={art.id}
                type="button"
                disabled={weighing}
                data-selected={isSelected ? 'true' : 'false'}
                onClick={() => {
                  playTap();
                  setSelectedId(art.id);
                }}
                className="cartridge-key rounded-xl p-2 flex items-center justify-between gap-2 cursor-pointer"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-4 h-4 rounded-sm border border-black/20 shrink-0"
                    style={{ backgroundColor: st.fill }}
                  />
                  <div className="text-left min-w-0">
                    <div className="text-xs font-bold leading-tight">
                      {art.label}
                    </div>
                    <div className="text-[10px] text-(--ink-muted)">
                      {st.tag}
                    </div>
                  </div>
                </div>
                <span className="font-mono-num text-[11px] font-bold">
                  {typeof notch === 'number'
                    ? notch > 0
                      ? `+${notch}`
                      : notch
                    : '—'}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-2 console-chassis rounded-2xl p-2">
          <div className="flex flex-col pl-1">
            <span className="text-[11px] text-(--ink-muted)">
              {allPlaced
                ? 'Tap any peg to reposition'
                : `Pick a weight & tap a peg (${placedCount}/3)`}
            </span>
            <span className="font-mono-num text-[10px] text-(--ink-muted)">
              Fixed torque: {Math.abs(anchorTorque)} {anchorTorque < 0 ? 'Left' : 'Right'}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {history.length > 0 && history.length < puzzle.maxAttempts && (
              <button
                type="button"
                disabled={weighing}
                onClick={() => finishWithBest(history)}
                className="press-btn h-8 px-2.5 rounded-xl text-xs font-semibold cursor-pointer"
              >
                Lock Score
              </button>
            )}
            <button
              type="button"
              disabled={!allPlaced || weighing}
              onClick={runWeighDrop}
              className="hw-action h-8 px-4 rounded-xl text-xs font-extrabold cursor-pointer"
            >
              {weighing ? 'Settling…' : 'Release Latch'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
