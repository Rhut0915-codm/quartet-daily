import { createRng, randInt, shuffleWithRng } from '../daily';

export type ArtifactMaterial = 'cork' | 'oak' | 'brass';

export type FulcrumArtifact = {
  id: string;
  label: string;
  material: ArtifactMaterial;
  mass: number;
};

export type FixedAnchor = {
  id: string;
  notch: number;
  mass: number;
  material: ArtifactMaterial;
};

export type FulcrumPuzzle = {
  dateKey: string;
  maxAttempts: number;
  anchors: FixedAnchor[];
  artifacts: FulcrumArtifact[];
  solutionNotches: Record<string, number>;
  initialAngleDeg: number;
};

export const NOTCHES: readonly number[] = [
  -7, -6, -5, -4, -3, -2, -1, 1, 2, 3, 4, 5, 6, 7,
];

const TORQUE_STIFFNESS = 135;
const MAX_TILT_DEG = 34;

export function computeBeamTorque(
  anchors: readonly FixedAnchor[],
  artifacts: readonly FulcrumArtifact[],
  placements: Readonly<Record<string, number | null | undefined>>
): number {
  let torque = 0;
  for (const anchor of anchors) {
    torque += anchor.mass * anchor.notch;
  }
  for (const item of artifacts) {
    const notch = placements[item.id];
    if (typeof notch === 'number' && notch !== 0) {
      torque += item.mass * notch;
    }
  }
  return torque;
}

export function torqueToAngleDeg(torque: number): number {
  if (torque === 0) return 0;
  const rawDeg = (Math.atan(torque / TORQUE_STIFFNESS) * 180) / Math.PI;
  const clamped = Math.max(-MAX_TILT_DEG, Math.min(MAX_TILT_DEG, rawDeg));
  return Math.round(clamped * 10) / 10;
}

export function computeFulcrumTilt(
  puzzle: FulcrumPuzzle,
  placements: Readonly<Record<string, number | null | undefined>>
): { torque: number; angleDeg: number } {
  const torque = computeBeamTorque(puzzle.anchors, puzzle.artifacts, placements);
  return {
    torque,
    angleDeg: torqueToAngleDeg(torque),
  };
}

export function generateFulcrumPuzzle(dateKey: string): FulcrumPuzzle {
  const rng = createRng(`${dateKey}:fulcrum:v1`);

  for (let attempt = 0; attempt < 80; attempt++) {
    const corkMass = randInt(rng, 2, 4);
    const oakMass = randInt(rng, 5, 8);
    const brassMass = randInt(rng, 9, 13);

    const artifacts: FulcrumArtifact[] = [
      { id: 'cork', label: 'Cork', material: 'cork', mass: corkMass },
      { id: 'oak', label: 'Oak', material: 'oak', mass: oakMass },
      { id: 'brass', label: 'Brass', material: 'brass', mass: brassMass },
    ];

    const shuffledNotches = shuffleWithRng(NOTCHES, rng);
    const p1 = shuffledNotches[0] ?? -4;
    const p2 = shuffledNotches[1] ?? 3;
    const p3 = shuffledNotches[2] ?? 5;

    const solutionTorque = corkMass * p1 + oakMass * p2 + brassMass * p3;
    if (Math.abs(solutionTorque) < 16) continue;

    const remainingNotches = shuffledNotches.slice(3);
    let foundAnchors: FixedAnchor[] | null = null;

    for (let i = 0; i < remainingNotches.length && !foundAnchors; i++) {
      for (let j = i + 1; j < remainingNotches.length && !foundAnchors; j++) {
        const q1 = remainingNotches[i]!;
        const q2 = remainingNotches[j]!;
        // Find integer masses a1, a2 in [3..16] such that a1*q1 + a2*q2 === -solutionTorque
        for (let a1 = 3; a1 <= 16; a1++) {
          const needed = -solutionTorque - a1 * q1;
          if (needed % q2 !== 0) continue;
          const a2 = needed / q2;
          if (a2 >= 3 && a2 <= 16) {
            foundAnchors = [
              {
                id: 'anchor-1',
                notch: q1,
                mass: a1,
                material: a1 >= 9 ? 'brass' : a1 >= 5 ? 'oak' : 'cork',
              },
              {
                id: 'anchor-2',
                notch: q2,
                mass: a2,
                material: a2 >= 9 ? 'brass' : a2 >= 5 ? 'oak' : 'cork',
              },
            ];
            break;
          }
        }
      }
    }

    if (!foundAnchors) continue;

    const initialTorque = computeBeamTorque(foundAnchors, artifacts, {});
    const initialAngleDeg = torqueToAngleDeg(initialTorque);
    if (Math.abs(initialAngleDeg) < 4.5) continue;

    return {
      dateKey,
      maxAttempts: 3,
      anchors: foundAnchors,
      artifacts,
      solutionNotches: {
        cork: p1,
        oak: p2,
        brass: p3,
      },
      initialAngleDeg,
    };
  }

  // Guaranteed deterministic fallback:
  // Cork(3) @ -4 = -12; Oak(6) @ +2 = +12; Brass(10) @ +3 = +30 -> total +30
  // Anchors: 10 @ -3 = -30 -> wait need 2 anchors: 6 @ -3 (-18) and 4 @ -3 (same notch no):
  // 6 @ -5 = -30, 5 @ 0 (no) -> 6 @ -4 (-24) + 3 @ -2 (-6) = -30!
  const fallbackArtifacts: FulcrumArtifact[] = [
    { id: 'cork', label: 'Cork', material: 'cork', mass: 3 },
    { id: 'oak', label: 'Oak', material: 'oak', mass: 6 },
    { id: 'brass', label: 'Brass', material: 'brass', mass: 10 },
  ];
  // 8 @ -3 = -24, 3 @ -2 = -6 -> sum = -30; unused solution notches: -4, +2, +3
  const cleanAnchors: FixedAnchor[] = [
    { id: 'anchor-1', notch: -3, mass: 8, material: 'oak' },
    { id: 'anchor-2', notch: -2, mass: 3, material: 'cork' },
  ];

  return {
    dateKey,
    maxAttempts: 3,
    anchors: cleanAnchors,
    artifacts: fallbackArtifacts,
    solutionNotches: {
      cork: -4,
      oak: 2,
      brass: 3,
    },
    initialAngleDeg: torqueToAngleDeg(computeBeamTorque(cleanAnchors, fallbackArtifacts, {})),
  };
}
