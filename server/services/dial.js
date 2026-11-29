// Language dial (plan §7.3): starts at 20; after a call where the person used ≥5
// target-language words correctly, it goes up by 10 (max 90).
import { users } from '../db.js';

export const DIAL_START = 20;
export const DIAL_STEP = 10;
export const DIAL_MAX = 90;
export const WORDS_FOR_STEP = 5;

export function afterCall(user, targetWordsUsed) {
  const before = user.dial ?? DIAL_START;
  const after = targetWordsUsed >= WORDS_FOR_STEP ? Math.min(before + DIAL_STEP, DIAL_MAX) : before;
  if (after !== before) users.update(user.id, { dial: after });
  return { before, after, wordsUsed: targetWordsUsed, needed: WORDS_FOR_STEP };
}
