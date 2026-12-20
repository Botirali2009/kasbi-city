import { gameClock } from '../../sim/gameClock';
import type { InfiosNotification } from './types';

let notifSeq = 1;

export function createNotification(
  title: string,
  message: string,
  category: InfiosNotification['category'] = 'tizim',
): InfiosNotification {
  return {
    id: `n-${Date.now()}-${notifSeq++}`,
    title,
    message,
    time: gameClock.getFormattedTime(),
    category,
    read: false,
  };
}
