import { test } from 'node:test';
import assert from 'node:assert/strict';
import { byId, tricks, allTricks, GOAL, attempt, backup, readSave } from '../game.js';
import { rewards, xpFor, maxXP } from '../rewards.js';

const ollie = byId.get('regular|ollie|base');
const target = byId.get('regular|shove_flip|bs_kick');
const earned = progress => rewards(progress).badges.filter(b => b.earned).map(b => b.id);
const unlock = list => Object.fromEntries(list.map(t => [t.id, GOAL]));

test('only an unlock earns XP, once, and undo is just restoring the previous save', () => {
  const first = attempt(ollie, {}, true);
  const two = attempt(ollie, first, true);
  const bailed = attempt(ollie, two, false);
  for (const before of [{}, first, two, bailed]) {
    assert.equal(rewards(before).xp, 0);
    assert.deepEqual(earned(before), []);
  }
  const done = attempt(ollie, two, true);
  assert.equal(rewards(done).xp, 25);
  assert.deepEqual(earned(done), ['pop']);
  assert.deepEqual(rewards(attempt(ollie, done, true)), rewards(done));
  assert.equal(rewards(two).xp, 0);
  assert.deepEqual(rewards(attempt(ollie, two, true)), rewards(done));
});

test('level boundaries and badge counts hold from fresh to all 108 unlocked', () => {
  let total = 0;
  for (let i = 0; i <= tricks.length; i++) {
    const stats = rewards(unlock(tricks.slice(0, i)));
    assert.equal(stats.xp, total);
    assert.ok(stats.xp >= stats.floor);
    if (i < tricks.length) {
      assert.ok(stats.xp < stats.next);
      assert.equal(xpFor(tricks[i]), [25, 50, 75, 100][tricks[i].level]);
      total += xpFor(tricks[i]);
    } else {
      assert.equal(stats.level, 10);
      assert.equal(stats.next, 8800);
      assert.equal(stats.xp, 8100);
      assert.equal(stats.badges.filter(b => b.earned).length, 8);
    }
    for (const badge of stats.badges) {
      assert.equal(badge.earned, badge.count === badge.goal);
      assert.ok(badge.count <= badge.goal);
    }
  }
  const bases = unlock(tricks.filter(t => t.level === 0));
  const full = rewards(unlock(allTricks));
  assert.equal(full.xp, maxXP);
  assert.equal(full.level, 12);
  assert.equal(full.next, null);
  assert.equal(full.badges.filter(b => b.earned).length, 10);
  assert.equal(rewards(bases).level, 2);
  assert.deepEqual(earned(bases), ['pop', 'roots']);
});

test('badges distinguish exact moves across stances and singles within one stance', () => {
  const flip = tricks.filter(t => t.id.endsWith('|flip|kick'));
  const almost = [...flip.slice(1), byId.get('regular|flip|heel')];
  assert.ok(!earned(unlock(almost)).includes('mirror'));
  assert.ok(earned(unlock(flip)).includes('mirror'));
  const singles = tricks.filter(t => t.stance === 'switch' && t.level === 1);
  assert.ok(!earned(unlock([...singles.slice(1), flip[0]])).includes('singles'));
  assert.ok(earned(unlock(singles)).includes('singles'));
});

test('goal travels with v2 saves without granting access or losing v1 imports', () => {
  const progress = { [ollie.id]: 2 };
  assert.deepEqual(readSave(JSON.parse(JSON.stringify(backup(progress, target)))), { progress, goal: target });
  assert.deepEqual(readSave(backup(progress)), { progress, goal: null });
  assert.equal(rewards(readSave({ [target.id]: 2 }).progress).xp, 75);
  for (const goal of [null, 42, 'regular', {}, [target.id], 'trick-that-does-not-exist']) {
    assert.throws(() => readSave({ version: 2, progress, goal }));
  }
  assert.throws(() => readSave({ version: 1, progress, goal: target.id }));
});
