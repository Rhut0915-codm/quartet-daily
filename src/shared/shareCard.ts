import { GAME_IDS, GAME_META } from './daily';
import type { DailyEdition, GameCompletion, GameId, MedalTier } from './types';

function medalBadge(medal: MedalTier): string {
  if (medal === 'gold') return '[Gold]';
  if (medal === 'silver') return '[Silver]';
  return '[Clear]';
}

export function buildSingleGameComment(
  edition: DailyEdition,
  completion: GameCompletion
): string {
  const meta = GAME_META[completion.gameId];
  return [
    `**Quartet #${edition.editionNumber}** (${edition.dateLabel}) — **${meta.title}** ${medalBadge(completion.medal)}`,
    `${completion.metricLabel}`,
    completion.shareGrid,
  ]
    .filter(Boolean)
    .join('\n\n');
}

export function buildQuartetSummaryComment(
  edition: DailyEdition,
  completions: Partial<Record<GameId, GameCompletion>>,
  streak: number
): string {
  const lines = GAME_IDS.map((id) => {
    const item = completions[id];
    const meta = GAME_META[id];
    if (!item) return `- **${meta.title}**: —`;
    return `- **${meta.title}** ${medalBadge(item.medal)} — ${item.metricLabel}`;
  });

  const doneCount = GAME_IDS.filter((id) => Boolean(completions[id])).length;
  const streakLine = streak > 1 ? ` · ${streak}-day streak` : '';

  return [
    `**Quartet #${edition.editionNumber}** (${edition.dateLabel}) · ${doneCount}/4 complete${streakLine}`,
    '',
    ...lines,
  ].join('\n');
}
