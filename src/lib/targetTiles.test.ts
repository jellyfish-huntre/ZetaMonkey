import { describe, expect, it } from 'vitest';
import { scoreTargetExpression } from './partyGame';
import { combineTargetTiles, createTargetTile, formatTargetTile } from './targetTiles';

describe('Target Builder tiles', () => {
  it('preserves exact fractions and submits the original numbers in the correct grouping', () => {
    const [nine, three, eight, secondThree] = [9, 3, 8, 3].map(createTargetTile);
    const quotient = combineTargetTiles(eight, '/', secondThree)!;
    expect(formatTargetTile(quotient)).toBe('8/3');
    const difference = combineTargetTiles(three, '-', quotient)!;
    expect(formatTargetTile(difference)).toBe('1/3');
    const product = combineTargetTiles(nine, '/', difference)!;
    expect(formatTargetTile(product)).toBe('27');
    expect(scoreTargetExpression(product.expression, [9, 3, 8, 3], 27)).toBe(3);
    expect(scoreTargetExpression(product.expression, [9, 3, 8], 27)).toBeNull();
  });

  it('keeps operand order and rejects division by a zero result', () => {
    const [two, four, duplicateFour] = [2, 4, 4].map(createTargetTile);
    const negative = combineTargetTiles(two, '-', four)!;
    expect(formatTargetTile(negative)).toBe('-2');
    expect(formatTargetTile(combineTargetTiles(four, '/', negative)!)).toBe('-2');
    const zero = combineTargetTiles(four, '-', duplicateFour)!;
    expect(combineTargetTiles(two, '/', zero)).toBeNull();
  });
});
