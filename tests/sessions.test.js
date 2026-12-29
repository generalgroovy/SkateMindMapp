import { test } from 'node:test';
import assert from 'node:assert/strict';
import { byId, GOAL, readProgress } from '../game.js';
import {
  IDLE_MS, MAX_SESSIONS, recordAttempt, endSession, readHistory, statsFor, recommend,
} from '../sessions.js';

const ollie = byId.get('regular|ollie|base');
const fakie = byId.get('fakie|ollie|base');
const kick = byId.get('regular|flip|kick');
const heel = byId.get('regular|flip|heel');
const shove = byId.get('regular|shove|bs');
const varial = byId.get('regular|shove_flip|bs_kick');
const unlocked = { [ollie.id]: GOAL };

test('attempts and undo snapshots preserve counts per trick and session', () => {
  const first = recordAttempt([], ollie, true, 0);
  const second = recordAttempt(first, ollie, false, 50);
  const history = recordAttempt(second, fakie, true, 90);
  assert.deepEqual(statsFor(first), { attempts: 1, lands: 1 });
  assert.deepEqual(statsFor(second, fakie), { attempts: 0, lands: 0 });
  assert.deepEqual(statsFor(history, ollie), { attempts: 2, lands: 1 });
  assert.deepEqual(statsFor(history), { attempts: 3, lands: 2 });
  assert.deepEqual(readHistory(JSON.parse(JSON.stringify(history))), history);
  const ended = endSession(history);
  assert.equal(history[0].ended, false);
  assert.equal(ended[0].ended, true);
  assert.equal(endSession(ended), ended);
  assert.deepEqual(endSession([]), []);
  const next = recordAttempt(ended, ollie, true, 91);
  assert.equal(next.length, 2);
  assert.deepEqual(statsFor([next.at(-1)]), { attempts: 1, lands: 1 });
  assert.deepEqual(statsFor(next, ollie), { attempts: 3, lands: 2 });
});

test('idle time starts at the last attempt and backwards clocks start a new session', () => {
  assert.equal(IDLE_MS, 30 * 60 * 1000);
  let history = recordAttempt([], ollie, true, 1);
  history = recordAttempt(history, ollie, false, IDLE_MS);
  history = recordAttempt(history, fakie, true, IDLE_MS + 10);
  assert.equal(history.length, 1);
  assert.equal(history[0].start, 1);
  assert.equal(history[0].last, IDLE_MS + 10);
  history = recordAttempt(history, ollie, true, 2 * IDLE_MS + 10);
  assert.equal(history.length, 2);
  assert.equal(history[0].ended, true);
  history = recordAttempt(history, ollie, false, 5);
  assert.equal(history.length, 3);
  assert.equal(history.at(-1).start, 5);
  assert.deepEqual(readHistory(history), history);
});

test('only the last 30 sessions count and a full catalog still fits an exported backup', () => {
  let history = recordAttempt([], ollie, false, 0);
  assert.equal(MAX_SESSIONS, 30);
  for (let i = 1; i <= MAX_SESSIONS; i++) {
    for (const trick of byId.values()) history = recordAttempt(history, trick, true, i * IDLE_MS);
  }
  assert.equal(history.length, MAX_SESSIONS);
  assert.equal(history[0].start, IDLE_MS);
  assert.deepEqual(statsFor(history, ollie), { attempts: MAX_SESSIONS, lands: MAX_SESSIONS });
  assert.ok(Buffer.byteLength(JSON.stringify(history, null, 2)) < 1_000_000);
  assert.deepEqual(readHistory(history), history);
});

test('legacy saves imply no attempts and malformed imports fail as a whole', () => {
  assert.deepEqual(readHistory(undefined), []);
  const valid = recordAttempt([], ollie, true, 5)[0];
  const counts = (attempts, lands) => ({ [ollie.id]: { attempts, lands } });
  for (const tricks of [null, [], {}, { unknown: { attempts: 1, lands: 1 } }, { [ollie.id]: null },
    counts(0, 0), counts(1, -1), counts(1, 2), counts(1, 0.1), counts(1.5, 1), counts('1', 1),
    counts(Number.MAX_SAFE_INTEGER, 0)]) {
    assert.throws(() => readHistory([{ ...valid, tricks }]));
  }
  for (const invalid of [null, {}, [null], [valid, valid], Array(MAX_SESSIONS + 1).fill({ ...valid, ended: true }),
    [{ ...valid, start: -1 }], [{ ...valid, last: 4 }], [{ ...valid, last: Infinity }],
    [{ ...valid, ended: 1 }], [{ ...valid, last: Number.MAX_SAFE_INTEGER }]]) {
    assert.throws(() => readHistory(invalid));
  }
  assert.deepEqual(readHistory([{ ...valid, extra: true }]), [valid]);
  assert.throws(() => recordAttempt([], { id: 'unknown' }, true, 1));
  assert.throws(() => recordAttempt([], ollie, 'no', 1));
  assert.throws(() => recordAttempt([], ollie, false, -1));
});

test('suggestions prefer live streaks and observed misses over untouched moves', () => {
  let history = recordAttempt([], ollie, true, 1);
  history = recordAttempt(history, ollie, false, 2);
  history = recordAttempt(history, ollie, false, 3);
  const progress = { ...unlocked, [kick.id]: 1, [shove.id]: 2 };
  const options = recommend([varial, heel, ollie, kick, shove, shove], progress, history, 5);
  assert.deepEqual(options.map(x => x.trick), [shove, kick, ollie]);
  assert.match(options[0].reason, /2\/3/);
  assert.match(options[2].reason, /1 of 3/);
  assert.deepEqual(recommend([varial], progress, history, 5), []);
  const migrated = readProgress({ [varial.id]: 1 });
  assert.equal(recommend([kick, varial], migrated, [], 5)[0].trick, varial);
});

test('review suggestions use recent struggles, then stale practice without inventing timestamps', () => {
  const progress = { ...unlocked, [fakie.id]: GOAL };
  const week = 7 * 24 * 60 * 60 * 1000;
  let history = [];
  for (let i = 0; i < 3; i++) history = recordAttempt(history, ollie, false, i);
  const review = now => recommend([fakie, ollie], progress, history, now)[0];
  assert.equal(review(10).trick, ollie);
  for (let i = 0; i < 3; i++) history = recordAttempt(endSession(history), fakie, true, i + 10);
  assert.doesNotMatch(review(12).reason, /recent tries/);
  assert.equal(review(week + 2).trick, ollie);
  assert.match(review(week + 2).reason, /week/);
  assert.doesNotMatch(recommend([fakie], progress, [], week)[0].reason, /week/);
});

test('less visited branches and families break ties while a single miss does not imply a struggle', () => {
  const history = recordAttempt([], kick, false, 1);
  const options = recommend([kick, heel, shove, fakie], unlocked, history, 2);
  assert.deepEqual(options.map(x => x.trick), [fakie, shove, heel]);
  assert.match(options[0].reason, /branch/);
  assert.match(options[1].reason, /family/);
});
