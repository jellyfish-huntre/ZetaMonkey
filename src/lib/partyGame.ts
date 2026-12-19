import { createSeededRandom, DEFAULT_SETTINGS, generateQuestion, type GameSettings } from './mathEngine';

export const PARTY_MODES = {
  claim: { name: 'Number Claim', description: 'Solve equations to claim tiles on the shared board.' },
  tug: { name: 'Tug of War', description: 'Solve equations to pull the rope toward your team.' },
  target: { name: 'Target Builder', description: 'Combine number tiles to hit the target. Using fewer tiles earns more points.' },
} as const;

export type PartyMode = keyof typeof PARTY_MODES;
export type PartyTeam = 0 | 1;
export type TugDifficulty = 'easy' | 'standard' | 'difficult';
export interface PartySettings {
  claim: { durationSeconds: number; adjacencyBonus: boolean; boardSize: number | 'auto' };
  tug: {
    durationSeconds: number;
    pullsToWin: number;
    streakBoost: boolean;
    difficulty?: TugDifficulty;
    teamSelection: 'random' | 'chosen';
    chosenTeams: Record<string, PartyTeam>;
  };
  target: { solveSeconds: number; rounds: number };
}

export const DEFAULT_PARTY_SETTINGS: PartySettings = {
  claim: { durationSeconds: 60, adjacencyBonus: true, boardSize: 'auto' },
  tug: { durationSeconds: 60, pullsToWin: 15, streakBoost: true, difficulty: 'standard', teamSelection: 'random', chosenTeams: {} },
  target: { solveSeconds: 25, rounds: 3 },
};

export interface PartyPlayer { id: string; name: string }
export interface PartyProgress { score: number; question: number; streak: number; feedback?: string }
export interface TargetEntry { expression: string; points: number }
export interface PartyMatch {
  id: string;
  mode: PartyMode;
  seed: number;
  players: PartyPlayer[];
  settings?: PartySettings;
  teams?: Record<string, PartyTeam>;
  startsAt: number;
  endsAt: number;
  finished: boolean;
  progress: Record<string, PartyProgress>;
  tiles: (string | null)[];
  lastClaimBonus?: { tile: number; neighbors: number[]; playerId: string; awardedAt: number };
  rope: number;
  round: number;
  targetTimeSavedMs?: number;
  targetScoredRound?: number;
  targetDrafts?: Record<string, { revision: number; entry: TargetEntry | null }>;
  entries: Record<string, TargetEntry>;
}

const TARGET_REVEAL_MS = 5_000;
const TARGET_DRAFT_GRACE_MS = 500;
const DEFAULT_BOARD_WIDTH = 5;
export const MAX_CLAIM_BOARD_SIZE = 8;
export const PARTY_CAPACITY = 6;

export const canStartParty = (count: number) => count >= 2 && count <= PARTY_CAPACITY;

export const claimBoardSize = (count: number, requested: PartySettings['claim']['boardSize'] = 'auto') => {
  const minimum = count >= 5 ? 7 : count >= 3 ? 6 : DEFAULT_BOARD_WIDTH;
  return requested === 'auto' ? minimum : Math.min(MAX_CLAIM_BOARD_SIZE, Math.max(minimum, requested));
};

export const claimMatchBoardSize = (match: PartyMatch) => Math.sqrt(match.tiles.length);

export const chosenTeam = (settings: PartySettings['tug'], player: PartyPlayer, index: number): PartyTeam =>
  settings.chosenTeams[player.id] ?? (index % 2 === 0 ? 0 : 1);

export const areChosenTeamsBalanced = (players: PartyPlayer[], settings: PartySettings['tug']) => {
  const teamASize = players.filter((player, index) => chosenTeam(settings, player, index) === 0).length;
  return Math.abs(teamASize * 2 - players.length) <= 1;
};

export const canStartPartyMatch = (mode: PartyMode, players: PartyPlayer[], settings: PartySettings) =>
  canStartParty(players.length) && (
    mode !== 'tug' || settings.tug.teamSelection === 'random'
    || areChosenTeamsBalanced(players, settings.tug)
  );

