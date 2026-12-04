import type { DailyEdition, GameId } from './types';

const EPOCH_UTC_MS = Date.UTC(2026, 10, 30); // Nov 30, 2026 -> Edition #5 on Dec 4, 2026
const MS_PER_DAY = 86_400_000;

const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export const GAME_IDS: readonly GameId[] = [
  'shadowplay',
  'draft',
  'bankshot',
  'fulcrum',
];

export const GAME_META: Record<
  GameId,
  {
    title: string;
    subtitle: string;
    shortRule: string;
    accent: string;
    accentSoft: string;
    ink: string;
  }
> = {
  shadowplay: {
    title: 'Shadowplay',
    subtitle: 'Match two walls',
    shortRule:
      'Slide and rotate the timber blocks until their cast silhouettes match both wall blueprints.',
    accent: '#C84B31',
    accentSoft: '#F9E6DF',
    ink: '#7E2B19',
  },
  draft: {
    title: 'Draft',
    subtitle: '12-tile landscape',
    shortRule:
      'Place 12 daily terrain tiles onto the 4×4 clearing. Adjacent cottages, streams, pines, and meadows build combos.',
    accent: '#3E6B52',
    accentSoft: '#E2EFE7',
    ink: '#214230',
  },
  bankshot: {
    title: 'Bankshot',
    subtitle: 'Thread the chime',
    shortRule:
      'Position and angle the brass bumpers so one marble strike collects coins and rings the chime bell.',
    accent: '#36597A',
    accentSoft: '#E1EAF3',
    ink: '#1E3850',
  },
  fulcrum: {
    title: 'Fulcrum',
    subtitle: 'Level the beam',
    shortRule:
      'Place three mystery weights onto numbered pegs and run up to 3 test weighings to level the beam near 0.0°.',
    accent: '#B87A1E',
    accentSoft: '#F8EED8',
    ink: '#6B440B',
  },
};

export function toUtcDateKey(date: Date = new Date()): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseDateKeyUtc(dateKey: string): {
  year: number;
  month: number;
  day: number;
} {
  const parts = dateKey.split('-');
  const year = Number(parts[0]) || 2026;
  const month = Number(parts[1]) || 12;
  const day = Number(parts[2]) || 1;
  return { year, month, day };
}

export function getPreviousDateKey(dateKey: string): string {
  const { year, month, day } = parseDateKeyUtc(dateKey);
  const utc = Date.UTC(year, month - 1, day) - MS_PER_DAY;
  return toUtcDateKey(new Date(utc));
}

export function getDailyEdition(dateKey: string = toUtcDateKey()): DailyEdition {
  const { year, month, day } = parseDateKeyUtc(dateKey);
  const utcMs = Date.UTC(year, month - 1, day);
  const diffDays = Math.floor((utcMs - EPOCH_UTC_MS) / MS_PER_DAY);
  const editionNumber = Math.max(1, diffDays + 1);
  const monthName = MONTHS_SHORT[month - 1] ?? 'Dec';
  return {
    dateKey,
    editionNumber,
    dateLabel: `${monthName} ${day}`,
  };
}

export function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function createRng(seedText: string): () => number {
  let state = hashSeed(seedText) || 1;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randInt(rng: () => number, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

export function shuffleWithRng<T>(items: readonly T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const a = arr[i];
    const b = arr[j];
    if (a !== undefined && b !== undefined) {
      arr[i] = b;
      arr[j] = a;
    }
  }
  return arr;
}
