import { createSeededRandom } from './mathEngine';
import { pick } from './prototypeGames';

export function estimatePuzzle(seed: number) {
  const random = createSeededRandom(seed);
  const number = () => 20 + Math.floor(random() * 75);
  const a = number();
  const b = number();
  const c = number();
  const d = number();
  const round = (value: number) => Math.round(value / 10) * 10;
  const options = [
    { text: `(${a} × ${b}) + (${c} × ${d})`, exact: a * b + c * d, estimate: round(a) * round(b) + round(c) * round(d) },
    { text: `(${a} + ${b} + ${c}) × ${d}`, exact: (a + b + c) * d, estimate: (round(a) + round(b) + round(c)) * round(d) },
    { text: `(${a} × ${b}) × ${Math.floor(d / 10)}`, exact: a * b * Math.floor(d / 10), estimate: round(a) * round(b) * Math.floor(d / 10) },
  ];
  const puzzle = options[Math.floor(random() * options.length)];
  const jitter = Math.round((random() - .5) * puzzle.estimate * .04);
  return { ...puzzle, computerGuess: puzzle.estimate + jitter };
}

export function estimationPoints(exact: number, you: number | null, bot: number) {
  const difference = you === null ? Infinity : Math.abs(exact - you);
  const computerDifference = Math.abs(exact - bot);
  return { you: Number(difference <= computerDifference), bot: Number(computerDifference <= difference) };
}

export const factorLink = (current: number, next: number) => current % next === 0 || next % current === 0;

export function factorMarket(seed: number) {
  const anchor = pick([6, 8, 9, 10, 12, 15, 18], seed);
  const values = [2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 15, 16, 18, 20, 21, 24, 25, 27, 28, 30, 32, 35, 36, 40, 42, 45, 48, 54, 60];
  const random = createSeededRandom(seed + 17);
  const draw = (pool: number[], count: number) => Array.from({ length: Math.min(pool.length, count) },
    () => pool.splice(Math.floor(random() * pool.length), 1)[0]);
  const linked = draw(values.filter(value => value !== anchor && factorLink(anchor, value)), 5);
  const others = draw(values.filter(value => value !== anchor && !factorLink(anchor, value)), 7);
  return { anchor, market: [...linked, ...others].sort((a, b) => a - b) };
}

export function computerFactorMove(current: number, market: number[], seed: number) {
  const moves = market.filter(value => factorLink(current, value));
  if (!moves.length) return null;
  const replies = (move: number) => market.filter(value => value !== move && factorLink(move, value)).length;
  const fewestReplies = Math.min(...moves.map(replies));
  return pick(moves.filter(move => replies(move) === fewestReplies), seed);
}

const WAGER_LEVELS = ['Easy', 'Standard', 'Hard'] as const;
const WAGER_OPERATIONS = ['Addition', 'Subtraction', 'Multiplication', 'Division'] as const;

export function wagerPuzzle(seed: number) {
  const random = createSeededRandom(seed);
  const roll = (min: number, max: number) => min + Math.floor(random() * (max - min + 1));
  const level = roll(0, 2);
  const operation = WAGER_OPERATIONS[roll(0, 3)];
  const a = roll(2 + level * 10, 12 + level * 28);
  const b = roll(2, 10 + level * 8);
  const problem = {
    Addition: { text: `${a} + ${b}`, answer: a + b },
    Subtraction: { text: `${a + b} − ${b}`, answer: a },
    Multiplication: { text: `${a} × ${b}`, answer: a * b },
    Division: { text: `${a * b} ÷ ${b}`, answer: a },
  }[operation];
  const accuracy = [0.94, 0.76, 0.52][level] - (operation === 'Multiplication' ? .12 : 0);
  return { ...problem, difficulty: WAGER_LEVELS[level], operation, computerSolved: random() < accuracy, computerStake: roll(1, 3) };
}
