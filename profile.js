import { readSave, STORAGE_KEY, LEGACY_KEY } from './game.js';
import { readHistory } from './sessions.js';
import { availableDeck, decks } from './decks.js';
import { rewards } from './rewards.js';

// Keep the original Android v1 and web v2 records intact on disk. A v3
// profile is one write, so an attempt and its history can't diverge.
export const PROFILE_KEY = 'skatetree-progress-v3';
export const sourceKeys = [PROFILE_KEY, STORAGE_KEY, LEGACY_KEY];
export const emptyProfile = () => ({ progress: {}, goal: null, sessions: [], deck: 'bolt' });

export function encodeProfile({ progress, goal, sessions, deck }) {
  return JSON.stringify({ version: 3, progress, goal: goal?.id, sessions, deck });
}

export function decodeProfile(data) {
  if (data?.version !== 3) {
    if (data?.sessions !== undefined || data?.deck !== undefined) throw Error('Missing profile version');
    return { ...emptyProfile(), ...readSave(data) };
  }
  if (!Object.hasOwn(data, 'progress') || !Array.isArray(data.sessions) ||
      !decks.some(d => d.id === data.deck)) throw Error('Incomplete profile');
  const { progress, goal } = readSave({ ...data, version: 2 });
  const sessions = readHistory(data.sessions);
  return { progress, goal, sessions, deck: availableDeck(data.deck, rewards(progress)) };
}

export function readProfile(storage) {
  for (const key of sourceKeys) {
    const raw = storage.getItem(key);
    if (raw === null) continue;
    const data = JSON.parse(raw);
    if (key === PROFILE_KEY && data?.version !== 3) throw Error('Unreadable profile');
    if (key === STORAGE_KEY && data?.version !== 2) throw Error('Unreadable streaks');
    return decodeProfile(data);
  }
  return emptyProfile();
}
