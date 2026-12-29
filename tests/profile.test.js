import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allTricks, tricks, byId, GOAL, status, attempt, STORAGE_KEY, LEGACY_KEY } from '../game.js';
import { parkNames, parkTricks } from '../park.js';
import { deckOptions } from '../decks.js';
import { rewards } from '../rewards.js';
import { routeTo, nextStep } from '../routes.js';
import { recordAttempt } from '../sessions.js';
import { encodeProfile, decodeProfile, emptyProfile, readProfile, PROFILE_KEY } from '../profile.js';

const ollie = tricks[0];
const goal = byId.get('regular|shove_flip|bs_kick');
const storage = records => ({ getItem: key => records[key] ?? null });
const roundTrip = data => decodeProfile(JSON.parse(encodeProfile(data)));

test('all Android 1.3 raw and exported statuses load without touching the old record', () => {
  for (const trick of tricks) {
    for (const mark of [0, 1, 2]) {
      const progress = { [trick.id]: mark };
      for (const input of [progress, { version: 1, progress }]) {
        const source = { [LEGACY_KEY]: JSON.stringify(input) };
        const profile = readProfile(storage(source));
        assert.deepEqual(profile.progress, mark ? { [trick.id]: mark === 2 ? GOAL : 0 } : {});
        assert.deepEqual(profile.sessions, []);
        assert.deepEqual(roundTrip(profile), profile);
        assert.equal(source[LEGACY_KEY], JSON.stringify(input));
      }
    }
  }
});

test('v2 streaks and goals override v1, v3 wins, damaged newer data never falls back silently', () => {
  const progress = { [ollie.id]: 3, 'regular|flip|kick': 2, 'regular|shove|bs': 0 };
  const records = {
    [LEGACY_KEY]: JSON.stringify({ [ollie.id]: 1 }),
    [STORAGE_KEY]: JSON.stringify({ version: 2, progress, goal: goal.id }),
  };
  const v2 = readProfile(storage(records));
  assert.deepEqual(v2, { ...emptyProfile(), progress, goal });
  const v3 = { ...v2, sessions: recordAttempt([], ollie, true, 12), deck: 'race' };
  records[PROFILE_KEY] = encodeProfile(v3);
  assert.deepEqual(readProfile(storage(records)), v3);
  for (const bad of ['{', '{}', 'null', '{"version":4}', '{"version":3,"progress":{}}']) {
    records[PROFILE_KEY] = bad;
    assert.throws(() => readProfile(storage(records)));
  }
  assert.equal(JSON.parse(records[STORAGE_KEY]).goal, goal.id);
});

test('a damaged v2 wrapper never promotes a streak of two to a v1 unlock', () => {
  const progress = { [ollie.id]: 2 };
  for (const bad of [progress, { progress }, { version: 1, progress }]) {
    assert.throws(() => readProfile(storage({ [STORAGE_KEY]: JSON.stringify(bad) })));
  }
  assert.throws(() => decodeProfile({ progress }));
  assert.equal(decodeProfile(progress).progress[ollie.id], 3);
  assert.equal(decodeProfile({ version: 2, progress }).progress[ollie.id], 2);
});

test('all park goals have legal same-track routes, unique IDs and independent progress', () => {
  assert.equal(allTricks.length, 132);
  assert.equal(byId.size, 132);
  for (const key of Object.keys(parkNames)) {
    assert.equal(parkTricks.filter(t => t.stance === key).length, 8);
  }
  for (const target of parkTricks) {
    let progress = {};
    for (const step of routeTo(target, progress)) {
      assert.equal(nextStep(target, progress), step);
      assert.equal(step.stance, target.stance);
      assert.equal(status(step, progress), 'ready');
      for (let i = 0; i < GOAL; i++) progress = attempt(step, progress, true);
    }
    assert.equal(status(target, progress), 'unlocked');
    assert.equal(nextStep(target, progress), null);
    assert.equal(roundTrip({ ...emptyProfile(), progress, goal: target }).goal, target);
    assert.equal(rewards(progress).flat, 0);
    assert.equal(rewards(progress).badges.find(b => b.id === 'tree').earned, false);
  }
});

test('only earned decks can be equipped and malformed v3 fields are rejected', () => {
  const profile = { ...emptyProfile(), deck: 'race' };
  assert.equal(roundTrip(profile).deck, 'bolt');
  profile.progress[ollie.id] = 3;
  assert.equal(roundTrip(profile).deck, 'race');
  const all = Object.fromEntries(allTricks.map(t => [t.id, GOAL]));
  assert.ok(deckOptions(rewards(all)).every(d => d.earned));
  for (const bad of [{ deck: '__proto__' }, { sessions: [{}] }, { goal: '' }, { progress: { fake: 3 } }]) {
    assert.throws(() => decodeProfile({ ...JSON.parse(encodeProfile(profile)), ...bad }));
  }
});
