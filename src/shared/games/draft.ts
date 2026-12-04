import { createRng, shuffleWithRng } from '../daily';

export type TerrainType = 'cottage' | 'meadow' | 'pine' | 'river';
export type CellContent = TerrainType | 'peak' | null;

export type DraftPuzzle = {
  dateKey: string;
  peaks: Array<{ row: number; col: number }>;
  deck: TerrainType[];
  thresholds: {
    bronze: number;
    silver: number;
    gold: number;
  };
};

export type TileBreakdown = {
  row: number;
  col: number;
  terrain: TerrainType;
  points: number;
  reason: string;
};

export type DraftEvaluation = {
  totalScore: number;
  channelBonus: number;
  tileBreakdown: TileBreakdown[];
};

const GRID_SIZE = 4;

export function createInitialDraftGrid(puzzle: DraftPuzzle): CellContent[][] {
  const grid: CellContent[][] = Array.from({ length: GRID_SIZE }, () =>
    Array.from({ length: GRID_SIZE }, () => null)
  );
  for (const peak of puzzle.peaks) {
    const row = grid[peak.row];
    if (row) {
      row[peak.col] = 'peak';
    }
  }
  return grid;
}

function getNeighbors(
  grid: readonly (readonly CellContent[])[],
  row: number,
  col: number
): CellContent[] {
  const deltas = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ] as const;
  const out: CellContent[] = [];
  for (const [dr, dc] of deltas) {
    const r = row + dr;
    const c = col + dc;
    if (r >= 0 && r < GRID_SIZE && c >= 0 && c < GRID_SIZE) {
      out.push(grid[r]?.[c] ?? null);
    }
  }
  return out;
}

function computeRiverChannelBonus(grid: readonly (readonly CellContent[])[]): {
  bonus: number;
  channelCells: Set<string>;
} {
  const visited = new Set<string>();
  let bonus = 0;
  const channelCells = new Set<string>();

  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      const key = `${r},${c}`;
      if (grid[r]?.[c] !== 'river' || visited.has(key)) continue;

      const queue: Array<[number, number]> = [[r, c]];
      const component: Array<[number, number]> = [];
      visited.add(key);

      let touchesTop = false;
      let touchesBottom = false;
      let touchesLeft = false;
      let touchesRight = false;

      while (queue.length > 0) {
        const next = queue.shift();
        if (!next) break;
        const [cr, cc] = next;
        component.push([cr, cc]);
        if (cr === 0) touchesTop = true;
        if (cr === GRID_SIZE - 1) touchesBottom = true;
        if (cc === 0) touchesLeft = true;
        if (cc === GRID_SIZE - 1) touchesRight = true;

        const dirs = [
          [-1, 0],
          [1, 0],
          [0, -1],
          [0, 1],
        ] as const;
        for (const [dr, dc] of dirs) {
          const nr = cr + dr;
          const nc = cc + dc;
          const nKey = `${nr},${nc}`;
          if (
            nr >= 0 &&
            nr < GRID_SIZE &&
            nc >= 0 &&
            nc < GRID_SIZE &&
            !visited.has(nKey) &&
            grid[nr]?.[nc] === 'river'
          ) {
            visited.add(nKey);
            queue.push([nr, nc]);
          }
        }
      }

      const spansOpposite =
        (touchesTop && touchesBottom) || (touchesLeft && touchesRight);
      if (component.length >= 3 && spansOpposite) {
        bonus += 6;
        for (const [cr, cc] of component) {
          channelCells.add(`${cr},${cc}`);
        }
      }
    }
  }

  return { bonus, channelCells };
}

export function evaluateDraftGrid(
  grid: readonly (readonly CellContent[])[]
): DraftEvaluation {
  const { bonus: channelBonus, channelCells } = computeRiverChannelBonus(grid);
  const tileBreakdown: TileBreakdown[] = [];
  let sum = channelBonus;

  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      const cell = grid[r]?.[c] ?? null;
      if (!cell || cell === 'peak') continue;

      const neighbors = getNeighbors(grid, r, c);
      let points = 2;
      let reason = '+2 base';

      if (cell === 'pine') {
        const pineNeighbors = neighbors.filter((n) => n === 'pine').length;
        points = 2 + pineNeighbors * 3;
        reason =
          pineNeighbors > 0
            ? `2 + ${pineNeighbors * 3} grove`
            : '2 base';
      } else if (cell === 'meadow') {
        const cottageCount = neighbors.filter((n) => n === 'cottage').length;
        const nearRiver = neighbors.some((n) => n === 'river');
        points = 2 + cottageCount * 4 + (nearRiver ? 2 : 0);
        const parts = ['2'];
        if (cottageCount > 0) parts.push(`${cottageCount * 4} village`);
        if (nearRiver) parts.push('2 brook');
        reason = parts.join(' + ');
      } else if (cell === 'cottage') {
        const distinct = new Set(
          neighbors.filter((n): n is Exclude<CellContent, null> => n !== null)
        );
        points = 2 + distinct.size * 4;
        reason =
          distinct.size > 0
            ? `2 + ${distinct.size * 4} variety`
            : '2 base';
      } else if (cell === 'river') {
        const riverNeighbors = neighbors.filter((n) => n === 'river').length;
        const inChannel = channelCells.has(`${r},${c}`);
        points = 2 + riverNeighbors * 3;
        reason = inChannel
          ? `2 + ${riverNeighbors * 3} + channel`
          : riverNeighbors > 0
            ? `2 + ${riverNeighbors * 3} flow`
            : '2 base';
      }

      sum += points;
      tileBreakdown.push({
        row: r,
        col: c,
        terrain: cell,
        points,
        reason,
      });
    }
  }

  return {
    totalScore: sum,
    channelBonus,
    tileBreakdown,
  };
}

