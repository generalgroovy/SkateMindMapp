import { tricks, stances, mastered } from './game.js';

// Only completed streaks count. The save is the ledger, so a bail never
// costs XP and undo, legacy imports and other tabs cannot duplicate awards.
export const xpFor = trick => 25 * (trick.level + 1);
export const maxXP = tricks.reduce((sum, trick) => sum + xpFor(trick), 0);
const thresholds = [0, 100, 300, 600, 1100, 1800, 2800, 4100, 5800, maxXP];

export function rewards(progress) {
  const done = tricks.filter(trick => mastered(trick, progress));
  const xp = done.reduce((sum, trick) => sum + xpFor(trick), 0);
  const level = thresholds.filter(min => xp >= min).length;
  const branches = Object.keys(stances).map(stance => done.filter(t => t.stance === stance));
  const count = tier => done.filter(t => t.level === tier).length;
  const best = list => Math.max(0, ...list);
  const across = new Map();
  for (const trick of done) {
    if (!trick.level) continue;
    const move = trick.id.slice(trick.stance.length);
    across.set(move, (across.get(move) ?? 0) + 1);
  }

  function badge(id, name, description, icon, count, goal = 1) {
    return { id, name, description, icon, earned: count >= goal, count: Math.min(count, goal), goal };
  }
  const badges = [
    badge('pop', 'First pop', 'Unlock your first trick', 'ollie', done.length),
    badge('pair', 'Double up', 'Unlock a two-move combo', 'shove_flip', count(2)),
    badge('roots', 'All four', 'Unlock every foundation', 'tree', count(0), 4),
    badge('singles', 'Full set', 'Unlock all singles in one stance', 'flip',
      best(branches.map(branch => branch.filter(t => t.level === 1).length)), 6),
    badge('triple', 'Triple threat', 'Unlock a triple combo', 'shove_bodyvarial_flip', count(3)),
    badge('mirror', 'Every angle', 'Unlock the same single or combo in all stances', 'shove',
      best([...across.values()]), 4),
    badge('branch', 'Branch boss', 'Complete one stance', 'star', best(branches.map(b => b.length)), 27),
    badge('tree', 'Tree legend', 'Unlock every trick', 'trophy', done.length, tricks.length),
  ];
  return { xp, level, floor: thresholds[level - 1], next: thresholds[level] ?? null, badges };
}
