import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  stances, tricks, allTricks, byId, status, mastered, missing, matchesSearch, attempt, followUps,
  practiceOrder, practiceSteps, readProgress, backup,
} from '../game.js';

const ollie = byId.get('regular|ollie|base');
const fakie = byId.get('fakie|ollie|base');
const shove = byId.get('regular|shove|bs');
const kick = byId.get('regular|flip|kick');
const varial = byId.get('regular|shove_flip|bs_kick');
const hardflip = byId.get('regular|shove_flip|fs_kick');

function landThree(trick, progress) {
  for (let i = 0; i < 3; i++) progress = attempt(trick, progress, true);
  return progress;
}

test('every stance has one foundation, six singles, twelve doubles and eight triples', () => {
  assert.equal(tricks.length, 108);
  assert.equal(new Set(tricks.map(t => t.id)).size, 108);
  assert.equal(byId.size, allTricks.length);
  assert.equal(practiceOrder(tricks, {}).length, 4);
  for (const stance of Object.keys(stances)) {
    const branch = tricks.filter(t => t.stance === stance);
    assert.deepEqual([0, 1, 2, 3].map(n => branch.filter(t => t.level === n).length), [1, 6, 12, 8]);
    assert.equal(new Set(branch.map(t => t.name)).size, 27);
    for (const trick of branch) {
      assert.equal(trick.requires.length, trick.level);
      for (const parent of trick.requires) {
        assert.equal(parent.stance, stance);
        assert.equal(parent.level, trick.level - 1);
        assert.ok(parent.moves.every(move => trick.moves.includes(move)));
        assert.ok(parent.next.includes(trick));
      }
    }
  }
});

test('search accepts skate shorthand and spacing while preserving direction and component order', () => {
  for (const trick of tricks) {
    assert.ok(matchesSearch(trick, trick.name));
    assert.ok(matchesSearch(trick, ''));
    for (const move of trick.moves) assert.ok(matchesSearch(trick, move));
  }
  for (const query of ['Backside shove it', 'B.S. shuvit', 'bs shoveit', 'back-side shuv-it']) {
    assert.ok(matchesSearch(shove, query));
    assert.ok(matchesSearch(varial, query));
    assert.ok(!matchesSearch(hardflip, query));
  }
  assert.ok(matchesSearch(hardflip, 'frontside shove it + kick flip'));
  assert.ok(!matchesSearch(varial, 'frontside shove it + kick flip'));
  assert.ok(!matchesSearch(varial, 'backside kickflip'));
});

test('three consecutive lands unlock a trick and a bail resets only the chosen streak', () => {
  let progress = attempt(ollie, {}, true);
  progress = attempt(fakie, progress, true);
  progress = attempt(ollie, progress, true);
  assert.equal(progress[ollie.id], 2);
  assert.equal(status(kick, progress), 'locked');
  const before = progress;
  progress = attempt(ollie, progress, false);
  assert.equal(progress[ollie.id], 0);
  assert.equal(progress[fakie.id], 1);
  assert.equal(before[ollie.id], 2);
  progress = landThree(ollie, progress);
  assert.ok(mastered(ollie, progress));
  const options = followUps(ollie, progress);
  assert.equal(options.length, 6);
  assert.notEqual(options[0].family, options[1].family);
  assert.ok(followUps(ollie, progress).every(t => t.stance === 'regular' && t.level === 1));
  assert.equal(attempt(ollie, progress, false), progress);
  assert.equal(attempt(ollie, progress, true), progress);
});

test('a double needs the exact two moves in the same stance', () => {
  let progress = landThree(ollie, {});
  assert.equal(attempt(varial, progress, true), progress);
  progress = landThree(shove, progress);
  assert.ok(followUps(shove, progress).includes(kick));
  assert.deepEqual(missing(varial, progress).map(t => t.id), [kick.id]);
  assert.equal(status(varial, progress), 'locked');
  progress = landThree(kick, progress);
  assert.equal(status(varial, progress), 'ready');
  assert.equal(varial.name, 'Varial kickflip');
  assert.equal(status(hardflip, progress), 'locked');
  assert.equal(status(byId.get('switch|shove_flip|bs_kick'), progress), 'locked');
  assert.deepEqual(followUps(kick, progress).map(t => t.id), [varial.id]);
});

