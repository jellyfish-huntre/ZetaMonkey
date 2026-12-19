import type { Operation } from './mathEngine';

export interface TargetTile {
  numerator: number;
  denominator: number;
  expression: string;
}

export const createTargetTile = (number: number): TargetTile => ({
  numerator: number, denominator: 1, expression: String(number),
});

export const formatTargetTile = ({ numerator, denominator }: TargetTile) =>
  denominator === 1 ? String(numerator) : `${numerator}/${denominator}`;

export function combineTargetTiles(left: TargetTile, operator: Operation, right: TargetTile): TargetTile | null {
  const a = left.numerator;
  const b = left.denominator;
  const c = right.numerator;
  const d = right.denominator;
  let numerator: number;
  let denominator: number;
  switch (operator) {
    case '+': numerator = a * d + c * b; denominator = b * d; break;
    case '-': numerator = a * d - c * b; denominator = b * d; break;
    case '*': numerator = a * c; denominator = b * d; break;
    case '/': numerator = a * d; denominator = b * c; break;
  }
  if (denominator === 0) return null;
  if (denominator < 0) {
    numerator = -numerator;
    denominator = -denominator;
  }

  let divisor = denominator;
  for (let remainder = Math.abs(numerator) % divisor; remainder !== 0;) {
    const next = divisor % remainder;
    divisor = remainder;
    remainder = next;
  }
  return {
    numerator: numerator / divisor,
    denominator: denominator / divisor,
    expression: `(${left.expression}${operator}${right.expression})`,
  };
}

export const displayTargetExpression = (expression: string) => expression
  .replace(/\s*([*+/-])\s*/g, (_, operator: Operation) => ` ${TARGET_OPERATORS[operator].symbol} `);

export const TARGET_OPERATORS = {
  '+': { symbol: '+', label: 'Add' },
  '-': { symbol: '−', label: 'Subtract' },
  '*': { symbol: '×', label: 'Multiply' },
  '/': { symbol: '÷', label: 'Divide' },
} satisfies Record<Operation, { symbol: string; label: string }>;
