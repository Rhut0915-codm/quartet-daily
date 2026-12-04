export type GameId = 'shadowplay' | 'draft' | 'bankshot' | 'fulcrum';

export type MedalTier = 'gold' | 'silver' | 'bronze';

export type DailyEdition = {
  dateKey: string;
  editionNumber: number;
  dateLabel: string;
};

export type GameCompletion = {
  gameId: GameId;
  dateKey: string;
  score: number;
  medal: MedalTier;
  summaryText: string;
  metricLabel: string;
  attempts: number;
  shareGrid: string;
  completedAt: number;
};

export type CommunityGameStats = {
  completions: number;
  averageScore: number;
  goldRate: number;
};

export type CommunityStats = {
  playersToday: number;
  quartetFinishers: number;
  byGame: Record<GameId, CommunityGameStats>;
};

export type InitResponse = {
  type: 'init';
  postId: string;
  username: string;
  subredditName: string;
  edition: DailyEdition;
  streak: number;
  bestStreak: number;
  completions: Partial<Record<GameId, GameCompletion>>;
  community: CommunityStats;
};

export type CompleteGameRequest = {
  gameId: GameId;
  dateKey: string;
  score: number;
  medal: MedalTier;
  summaryText: string;
  metricLabel: string;
  attempts: number;
  shareGrid: string;
};

export type CompleteGameResponse = {
  type: 'complete';
  completion: GameCompletion;
  percentile: number;
  streak: number;
  bestStreak: number;
  community: CommunityStats;
};

export type CommentShareRequest = {
  text: string;
};

export type CommentShareResponse = {
  type: 'comment';
  ok: boolean;
  commentId?: string | undefined;
  message: string;
};

export type SubscribeResponse = {
  type: 'subscribe';
  ok: boolean;
  message: string;
};
