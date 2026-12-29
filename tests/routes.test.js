import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tricks, byId, GOAL, status, attempt, readProgress } from '../game.js';
import { routeTo, nextStep, suggestGoal, resumeTrick } from '../routes.js';

const ollie = byId.get('regular|ollie|base');
const shove = byId.get('regular|shove|bs');
const kick = byId.get('regular|flip|kick');
const varial = byId.get('regular|shove_flip|bs_kick');
const triple = byId.get('regular|shove_bodyvarial_flip|bs_bs_kick');

test('a finished goal no longer obscures a new active streak on reload', () => {
  assert.equal(resumeTrick(ollie, { [ollie.id]: GOAL }), ollie);
  const save = { [ollie.id]: GOAL, [kick.id]: 2 };
  assert.equal(resumeTrick(ollie, save), kick);
  assert.equal(resumeTrick(null, save), kick);
  assert.equal(resumeTrick(shove, save), shove);
});

test('a suggested goal follows the inspected move and never points at a completed trick', () => {
  assert.equal(suggestGoal(ollie, {}), varial);
  assert.equal(suggestGoal(triple, {}), triple);
  assert.equal(suggestGoal(byId.get('switch|ollie|base'), {}).stance, 'switch');
  const complete = Object.fromEntries(tricks.map(t => [t.id, GOAL]));
  assert.equal(suggestGoal(ollie, complete), null);
  delete complete['nollie|flip|heel'];
  assert.equal(suggestGoal(ollie, complete).id, 'nollie|flip|heel');
});

test('all 108 routes include exactly the same-stance subsets, once, in dependency order', () => {
  for (const target of tricks) {
    const route = routeTo(target, {});
    assert.equal(route.length, 2 ** target.level);
    assert.equal(new Set(route).size, route.length);
    assert.equal(route.at(-1), target);
    const expected = tricks.filter(t => t.stance === target.stance &&
      t.moves.every(move => target.moves.includes(move)));
    assert.deepEqual(route, expected);
    route.forEach((step, index) => {
      for (const parent of step.requires) assert.ok(route.slice(0, index).includes(parent));
    });
  }
});

test('following each route unlocks its target without changing the checklist', () => {
  for (const target of tricks) {
    let progress = {};
    const route = routeTo(target, progress);
    for (const step of route) {
      for (let i = 0; i < GOAL; i++) {
        assert.equal(nextStep(target, progress), step);
        assert.equal(status(step, progress), 'ready');
        progress = attempt(step, progress, true);
        assert.deepEqual(routeTo(target, progress), route);
      }
    }
    assert.equal(status(target, progress), 'unlocked');
    assert.equal(nextStep(target, progress), null);
  }
});

test('a triple prefers streaks, then practiced moves, then tree order within the goal', () => {
  const progress = { [ollie.id]: GOAL, 'regular|flip|heel': 2, 'switch|shove|bs': 2 };
  assert.equal(nextStep(triple, progress), shove);
  const bail = attempt(kick, progress, false);
  assert.equal(nextStep(triple, bail), kick);
  const streaks = { ...bail, [shove.id]: 1, [kick.id]: 2 };
  assert.equal(nextStep(triple, streaks), kick);
  assert.equal(nextStep(triple, attempt(kick, streaks, false)), shove);
  assert.equal(nextStep(triple, attempt(shove, streaks, true)), shove);
});

test('legacy access skips missing parents without hiding steps needed on another path', () => {
  const progress = readProgress({ [shove.id]: 2, [kick.id]: 1 });
  assert.deepEqual(routeTo(varial, progress), [shove, kick, varial]);
  assert.equal(nextStep(varial, progress), kick);
  assert.equal(nextStep(triple, progress), kick);
  const done = { ...progress, [kick.id]: GOAL };
  assert.equal(nextStep(varial, done), varial);
  assert.equal(nextStep(triple, done), ollie);
  const shortcut = readProgress({ [shove.id]: 2, [varial.id]: 1 });
  assert.deepEqual(routeTo(varial, shortcut), [shove, varial]);
  assert.equal(nextStep(varial, shortcut), varial);
  assert.equal(nextStep(varial, readProgress({ [varial.id]: 2 })), null);
});
