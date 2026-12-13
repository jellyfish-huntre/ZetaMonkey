import { createSeededRandom, type Operation } from './mathEngine';

export const OPERATORS = ['+', '-', '*', '/'] as const;
export const OPERATOR_SYMBOL: Record<Operation, string> = { '+': '+', '-': '−', '*': '×', '/': '÷' };
export type Tile = number | Operation;

export const tileText = (tile: Tile) => typeof tile === 'number' ? String(tile) : OPERATOR_SYMBOL[tile];
export const expressionText = (tiles: Tile[]) => tiles.map(tileText).join(' ');

const calculate = (left: number, operator: Operation, right: number): number => {
  switch (operator) {
    case '+': return left + right;
    case '-': return left - right;
    case '*': return left * right;
    case '/': return right === 0 ? NaN : left / right;
  }
};

export function evaluateTiles(tiles: Tile[], max = 999): number | null {
  if (tiles.length !== 3 && tiles.length !== 5) return null;
  const [a, op, b, second, c] = tiles;
  if (typeof a !== 'number' || typeof b !== 'number' || typeof op !== 'string') return null;
  let result = calculate(a, op, b);
  if (tiles.length === 5) {
    if (typeof second !== 'string' || typeof c !== 'number') return null;
    const rightFirst = (op === '+' || op === '-') && (second === '*' || second === '/');
    result = rightFirst ? calculate(a, op, calculate(b, second, c)) : calculate(result, second, c);
  }
  const rounded = Math.round(result);
  return Math.abs(rounded - result) < 1e-9 && rounded >= 0 && rounded <= max ? rounded : null;
}

export function dealTiles(seed: number, anchor?: number) {
  const random = createSeededRandom(seed);
  const numbers = new Set<number>(anchor === undefined ? [] : [anchor]);
  while (numbers.size < 4) numbers.add(2 + Math.floor(random() * 11));
  return [...numbers];
}

export function puzzleExpressions(hand: number[], expanded = true) {
  const expressions: Tile[][] = [];
  for (const a of hand) {
    for (const b of hand.filter(number => number !== a)) {
      for (const operator of OPERATORS) {
        const pair = [a, operator, b];
        if (evaluateTiles(pair) !== null) expressions.push(pair);
        if (!expanded) continue;
        for (const c of hand.filter(number => number !== a && number !== b)) {
          for (const second of OPERATORS) {
            const triple = [...pair, second, c];
            if (evaluateTiles(triple) !== null) expressions.push(triple);
          }
        }
      }
    }
  }
  return expressions;
}

export const pick = <Item>(items: Item[], seed: number): Item => items[Math.floor(createSeededRandom(seed)() * items.length)];

export const botSolveMs = (tiles: Tile[], seed: number) => {
  const hardOperators = tiles.filter(tile => tile === '*' || tile === '/').length;
  const largest = Math.max(...tiles.filter((tile): tile is number => typeof tile === 'number'));
  return 2600 + hardOperators * 1400 + (tiles.length === 5 ? 2200 : 0) + largest * 140
    + Math.floor(createSeededRandom(seed)() * 3200);
};

export interface MissingPuzzle {
  tiles: Tile[];
  hole: number;
  result: number;
  choices: Tile[];
}

export function makeMissingPuzzle(tiles: Tile[], hole: number, hand: number[]): MissingPuzzle | null {
  const result = evaluateTiles(tiles);
  const hidden = tiles[hole];
  if (result === null || hidden === undefined) return null;
  const choices: Tile[] = typeof hidden === 'number'
    ? hand.filter(number => !tiles.some((tile, index) => tile === number && index !== hole))
    : [...OPERATORS];
  const valid = choices.filter(choice => evaluateTiles(tiles.map((tile, index) => index === hole ? choice : tile)) === result);
  return valid.length === 1 && valid[0] === hidden ? { tiles, hole, result, choices } : null;
}

export function botMissingPuzzle(hand: number[], seed: number): MissingPuzzle {
  const puzzles = puzzleExpressions(hand, false).flatMap(tiles =>
    tiles.flatMap((_, index) => makeMissingPuzzle(tiles, index, hand) ?? []));
  return pick(puzzles, seed);
}

export const CROSS_WIDTH = 9;
export type Side = 'you' | 'bot';
type BoardSymbol = Tile | '=';
export type CrossBoard = ({ symbol: BoardSymbol; owner: Side | null } | null)[];
export type Direction = 'across' | 'down';
export interface Placement {
  start: number;
  direction: Direction;
  cells: number[];
  symbols: BoardSymbol[];
  score: number;
}

export function newCrossBoard(): CrossBoard {
  const board: CrossBoard = Array.from({ length: CROSS_WIDTH ** 2 }, () => null);
  board[Math.floor(board.length / 2)] = { symbol: 12, owner: null };
  return board;
}

export function crossingPlacements(board: CrossBoard, tiles: Tile[], direction: Direction): Placement[] {
  const result = evaluateTiles(tiles, 99);
  if (result === null || tiles.length !== 3) return [];
  const symbols: BoardSymbol[] = [...tiles, '=', result];
  const step = direction === 'across' ? 1 : CROSS_WIDTH;
  const placements: Placement[] = [];
  for (let start = 0; start < board.length; start++) {
    const axis = direction === 'across' ? start % CROSS_WIDTH : Math.floor(start / CROSS_WIDTH);
    if (axis + symbols.length > CROSS_WIDTH) continue;
    const cells = symbols.map((_, index) => start + index * step);
    let reused = 0;
    let valid = true;
    for (const [offset, index] of cells.entries()) {
      const existing = board[index];
      if (!existing) continue;
      if (typeof existing.symbol !== 'number' || existing.symbol !== symbols[offset]) { valid = false; break; }
      reused++;
    }
    if (valid && reused > 0) placements.push({ start, direction, cells, symbols, score: symbols.length + reused });
  }
  return placements;
}

export const placeCrossing = (board: CrossBoard, placement: Placement, owner: Side): CrossBoard => {
  const next = [...board];
  placement.cells.forEach((index, offset) => { next[index] ??= { symbol: placement.symbols[offset], owner }; });
  return next;
};

export function crossingHand(board: CrossBoard, seed: number) {
  const anchors = board.flatMap(cell => typeof cell?.symbol === 'number' ? [cell.symbol] : []);
  const anchor = pick(anchors, seed + 19);
  return dealTiles(seed, anchor);
}

export function computerCrossing(board: CrossBoard, hand: number[], seed: number) {
  const moves = puzzleExpressions(hand, false).flatMap(tiles =>
    [...crossingPlacements(board, tiles, 'across'), ...crossingPlacements(board, tiles, 'down')]);
  if (!moves.length) return null;
  const best = Math.max(...moves.map(move => move.score));
  return pick(moves.filter(move => move.score === best), seed);
}
