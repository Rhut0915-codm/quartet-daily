import { createRng, randInt, shuffleWithRng } from '../daily';

export type VoxelOffset = {
  dx: number;
  dy: number;
  dz: number;
};

export type ShadowPieceTemplate = {
  id: string;
  label: string;
  color: string;
  shade: string;
  highlight: string;
  voxels: readonly VoxelOffset[];
};

export type PlacedPiece = {
  id: string;
  label: string;
  color: string;
  shade: string;
  highlight: string;
  baseVoxels: readonly VoxelOffset[];
  x: number;
  y: number;
  rot: 0 | 1 | 2 | 3;
};

export type ShadowGrid = boolean[][]; // [z: 0..2][col: 0..3]

export type ShadowplayPuzzle = {
  dateKey: string;
  par: number;
  targetLeft: ShadowGrid; // [z][y] (4 wide x 3 tall)
  targetRight: ShadowGrid; // [z][x] (4 wide x 3 tall)
  initialPieces: PlacedPiece[];
  solutionPieces: PlacedPiece[];
};

const PIECE_CATALOG: readonly ShadowPieceTemplate[] = [
  {
    id: 'step',
    label: 'Step',
    color: '#C84B31',
    shade: '#9B3420',
    highlight: '#DF745C',
    voxels: [
      { dx: 0, dy: 0, dz: 0 },
      { dx: 1, dy: 0, dz: 0 },
      { dx: 0, dy: 0, dz: 1 },
    ],
  },
  {
    id: 'spire',
    label: 'Spire',
    color: '#3E6B52',
    shade: '#294A38',
    highlight: '#5D8E72',
    voxels: [
      { dx: 0, dy: 0, dz: 0 },
      { dx: 0, dy: 0, dz: 1 },
      { dx: 0, dy: 0, dz: 2 },
    ],
  },
  {
    id: 'ell',
    label: 'Corner',
    color: '#C58B2A',
    shade: '#936417',
    highlight: '#DEA94C',
    voxels: [
      { dx: 0, dy: 0, dz: 0 },
      { dx: 1, dy: 0, dz: 0 },
      { dx: 0, dy: 1, dz: 0 },
    ],
  },
  {
    id: 'arch',
    label: 'Gable',
    color: '#36597A',
    shade: '#233C54',
    highlight: '#557B9E',
    voxels: [
      { dx: 0, dy: 0, dz: 0 },
      { dx: 0, dy: 1, dz: 0 },
      { dx: 0, dy: 1, dz: 1 },
      { dx: 0, dy: 1, dz: 2 },
    ],
  },
  {
    id: 'twin',
    label: 'Post',
    color: '#8C5A3C',
    shade: '#643E27',
    highlight: '#B17D5E',
    voxels: [
      { dx: 0, dy: 0, dz: 0 },
      { dx: 0, dy: 0, dz: 1 },
    ],
  },
];

export function rotateVoxel(v: VoxelOffset, rot: 0 | 1 | 2 | 3): VoxelOffset {
  if (rot === 0) return v;
  if (rot === 1) return { dx: -v.dy, dy: v.dx, dz: v.dz };
  if (rot === 2) return { dx: -v.dx, dy: -v.dy, dz: v.dz };
  return { dx: v.dy, dy: -v.dx, dz: v.dz };
}

export function getNormalizedOffsets(
  baseVoxels: readonly VoxelOffset[],
  rot: 0 | 1 | 2 | 3
): VoxelOffset[] {
  const rotated = baseVoxels.map((v) => rotateVoxel(v, rot));
  let minX = Infinity;
  let minY = Infinity;
  for (const v of rotated) {
    if (v.dx < minX) minX = v.dx;
    if (v.dy < minY) minY = v.dy;
  }
  return rotated.map((v) => ({
    dx: v.dx - minX,
    dy: v.dy - minY,
    dz: v.dz,
  }));
}

export function getWorldVoxels(
  piece: PlacedPiece
): Array<{ x: number; y: number; z: number }> {
  const offsets = getNormalizedOffsets(piece.baseVoxels, piece.rot);
  return offsets.map((o) => ({
    x: piece.x + o.dx,
    y: piece.y + o.dy,
    z: o.dz,
  }));
}

