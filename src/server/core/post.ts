import { reddit } from '@devvit/web/server';
import { getDailyEdition } from '../../shared/daily';

export const createPost = async () => {
  const edition = getDailyEdition();
  return await reddit.submitCustomPost({
    title: `Quartet #${edition.editionNumber} — Four Daily Tabletops (${edition.dateLabel})`,
  });
};