export const createPartyMatch = (
  mode: PartyMode, players: PartyPlayer[], startsAt: number, seed: number,
  settings = DEFAULT_PARTY_SETTINGS,
): PartyMatch => ({
  id: crypto.randomUUID(),
  mode,
  seed,
  players,
  settings,
  teams: mode === 'tug' ? Object.fromEntries(
    settings.tug.teamSelection === 'chosen'
      ? players.map((player, index) => [player.id, chosenTeam(settings.tug, player, index)])
      : shuffled([...players], seed).map(({ id }, index) => [id, index % 2 === 0 ? 0 : 1]),
  ) : undefined,
  startsAt,
  endsAt: startsAt + (mode === 'target'
    ? settings.target.rounds * (settings.target.solveSeconds * 1_000 + TARGET_REVEAL_MS)
    : settings[mode].durationSeconds * 1_000),
  finished: false,
  progress: Object.fromEntries(players.map(({ id }) => [id, { score: 0, question: 0, streak: 0 }])),
  tiles: mode === 'claim' ? Array.from({ length: claimBoardSize(players.length, settings.claim.boardSize) ** 2 }, () => null) : [],
  rope: 0,
  round: 0,
  entries: {},
});

export const playerTeam = (match: PartyMatch, id: string) =>
  match.teams?.[id] ?? match.players.findIndex(player => player.id === id) % 2;

export const partyMatchSettings = (match: PartyMatch) => match.settings ?? DEFAULT_PARTY_SETTINGS;

const shuffled = <T>(items: T[], seed: number) => {
  const random = createSeededRandom(seed);
  for (let index = items.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [items[index], items[other]] = [items[other], items[index]];
  }
  return items;
};

export const boardValues = (seed: number, size = DEFAULT_BOARD_WIDTH) =>
  shuffled(Array.from({ length: size ** 2 }, (_, index) => 12 + 2 * index), seed);

const difficultTugSettings: GameSettings = {
  ...DEFAULT_SETTINGS,
  ranges: {
    add: { min: 25, max: 250 },
    sub: { min: 25, max: 250 },
    mult: { min: 12, max: 30 },
    div: { min: 12, max: 30 },
  },
};

export const arithmeticPrompt = (match: PartyMatch, id: string) => {
  const question = match.progress[id].question;
  const random = createSeededRandom(match.seed + question * 7919 + Math.max(0, match.players.findIndex(player => player.id === id)) * 104729);
  const difficulty = partyMatchSettings(match).tug.difficulty ?? 'standard';
  if (difficulty !== 'easy') {
    const { num1, num2, operation, answer } = generateQuestion(
      difficulty === 'difficult' ? difficultTugSettings : DEFAULT_SETTINGS, undefined, random,
    );
    const symbol = { '+': '+', '-': '−', '*': '×', '/': '÷' }[operation];
    return { text: `${num1} ${symbol} ${num2}`, answer };
  }
  const number = (min: number, max: number) => min + Math.floor(random() * (max - min + 1));
  const a = number(2, 12);
  const b = number(2, 12);
  const options = [
    { text: `${a} + ${b}`, answer: a + b },
    { text: `${a + b} − ${a}`, answer: b },
    { text: `${a} × ${b}`, answer: a * b },
    { text: `${a * b} ÷ ${a}`, answer: b },
  ];
  return options[number(0, 3)];
};

export const claimPrompts = (match: PartyMatch, id: string) => {
  const seed = match.seed + match.progress[id].question * 7919 + match.players.findIndex(player => player.id === id) * 104729;
  const board = boardValues(match.seed, claimMatchBoardSize(match));
  return shuffled([...board], seed)
    .filter(value => match.tiles[board.indexOf(value)] === null)
    .slice(0, 3)
    .map(answer => {
      const random = createSeededRandom(seed + answer * 313);
      const first = 2 + Math.floor(random() * (answer - 3));
      const options = [`${first} + ${answer - first}`, `${answer + first} − ${first}`, `${answer / 2} × 2`, `${answer * 2} ÷ 2`];
      return { text: options[Math.floor(random() * options.length)], answer };
    });
};

export const targetPuzzle = (seed: number, round: number) => {
  const random = createSeededRandom(seed + round * 7919);
  const numbers = Array.from({ length: 5 }, () => 2 + Math.floor(random() * 10));
  const [a, b, c, d] = numbers;
  const targets = [(a + b) * c - d, a * b + c * d, (a + b) * (c + d), a * b * c + d];
  const target = targets[Math.floor(random() * targets.length)];
  return { numbers: shuffled(numbers, Math.floor(random() * 0x100000000)), target };
};