export function canPlacePieces(pieces: readonly PlacedPiece[]): boolean {
  const occupiedFootprint = new Set<string>();
  for (const piece of pieces) {
    const voxels = getWorldVoxels(piece);
    const seenThisPiece = new Set<string>();
    for (const v of voxels) {
      if (v.x < 0 || v.x > 3 || v.y < 0 || v.y > 3 || v.z < 0 || v.z > 2) {
        return false;
      }
      seenThisPiece.add(`${v.x},${v.y}`);
    }
    for (const cell of seenThisPiece) {
      if (occupiedFootprint.has(cell)) {
        return false;
      }
      occupiedFootprint.add(cell);
    }
  }
  return true;
}

export function createEmptyShadowGrid(): ShadowGrid {
  return [
    [false, false, false, false],
    [false, false, false, false],
    [false, false, false, false],
  ];
}

export function computeShadows(pieces: readonly PlacedPiece[]): {
  left: ShadowGrid;
  right: ShadowGrid;
} {
  const left = createEmptyShadowGrid();
  const right = createEmptyShadowGrid();

  for (const piece of pieces) {
    const voxels = getWorldVoxels(piece);
    for (const v of voxels) {
      const leftRow = left[v.z];
      if (leftRow && v.y >= 0 && v.y <= 3) {
        leftRow[v.y] = true;
      }
      const rightRow = right[v.z];
      if (rightRow && v.x >= 0 && v.x <= 3) {
        rightRow[v.x] = true;
      }
    }
  }

  return { left, right };
}

export function shadowsMatch(a: ShadowGrid, b: ShadowGrid): boolean {
  for (let z = 0; z < 3; z++) {
    const rowA = a[z];
    const rowB = b[z];
    if (!rowA || !rowB) return false;
    for (let c = 0; c < 4; c++) {
      if (Boolean(rowA[c]) !== Boolean(rowB[c])) {
        return false;
      }
    }
  }
  return true;
}

function countShadowCells(grid: ShadowGrid): number {
  let count = 0;
  for (const row of grid) {
    for (const cell of row) {
      if (cell) count++;
    }
  }
  return count;
}

export function isShadowplaySolved(
  pieces: readonly PlacedPiece[],
  targetLeft: ShadowGrid,
  targetRight: ShadowGrid
): boolean {
  if (!canPlacePieces(pieces)) return false;
  const { left, right } = computeShadows(pieces);
  return shadowsMatch(left, targetLeft) && shadowsMatch(right, targetRight);
}

function tryRandomValidPlacements(
  templates: readonly ShadowPieceTemplate[],
  rng: () => number
): PlacedPiece[] | null {
  for (let attempt = 0; attempt < 80; attempt++) {
    const placed: PlacedPiece[] = [];
    let ok = true;

    for (const tpl of templates) {
      let piecePlaced = false;
      const rots = shuffleWithRng([0, 1, 2, 3] as const, rng);
      const cells = shuffleWithRng(
        Array.from({ length: 16 }, (_, idx) => ({
          x: idx % 4,
          y: Math.floor(idx / 4),
        })),
        rng
      );

      for (const rot of rots) {
        if (piecePlaced) break;
        for (const cell of cells) {
          const candidate: PlacedPiece = {
            id: tpl.id,
            label: tpl.label,
            color: tpl.color,
            shade: tpl.shade,
            highlight: tpl.highlight,
            baseVoxels: tpl.voxels,
            x: cell.x,
            y: cell.y,
            rot,
          };
          if (canPlacePieces([...placed, candidate])) {
            placed.push(candidate);
            piecePlaced = true;
            break;
          }
        }
      }

      if (!piecePlaced) {
        ok = false;
        break;
      }
    }

    if (ok) return placed;
  }
  return null;
}

