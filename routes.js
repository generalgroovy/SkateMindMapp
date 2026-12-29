import { allTricks, tricks, mastered, status, practiceOrder } from './game.js';

// Keep completed steps on the checklist. A migrated trick can be playable
// without all its parents, so only a locked trick can add unfinished parents.
export function routeTo(target, progress) {
  const steps = new Set();
  function visit(trick) {
    if (steps.has(trick)) return;
    steps.add(trick);
    const locked = status(trick, progress) === 'locked';
    for (const parent of trick.requires) {
      if (locked || mastered(parent, progress)) visit(parent);
    }
  }
  visit(target);

  // The catalog already groups each stance from foundations to triples.
  return allTricks.filter(trick => steps.has(trick));
}

export function nextStep(target, progress) {
  return practiceOrder(routeTo(target, progress), progress)[0] ?? null;
}

// Inspecting an unearned move should offer that exact goal. At the top
// of a stance, show a short route that explains why an Ollie matters.
export function suggestGoal(selected, progress) {
  if (selected.terrain) {
    if (!mastered(selected, progress)) return selected;
    return practiceOrder(selected.next, progress)[0] ??
      practiceOrder(allTricks.filter(t => t.stance === selected.stance), progress)[0] ?? null;
  }
  if (selected.level && !mastered(selected, progress)) return selected;
  const branch = tricks.filter(t => t.stance === selected.stance && !mastered(t, progress));
  const combo = branch.find(t => t.level === 2 && t.parts.sh === 'bs' && t.parts.fl === 'kick');
  return combo ?? practiceOrder(branch, progress)[0] ?? practiceOrder(tricks, progress)[0] ?? null;
}

export function resumeTrick(goal, progress) {
  const active = goal && nextStep(goal, progress);
  if (active) return active;
  const practice = practiceOrder(allTricks, progress)[0];
  if (practice && Object.hasOwn(progress, practice.id)) return practice;
  return goal ?? practice ?? tricks[0];
}
