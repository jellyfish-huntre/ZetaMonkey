import { describe, expect, it } from 'vitest';
import { computerFactorMove, estimatePuzzle, estimationPoints, factorLink, factorMarket, wagerPuzzle } from './prototypeExtraGames';

describe('additional party prototypes', () => {
  it('scores estimates by absolute distance and rewards ties equally', () => {
    expect(estimationPoints(100, 99, 104)).toEqual({ you: 1, bot: 0 });
    expect(estimationPoints(100, 95, 105)).toEqual({ you: 1, bot: 1 });
    expect(estimationPoints(100, null, 104)).toEqual({ you: 0, bot: 1 });
    expect(estimatePuzzle(17)).toEqual(estimatePuzzle(17));
  });

  it('deals a playable factor market and has the computer use a trap when available', () => {
    for (let seed = 0; seed < 50; seed++) {
      const { anchor, market } = factorMarket(seed);
      expect(market).not.toContain(anchor);
      expect(market.length).toBe(new Set(market).size);
      expect(market.filter(tile => factorLink(anchor, tile)).length).toBeGreaterThan(1);
    }
    expect(computerFactorMove(6, [2, 12, 5, 7], 42)).not.toBeNull();
    expect(computerFactorMove(10, [3, 7, 9], 42)).toBeNull();
    expect(computerFactorMove(6, [18, 4, 8], 42)).toBe(18);
  });

  it('generates positive integer wager answers and valid computer stakes', () => {
    for (let seed = 0; seed < 50; seed++) {
      const puzzle = wagerPuzzle(seed);
      expect(Number.isInteger(puzzle.answer)).toBe(true);
      expect(puzzle.answer).toBeGreaterThan(0);
      expect([1, 2, 3]).toContain(puzzle.computerStake);
      expect(['Easy', 'Standard', 'Hard']).toContain(puzzle.difficulty);
    }
  });
});
