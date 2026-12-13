import { describe, expect, it } from 'vitest';
import { GOLF_CLUBS, golfDistances, golfHole, golfShot } from './numberGolf';

describe('Number Golf', () => {
  it('keeps strokes within the course and rejects fractional shots', () => {
    const [plus, minus, double, halve] = GOLF_CLUBS;
    expect(golfShot(7, plus)).toBe(12);
    expect(golfShot(7, minus)).toBe(4);
    expect(golfShot(7, double)).toBe(14);
    expect(golfShot(14, halve)).toBe(7);
    expect(golfShot(7, halve)).toBeNull();
    expect(golfShot(96, plus)).toBeNull();
    expect(golfShot(2, minus)).toBeNull();
  });

  it('sets par from the shortest legal path and keeps every generated hole reachable', () => {
    for (let seed = 0; seed < 40; seed++) {
      for (let hole = 1; hole <= 5; hole++) {
        const { start, target, shortest, par, computerStrokes } = golfHole(seed, hole);
        expect(golfDistances(start).get(target)).toBe(shortest);
        expect(shortest).toBeGreaterThanOrEqual(3);
        expect(par).toBe(shortest + 1);
        expect([shortest, shortest + 2]).toContain(computerStrokes);
      }
    }
  });
});
