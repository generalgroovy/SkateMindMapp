import { byId, GOAL, status } from './game.js';

export const MAX_SESSIONS = 30;
export const IDLE_MS = 30 * 60 * 1000;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_TRIES = 1_000_000; // Bound imported counters so totals stay safe integers.
const validTime = n => Number.isSafeInteger(n) && n >= 0 && n <= 8_640_000_000_000_000;
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);

// Old saves have no history. A streak alone cannot tell us when or how
// often somebody skated, so never synthesize attempts from their unlocks.
export function readHistory(data = []) {
  if (!Array.isArray(data) || data.length > MAX_SESSIONS) throw new Error('Invalid history');
  return Array.from(data, (session, index) => {
    if (!isRecord(session)) throw new Error('Invalid session');
    const { start, last, ended, tricks } = session;
    if (!validTime(start) || !validTime(last) || start > last ||
        typeof ended !== 'boolean' || (!ended && index < data.length - 1) ||
        !isRecord(tricks) || !Object.keys(tricks).length) throw new Error('Invalid session');
    const counts = {};
    for (const [id, entry] of Object.entries(tricks)) {
      if (!byId.has(id) || !isRecord(entry)) throw new Error('Invalid session trick');
      const { attempts, lands } = entry;
      if (!Number.isInteger(attempts) || attempts < 1 || attempts > MAX_TRIES ||
          !Number.isInteger(lands) || lands < 0 || lands > attempts) throw new Error('Invalid counts');
      counts[id] = { attempts, lands };
    }
    return { start, last, ended, tricks: counts };
  });
}

export function endSession(history) {
  const session = history.at(-1);
  if (!session || session.ended) return history;
  return [...history.slice(0, -1), { ...session, ended: true }];
}

// Store only per-trick counts, in recording order. A clock correction
// starts a separate session so it cannot produce a negative duration.
export function recordAttempt(history, trick, landed, now = Date.now()) {
  if (!byId.has(trick?.id) || typeof landed !== 'boolean' || !validTime(now)) {
    throw new Error('Invalid attempt');
  }
  const session = history.at(-1);
  const id = trick.id;
  if (!session || session.ended || now < session.last || now - session.last >= IDLE_MS ||
      session.tricks[id]?.attempts === MAX_TRIES) {
    const tricks = { [id]: { attempts: 1, lands: Number(landed) } };
    return [...endSession(history).slice(1 - MAX_SESSIONS), { start: now, last: now, ended: false, tricks }];
  }
  const { attempts, lands } = session.tricks[id] ?? { attempts: 0, lands: 0 };
  const tricks = { ...session.tricks, [id]: { attempts: attempts + 1, lands: lands + Number(landed) } };
  return [...history.slice(0, -1), { ...session, last: now, tricks }];
}

export function statsFor(history, trick = null) {
  let attempts = 0;
  let lands = 0;
  for (const { tricks } of history) {
    const entries = trick ? [tricks[trick.id]] : Object.values(tricks);
    for (const entry of entries) {
      if (!entry) continue;
      attempts += entry.attempts;
      lands += entry.lands;
    }
  }
  return { attempts, lands };
}

// Recent misses inform review. Total practice across retained sessions
// breaks ties in favour of less visited branches and families.
function activity(history) {
  const moves = new Map();
  const groups = new Map();
  const families = new Map();
  history.forEach(({ last, tricks }, index) => {
    for (const [id, { attempts, lands }] of Object.entries(tricks)) {
      const { stance, family } = byId.get(id);
      groups.set(stance, (groups.get(stance) ?? 0) + attempts);
      families.set(family.id, (families.get(family.id) ?? 0) + attempts);
      const move = moves.get(id) ?? { attempts: 0, recent: 0, lands: 0 };
      move.last = last;
      move.attempts += attempts;
      if (index >= history.length - 3) {
        move.recent += attempts;
        move.lands += lands;
      }
      moves.set(id, move);
    }
  });
  return { moves, groups, families };
}

// Pass unlocked tricks alone for a review set. Preserve input order on
// equal priorities, and never turn a recommendation into an unlock.
export function recommend(list, progress, history, now = Date.now()) {
  const { moves, groups, families } = activity(history);
  const busiestGroup = Math.max(0, ...groups.values());
  const busiestFamily = Math.max(0, ...families.values());
  const options = [];
  for (const trick of new Set(list)) {
    const state = status(trick, progress);
    if (state === 'locked') continue;
    const streak = progress[trick.id];
    const move = moves.get(trick.id);
    const group = groups.get(trick.stance) ?? 0;
    const family = families.get(trick.family.id) ?? 0;
    const offer = (rank, order, reason) => options.push({ trick, reason, rank, order, group, family });
    if (state === 'ready' && streak) {
      offer(0, -streak, `${streak}/${GOAL} in a row`);
    } else if (move?.recent >= 3 && move.lands * 2 <= move.recent) {
      offer(1, move.lands / move.recent, `${move.lands} of ${move.recent} recent tries landed`);
    } else if (move && now - move.last >= WEEK_MS) {
      offer(2, move.last, 'No tries in the past week');
    } else {
      const reason = group < busiestGroup ? 'Less practice in this branch'
        : family < busiestFamily ? 'Less practice in this family'
        : state === 'unlocked' ? 'Review an unlocked trick'
        : streak === 0 ? 'Resume practice' : 'Ready to try';
      offer(state === 'ready' ? 3 : 4, move?.attempts ?? 0, reason);
    }
  }
  return options.sort((a, b) => a.rank - b.rank || a.order - b.order ||
    a.group - b.group || a.family - b.family).slice(0, 3).map(({ trick, reason }) => ({ trick, reason }));
}