export const targetPhase = (match: PartyMatch, now: number) => {
  const { rounds, solveSeconds } = partyMatchSettings(match).target;
  const solveMs = solveSeconds * 1000;
  const roundMs = solveMs + TARGET_REVEAL_MS;
  const effectiveStart = match.startsAt - (match.targetTimeSavedMs ?? 0);
  const elapsed = Math.max(0, now - effectiveStart);
  const round = Math.min(rounds - 1, Math.floor(elapsed / roundMs));
  const reveal = elapsed - round * roundMs >= solveMs;
  const deadline = effectiveStart + round * roundMs + (reveal ? roundMs : solveMs);
  return { round, reveal, deadline };
};

// A small arithmetic parser keeps user input as data and enforces the tile inventory.
export function scoreTargetExpression(expression: string, numbers: number[], target: number) {
  if (expression.length > 64) return null;
  const text = expression.replace(/\s/g, '').replace(/[×x]/g, '*').replace(/÷/g, '/').replace(/−/g, '-');
  const tokens = text.match(/\d+|[+*/()-]/g) ?? [];
  if (tokens.join('') !== text || tokens.length > 25) return null;
  const available = [...numbers];
  let index = 0;
  let used = 0;
  const atom = (): number => {
    const token = tokens[index++];
    if (token === '(') {
      const value = expressionValue(0);
      return tokens[index++] === ')' ? value : NaN;
    }
    if (!token || !/^\d+$/.test(token)) return NaN;
    const value = Number(token);
    const tile = available.indexOf(value);
    if (tile < 0) return NaN;
    available.splice(tile, 1);
    used++;
    return value;
  };
  const priority: Record<string, number> = { '+': 1, '-': 1, '*': 2, '/': 2 };
  const expressionValue = (minimum: number): number => {
    let value = atom();
    while (index < tokens.length) {
      const operator = tokens[index];
      const level = priority[operator];
      if (level === undefined || level < minimum) break;
      index++;
      const right = expressionValue(level + 1);
      if (operator === '+') value += right;
      if (operator === '-') value -= right;
      if (operator === '*') value *= right;
      if (operator === '/') value = right === 0 ? NaN : value / right;
    }
    return value;
  };
  const value = expressionValue(0);
  return index === tokens.length && used > 0 && Math.abs(value - target) < 1e-9 ? 7 - used : null;
}

const targetSolveDeadline = (match: PartyMatch) => {
  const solveMs = partyMatchSettings(match).target.solveSeconds * 1000;
  return match.startsAt - (match.targetTimeSavedMs ?? 0) + match.round * (solveMs + TARGET_REVEAL_MS) + solveMs;
};

export interface TargetDraft {
  matchId: string;
  round: number;
  revision: number;
  changedAt: number;
  expression: string | null;
}

export function applyTargetDraft(match: PartyMatch, id: string, draft: TargetDraft, receivedAt: number): PartyMatch {
  if (match.mode !== 'target' || match.finished || draft.matchId !== match.id || draft.round !== match.round
    || !match.progress[id] || match.entries[id] || match.targetScoredRound === match.round
    || draft.revision <= (match.targetDrafts?.[id]?.revision ?? 0)) return match;
  const deadline = targetSolveDeadline(match);
  if (draft.changedAt >= deadline || receivedAt < match.startsAt || receivedAt >= deadline + TARGET_DRAFT_GRACE_MS) return match;
  let entry: TargetEntry | null = null;
  if (draft.expression !== null) {
    const { numbers, target } = targetPuzzle(match.seed, match.round);
    const points = scoreTargetExpression(draft.expression, numbers, target);
    if (points === null) return match;
    entry = { expression: draft.expression, points };
  }
  return { ...match, targetDrafts: { ...match.targetDrafts, [id]: { revision: draft.revision, entry } } };
}

