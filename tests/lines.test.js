import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tricks, GOAL } from '../game.js';
import { drawLine, poolFor, lineAttempt } from '../lines.js';

test('a line requires three different unlocked moves, optionally in one stance', () => {
  const progress = { [tricks[0].id]: GOAL, [tricks[1].id]: 2, [tricks[27].id]: GOAL };
  assert.equal(drawLine(poolFor(progress)), null);
  progress[tricks[1].id] = GOAL;
  assert.equal(drawLine(poolFor(progress, 'regular')), null);
  for (const n of [0, .45, .999]) {
    const pool = poolFor(progress);
    const first = drawLine(pool, [], () => n);
    const second = drawLine(pool, first.moves, () => n);
    assert.deepEqual(new Set(first.moves), new Set([tricks[0], tricks[1], tricks[27]]));
    assert.notDeepEqual(first.moves, second.moves);
    assert.equal(pool.length, 3);
  }
  const all = Object.fromEntries(tricks.map(t => [t.id, GOAL]));
  assert.ok(drawLine(poolFor(all, 'switch')).moves.every(t => t.stance === 'switch'));
});

test('a bail restarts the same line, the previous state supports undo, and wins are final', () => {
  const round = drawLine(tricks);
  const two = lineAttempt(lineAttempt(round, true), true);
  const miss = lineAttempt(two, false);
  assert.equal(miss.count, 0);
  assert.equal(miss.bailed, true);
  assert.equal(miss.moves, round.moves);
  assert.equal(two.count, 2);
  const won = lineAttempt(two, true);
  assert.equal(won.count, 3);
  assert.equal(lineAttempt(won, false), won);
});