export function previewPlacementDelta(
  grid: readonly (readonly CellContent[])[],
  row: number,
  col: number,
  terrain: TerrainType
): number {
  if (grid[row]?.[col] !== null) return 0;
  const before = evaluateDraftGrid(grid).totalScore;
  const nextGrid = grid.map((r, rIdx) =>
    r.map((cell, cIdx) => (rIdx === row && cIdx === col ? terrain : cell))
  );
  const after = evaluateDraftGrid(nextGrid).totalScore;
  return after - before;
}

function calibrateThresholds(
  puzzleGrid: readonly (readonly CellContent[])[],
  deck: readonly TerrainType[],
  rng: () => number
): { bronze: number; silver: number; gold: number } {
  const scores: number[] = [];

  for (let rollout = 0; rollout < 60; rollout++) {
    const g: CellContent[][] = puzzleGrid.map((row) => [...row]);

    for (const tile of deck) {
      const empties: Array<{ row: number; col: number; delta: number }> = [];
      for (let r = 0; r < GRID_SIZE; r++) {
        for (let c = 0; c < GRID_SIZE; c++) {
          if (g[r]?.[c] === null) {
            empties.push({
              row: r,
              col: c,
              delta: previewPlacementDelta(g, r, c, tile),
            });
          }
        }
      }
      empties.sort((a, b) => b.delta - a.delta);
      const topPool = Math.min(empties.length, rollout < 40 ? 2 : 4);
      const pick = empties[Math.floor(rng() * topPool)] ?? empties[0];
      if (pick) {
        const targetRow = g[pick.row];
        if (targetRow) {
          targetRow[pick.col] = tile;
        }
      }
    }

    scores.push(evaluateDraftGrid(g).totalScore);
  }

  scores.sort((a, b) => a - b);
  const p30 = scores[Math.floor(scores.length * 0.3)] ?? 72;
  const p65 = scores[Math.floor(scores.length * 0.65)] ?? 86;
  const p92 = scores[Math.floor(scores.length * 0.92)] ?? 98;

  const bronze = Math.max(60, Math.round(p30));
  const silver = Math.max(bronze + 8, Math.round(p65));
  const gold = Math.max(silver + 8, Math.round(p92));

  return { bronze, silver, gold };
}

export function generateDraftPuzzle(dateKey: string): DraftPuzzle {
  const rng = createRng(`${dateKey}:draft:v1`);

  // Choose 2 non-adjacent Peak landmarks on the 4x4 grid
  const allCells = Array.from({ length: 16 }, (_, idx) => ({
    row: Math.floor(idx / 4),
    col: idx % 4,
  }));
  const shuffledCells = shuffleWithRng(allCells, rng);
  const firstPeak = shuffledCells[0] ?? { row: 1, col: 1 };
  const secondPeak =
    shuffledCells.find(
      (c) =>
        Math.abs(c.row - firstPeak.row) + Math.abs(c.col - firstPeak.col) >= 2
    ) ?? { row: 2, col: 2 };

  const peaks = [firstPeak, secondPeak];

  // Build balanced 12-tile daily deck with subtle daily variety
  const extras: TerrainType[] = ['cottage', 'meadow', 'pine', 'river'];
  const boosted = extras[Math.floor(rng() * extras.length)] ?? 'cottage';
  const trimmed =
    extras.find((t) => t !== boosted) ?? 'meadow';

  const baseDeck: TerrainType[] = [
    'cottage',
    'cottage',
    'cottage',
    'meadow',
    'meadow',
    'meadow',
    'pine',
    'pine',
    'pine',
    'river',
    'river',
    'river',
  ];

  // Swap one trimmed tile for one extra boosted tile so every day's proportions vary
  const trimIdx = baseDeck.indexOf(trimmed);
  if (trimIdx >= 0) {
    baseDeck[trimIdx] = boosted;
  }

  const deck = shuffleWithRng(baseDeck, rng);
  const initialGrid = createInitialDraftGrid({
    dateKey,
    peaks,
    deck,
    thresholds: { bronze: 70, silver: 84, gold: 96 },
  });

  const thresholds = calibrateThresholds(initialGrid, deck, rng);

  return {
    dateKey,
    peaks,
    deck,
    thresholds,
  };
}