export function generateShadowplayPuzzle(dateKey: string): ShadowplayPuzzle {
  const rng = createRng(`${dateKey}:shadowplay:v1`);
  const shuffledCatalog = shuffleWithRng(PIECE_CATALOG, rng);
  const chosenTemplates = shuffledCatalog.slice(0, 4);

  let solutionPieces: PlacedPiece[] | null = null;
  let targetLeft = createEmptyShadowGrid();
  let targetRight = createEmptyShadowGrid();

  for (let i = 0; i < 60; i++) {
    const candidate = tryRandomValidPlacements(chosenTemplates, rng);
    if (!candidate) continue;
    const shadows = computeShadows(candidate);
    const leftCount = countShadowCells(shadows.left);
    const rightCount = countShadowCells(shadows.right);
    if (leftCount >= 5 && leftCount <= 10 && rightCount >= 5 && rightCount <= 10) {
      solutionPieces = candidate;
      targetLeft = shadows.left;
      targetRight = shadows.right;
      break;
    }
  }

  if (!solutionPieces) {
    // Guaranteed deterministic fallback layout
    const fallbackTemplates = PIECE_CATALOG.slice(0, 4);
    solutionPieces = [
      {
        ...fallbackTemplates[0]!,
        baseVoxels: fallbackTemplates[0]!.voxels,
        x: 1,
        y: 2,
        rot: 0,
      },
      {
        ...fallbackTemplates[1]!,
        baseVoxels: fallbackTemplates[1]!.voxels,
        x: 3,
        y: 0,
        rot: 0,
      },
      {
        ...fallbackTemplates[2]!,
        baseVoxels: fallbackTemplates[2]!.voxels,
        x: 0,
        y: 0,
        rot: 0,
      },
      {
        ...fallbackTemplates[3]!,
        baseVoxels: fallbackTemplates[3]!.voxels,
        x: 2,
        y: 2,
        rot: 1,
      },
    ];
    const shadows = computeShadows(solutionPieces);
    targetLeft = shadows.left;
    targetRight = shadows.right;
  }

  let initialPieces: PlacedPiece[] = [];
  for (let attempt = 0; attempt < 50; attempt++) {
    const scrambled = tryRandomValidPlacements(chosenTemplates, rng);
    if (!scrambled) continue;
    if (!isShadowplaySolved(scrambled, targetLeft, targetRight)) {
      let movedCount = 0;
      for (let i = 0; i < scrambled.length; i++) {
        const s = scrambled[i];
        const sol = solutionPieces[i];
        if (s && sol && (s.x !== sol.x || s.y !== sol.y || s.rot !== sol.rot)) {
          movedCount++;
        }
      }
      if (movedCount >= 3) {
        initialPieces = scrambled;
        break;
      }
    }
  }

  if (initialPieces.length === 0) {
    initialPieces = solutionPieces.map((p, idx) => ({
      ...p,
      x: idx === 0 ? 0 : idx === 1 ? 0 : idx === 2 ? 2 : 1,
      y: idx === 0 ? 3 : idx === 1 ? 1 : idx === 2 ? 0 : 2,
      rot: ((p.rot + 1) % 4) as 0 | 1 | 2 | 3,
    }));
    if (!canPlacePieces(initialPieces)) {
      const placedFallback = tryRandomValidPlacements(
        chosenTemplates,
        createRng(`${dateKey}:shadowplay:fallback`)
      );
      if (placedFallback) {
        initialPieces = placedFallback;
      }
    }
  }

  // Calibrate par based on displaced/rotated pieces
  let minMovesEstimate = 0;
  for (let i = 0; i < initialPieces.length; i++) {
    const init = initialPieces[i];
    const sol = solutionPieces[i];
    if (!init || !sol) continue;
    if (init.x !== sol.x || init.y !== sol.y) minMovesEstimate += 1;
    if (init.rot !== sol.rot) {
      const diff = (sol.rot - init.rot + 4) % 4;
      minMovesEstimate += diff === 3 ? 3 : diff;
    }
  }

  const par = Math.max(5, Math.min(12, minMovesEstimate + randInt(rng, 1, 2)));

  return {
    dateKey,
    par,
    targetLeft,
    targetRight,
    initialPieces,
    solutionPieces,
  };
}
