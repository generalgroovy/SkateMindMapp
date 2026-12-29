import { allTricks, mastered } from './game.js';

// Lines use only mastered tricks. Keep this round separate from unlock
// streaks so a retry never resets an earned skill or pays XP twice.
export const lineLength = 3;

export function poolFor(progress, stance = '') {
  return allTricks.filter(t => (!stance || t.stance === stance) && mastered(t, progress));
}

export function drawLine(pool, previous = [], random = Math.random) {
  if (pool.length < lineLength) return null;
  const choices = [...pool];
  const moves = Array.from({ length: lineLength }, () =>
    choices.splice(Math.floor(random() * choices.length), 1)[0]);
  // Even a pool of exactly three should give a fresh order on Shuffle.
  if (moves.every((t, i) => previous[i] === t)) moves.push(moves.shift());
  return { moves, count: 0, bailed: false };
}

export function lineAttempt(round, landed) {
  if (round.count === round.moves.length) return round;
  return { moves: round.moves, count: landed ? round.count + 1 : 0, bailed: !landed };
}
