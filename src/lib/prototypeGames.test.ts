import { describe, expect, it } from 'vitest';
import {
  botMissingPuzzle, computerCrossing, crossingHand, crossingPlacements, CROSS_WIDTH, dealTiles,
  evaluateTiles, makeMissingPuzzle, newCrossBoard, placeCrossing, type Tile,
} from './prototypeGames';

describe('party game prototypes', () => {
  it('evaluates expressions with normal precedence and rejects invalid results', () => {
    expect(evaluateTiles([3, '+', 4, '*', 5])).toBe(23);
    expect(evaluateTiles([9, '/', 2])).toBeNull();
    expect(evaluateTiles([8, '/', 3, '*', 3])).toBe(8);
    expect(evaluateTiles([8, '/', 0])).toBeNull();
    expect(evaluateTiles([3, '-', 7])).toBeNull();
  });

  it('rejects ambiguous hidden operators and always builds solvable bot puzzles', () => {
    const ambiguous: Tile[] = [4, '*', 2];
    expect(makeMissingPuzzle(ambiguous, 1, [2, 4, 8, 9])).not.toBeNull();
    expect(makeMissingPuzzle([2, '+', 2], 1, [2, 4, 8, 9])).toBeNull();
    for (let seed = 0; seed < 50; seed++) {
      const hand = dealTiles(seed);
      const puzzle = botMissingPuzzle(hand, seed);
      expect(makeMissingPuzzle(puzzle.tiles, puzzle.hole, hand)).toEqual(puzzle);
      expect(puzzle.choices.length).toBeGreaterThan(1);
    }
  });

  it('places a legal crossing through a shared numeric anchor without replacing it', () => {
    const board = newCrossBoard();
    const center = Math.floor(board.length / 2);
    expect(crossingPlacements(board, [2, '+', 3], 'across')).toEqual([]);
    const move = crossingPlacements(board, [7, '+', 5], 'across').find(option => option.cells.at(-1) === center);
    expect(move).toBeDefined();
    if (!move) return;
    expect(move.score).toBe(6);
    const next = placeCrossing(board, move, 'you');
    expect(next[center]).toEqual({ symbol: 12, owner: null });
    expect(next[move.start]).toEqual({ symbol: 7, owner: 'you' });
    const computer = computerCrossing(next, crossingHand(next, 5), 5);
    expect(computer).toBeDefined();
    if (computer?.direction === 'across') {
      expect(computer.cells.every(cell => Math.floor(cell / CROSS_WIDTH) === Math.floor(computer.start / CROSS_WIDTH))).toBe(true);
    }
  });
});