function scoreTargetDrafts(match: PartyMatch): PartyMatch {
  const entries = { ...match.entries };
  const progress = { ...match.progress };
  for (const { id } of match.players) {
    const entry = match.targetDrafts?.[id]?.entry;
    if (!entry || entries[id]) continue;
    entries[id] = entry;
    progress[id] = { ...progress[id], score: progress[id].score + entry.points, feedback: undefined };
  }
  return { ...match, entries, progress, targetDrafts: undefined, targetScoredRound: match.round };
}

export function advancePartyMatch(match: PartyMatch, now: number): PartyMatch {
  if (match.finished) return match;
  if (match.mode === 'target' && match.targetScoredRound !== match.round
    && !match.players.every(player => match.entries[player.id]) && now >= targetSolveDeadline(match) + TARGET_DRAFT_GRACE_MS) {
    match = scoreTargetDrafts(match);
  }
  if (now >= match.endsAt) return { ...match, finished: true };
  if (match.mode !== 'target') return match;
  const { round } = targetPhase(match, now);
  return round > match.round ? {
    ...match, round, entries: {}, targetDrafts: undefined,
    progress: Object.fromEntries(Object.entries(match.progress).map(([id, progress]) => [id, { ...progress, feedback: undefined }])),
  } : match;
}

export interface PartyAnswer { matchId: string; question: number; value: string }

export function applyPartyAnswer(match: PartyMatch, id: string, answer: PartyAnswer, now: number): PartyMatch {
  const progress = match.progress[id];
  if (answer.matchId !== match.id || !progress || match.finished || now < match.startsAt || now >= match.endsAt) return match;
  const update = (next: Partial<PartyProgress>) => ({ ...match.progress, [id]: { ...progress, ...next } });
  if (match.mode === 'target') {
    const phase = targetPhase(match, now);
    if (phase.reveal || phase.round !== match.round || answer.question !== phase.round || match.entries[id]) return match;
    const { numbers, target } = targetPuzzle(match.seed, phase.round);
    const points = scoreTargetExpression(answer.value, numbers, target);
    if (points === null) return { ...match, progress: update({ feedback: 'That expression doesn’t hit the target using the available numbers.' }) };
    const entries = { ...match.entries, [id]: { expression: answer.value, points } };
    const savedMs = match.players.every(player => entries[player.id]) ? phase.deadline - now : 0;
    return {
      ...match,
      entries,
      endsAt: match.endsAt - savedMs,
      targetTimeSavedMs: (match.targetTimeSavedMs ?? 0) + savedMs,
      progress: update({ score: progress.score + points, feedback: undefined }),
    };
  }
  if (answer.question !== progress.question) return match;
  const value = Number(answer.value);
  const prompts = match.mode === 'claim' ? claimPrompts(match, id) : [arithmeticPrompt(match, id)];
  if (!/^\d+$/.test(answer.value.trim()) || !prompts.some(prompt => prompt.answer === value)) {
    return { ...match, progress: update({ streak: 0, feedback: 'Try again.' }) };
  }
  const next = { question: progress.question + 1, streak: progress.streak + 1, feedback: undefined };
  if (match.mode === 'tug') {
    const { pullsToWin, streakBoost } = partyMatchSettings(match).tug;
    const pull = streakBoost && next.streak % 3 === 0 ? 2 : 1;
    const rope = match.rope + (playerTeam(match, id) === 0 ? -pull : pull);
    return { ...match, rope: Math.max(-pullsToWin, Math.min(pullsToWin, rope)), finished: Math.abs(rope) >= pullsToWin, progress: update({ ...next, score: progress.score + 1 }) };
  }

  const width = claimMatchBoardSize(match);
  const tile = boardValues(match.seed, width).indexOf(value);
  const tiles = [...match.tiles];
  tiles[tile] = id;
  const neighbors = [tile - width, tile + width];
  if (tile % width > 0) neighbors.push(tile - 1);
  if (tile % width < width - 1) neighbors.push(tile + 1);
  const connected = partyMatchSettings(match).claim.adjacencyBonus ? neighbors.filter(neighbor => tiles[neighbor] === id) : [];
  return {
    ...match,
    tiles,
    finished: tiles.every(Boolean),
    progress: update({ ...next, score: progress.score + 1 + connected.length }),
    lastClaimBonus: connected.length
      ? { tile, neighbors: connected, playerId: id, awardedAt: now }
      : match.lastClaimBonus,
  };
}
