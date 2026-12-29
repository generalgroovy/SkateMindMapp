import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newMatch, skateAttempt, undoTurn } from '../skate.js';

const play = (match, ...results) => results.reduce(skateAttempt, match);

test('two to five players, useful defaults, trimmed and disambiguated names', () => {
  for (const bad of [null, [], ['A'], Array(6).fill('')]) {
    assert.throws(() => newMatch(bad), RangeError);
  }
  const game = newMatch([' Ana ', '  ', 'Ana', '<b>Kit</b>', 'Jay']);
  assert.deepEqual(game.names, ['Ana #1', 'Player 2', 'Ana #3', '<b>Kit</b>', 'Jay']);
  assert.deepEqual(game.letters, [0, 0, 0, 0, 0]);
  assert.equal(new Set(newMatch(['Max', 'Max', 'Max #1']).names).size, 3);
  assert.equal(undoTurn(game), game);
});

test('missing a set rotates the lead, matching laps the roster and keeps the setter', () => {
  const first = newMatch(['A', 'B', 'C']);
  const missed = skateAttempt(first, false);
  assert.equal(missed.setter, 1);
  assert.equal(missed.turn, 1);
  assert.deepEqual(missed.letters, [0, 0, 0]);
  const chosen = { ...missed, trick: 'Switch · Kickflip' };
  const set = skateAttempt(chosen, true);
  assert.equal(set.turn, 2);
  assert.equal(set.trick, chosen.trick);
  const last = skateAttempt(set, false);
  assert.equal(last.turn, 0);
  assert.equal(last.trick, chosen.trick);
  const round = skateAttempt(last, true);
  assert.equal(round.setter, 1);
  assert.equal(round.turn, 1);
  assert.equal(round.trick, 'Freestyle');
  assert.deepEqual(round.letters, [0, 0, 1]);
  assert.deepEqual(first.letters, [0, 0, 0]);
  assert.equal(undoTurn(undoTurn(undoTurn(round))), chosen);
});

test('a defender gets two tries on E, with reversible retry, elimination and winner', () => {
  let game = newMatch(['A', 'B']);
  for (let i = 0; i < 4; i++) game = play(game, true, false);
  const defending = skateAttempt(game, true);
  const retry = skateAttempt(defending, false);
  assert.equal(retry.turn, 1);
  assert.equal(retry.retry, true);
  assert.deepEqual(retry.letters, [0, 4]);
  assert.equal(undoTurn(retry), defending);

  const saved = skateAttempt(retry, true);
  assert.equal(saved.turn, 0);
  assert.equal(saved.retry, false);
  assert.equal(saved.winner, null);
  assert.deepEqual(saved.letters, [0, 4]);
  const win = skateAttempt(retry, false);
  assert.equal(win.winner, 0);
  assert.deepEqual(win.letters, [0, 5]);
  assert.equal(skateAttempt(win, true), win);
  assert.equal(undoTurn(win), retry);
  assert.equal(undoTurn(undoTurn(win)), defending);
});

test('five-player games skip eliminated defenders for both matching and passing the lead', () => {
  let game = newMatch(['A', 'B', 'C', 'D', 'E']);
  for (let i = 0; i < 4; i++) game = play(game, true, false, true, false, false);
  const firstOut = play(game, true, false, false);
  assert.equal(firstOut.turn, 2);
  assert.equal(firstOut.winner, null);
  const backToA = play(firstOut, true, false, false, false, false);
  assert.deepEqual(backToA.letters, [0, 5, 0, 5, 5]);
  const next = skateAttempt(backToA, false);
  assert.equal(next.setter, 2);
  assert.equal(skateAttempt(next, true).turn, 0);
  assert.equal(skateAttempt(next, false).setter, 0);
  let finish = next;
  for (let i = 0; i < 4; i++) finish = play(finish, true, false);
  assert.equal(play(finish, true, false, false).winner, 2);
});