test('locked combos lead to playable steps in the same stance, strongest streak first', () => {
  for (const target of tricks.filter(t => t.level > 0)) {
    const foundation = byId.get(target.stance + '|ollie|base');
    assert.deepEqual(practiceSteps(target, {}), [foundation]);
  }
  const triple = byId.get('regular|shove_bodyvarial_flip|bs_bs_kick');
  const rotation = byId.get('regular|bodyvarial|bs');
  const save = { [ollie.id]: 3, [kick.id]: 2, [shove.id]: 1 };
  assert.deepEqual(practiceSteps(triple, save), [kick, shove, rotation]);
  assert.deepEqual(practiceSteps(varial, { [kick.id]: 0 }), [kick, ollie]);
  assert.deepEqual(practiceSteps(varial, landThree(shove, save)), [kick]);
});

test('matching shove and body rotations lead to the corresponding 180', () => {
  for (const direction of ['fs', 'bs']) {
    const move = byId.get('regular|shove|' + direction);
    const rotation = byId.get('regular|bodyvarial|' + direction);
    const progress = landThree(move, landThree(ollie, {}));
    assert.equal(followUps(move, progress)[0], rotation);
    const next = followUps(rotation, landThree(rotation, progress));
    assert.equal(next[0].name, direction.toUpperCase() + ' 180');
  }
});

test('each of the eight triples opens only after all three matching pairs', () => {
  for (const trick of tricks.filter(t => t.level === 3)) {
    const save = Object.fromEntries(trick.requires.map(t => [t.id, 3]));
    assert.equal(status(trick, save), 'ready');
    for (const parent of trick.requires) {
      assert.equal(status(trick, { ...save, [parent.id]: 2 }), 'locked');
    }
  }
});

test('following suggestions never dead-ends before all 108 unlock', () => {
  let progress = {};
  let trick = ollie;
  for (let i = 0; i < 108; i++) {
    assert.ok(trick);
    assert.equal(status(trick, progress), 'ready');
    progress = landThree(trick, progress);
    const options = followUps(trick, progress);
    assert.ok(options.every(t => status(t, progress) === 'ready'));
    assert.equal(new Set(options).size, options.length);
    trick = options[0];
  }
  assert.equal(trick, undefined);
  assert.ok(tricks.every(t => mastered(t, progress)));
});

test('v1 imports keep Solid unlocks and Wonky access without inventing streaks', () => {
  const legacy = { [ollie.id]: 0, [kick.id]: 2, [varial.id]: 1 };
  const migrated = readProgress(legacy);
  assert.deepEqual(migrated, { [kick.id]: 3, [varial.id]: 0 });
  assert.deepEqual(readProgress({ version: 1, progress: legacy }), migrated);
  assert.equal(status(varial, migrated), 'ready');
  assert.equal(status(shove, migrated), 'locked');
  assert.equal(practiceOrder(tricks, migrated)[0], varial);
  assert.equal(landThree(varial, migrated)[varial.id], 3);
});

test('v2 round-trips all streaks, including two lands and a missed attempt', () => {
  const progress = { [ollie.id]: 3, [kick.id]: 2, [shove.id]: 1, [fakie.id]: 0 };
  const restored = readProgress(JSON.parse(JSON.stringify(backup(progress))));
  assert.deepEqual(restored, progress);
  assert.equal(status(kick, restored), 'ready');
  assert.ok(mastered(kick, attempt(kick, restored, true)));
});

test('malformed saves never count as a valid replacement', () => {
  for (const invalid of [null, [], 1, { version: 3, progress: {} }, { progress: null },
    { unknown: 2 }, { [kick.id]: 3 }, { [shove.id]: '2' }, backup({ [kick.id]: 4 }),
    backup({ [kick.id]: 1.5 }), backup({ [kick.id]: -1 })]) {
    assert.throws(() => readProgress(invalid));
  }
});
