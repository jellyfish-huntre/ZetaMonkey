import { describe, expect, it } from 'vitest';
import { createSeededRandom, DEFAULT_SETTINGS, generateQuestion } from './mathEngine';
import {
  advancePartyMatch, applyPartyAnswer, applyTargetDraft, arithmeticPrompt, boardValues, canStartParty, canStartPartyMatch, claimPrompts,
  claimBoardSize, createPartyMatch, DEFAULT_PARTY_SETTINGS, playerTeam, scoreTargetExpression, targetPhase, targetPuzzle, type PartyMatch,
} from './partyGame';

const players = [{ id: 'host', name: 'Host' }, { id: 'guest', name: 'Guest' }];
const startsAt = 10_000;
const answer = (match: PartyMatch, playerId: string, value: number | string, question: number, now = startsAt) =>
  applyPartyAnswer(match, playerId, { matchId: match.id, question, value: String(value) }, now);

describe('party modes', () => {
  it('enforces the supported player counts', () => {
    expect(canStartParty(1)).toBe(false);
    expect([2, 3, 4, 5, 6].every(canStartParty)).toBe(true);
    expect(canStartParty(7)).toBe(false);
  });

  it('claims a shared tile, rejects duplicate answers and awards adjacency points', () => {
    const match = createPartyMatch('claim', players, startsAt, 23);
    const values = boardValues(match.seed);
    const tile = values.indexOf(claimPrompts(match, 'host')[0].answer);
    const neighbor = tile % 5 === 0 ? tile + 1 : tile - 1;
    match.tiles[neighbor] = 'host';
    const claimed = answer(match, 'host', values[tile], 0);
    expect(claimed.tiles[tile]).toBe('host');
    expect(claimed.progress.host.score).toBe(2);
    expect(claimed.lastClaimBonus).toEqual({ tile, neighbors: [neighbor], playerId: 'host', awardedAt: startsAt });
    expect(answer(claimed, 'host', values[tile], 0)).toBe(claimed);
    expect(claimPrompts(claimed, 'guest').some(prompt => prompt.answer === values[tile])).toBe(false);

    const plain = createPartyMatch('claim', players, startsAt, 23, {
      ...DEFAULT_PARTY_SETTINGS, claim: { ...DEFAULT_PARTY_SETTINGS.claim, durationSeconds: 30, adjacencyBonus: false },
    });
    plain.tiles[neighbor] = 'host';
    const withoutBonus = answer(plain, 'host', values[tile], 0);
    expect(withoutBonus.progress.host.score).toBe(1);
    expect(withoutBonus.lastClaimBonus).toBeUndefined();
    expect(plain.endsAt).toBe(startsAt + 30_000);
  });

  it('scales the claim board and checks for adjacency using its configured width', () => {
    const six = [...players, ...Array.from({ length: 4 }, (_, index) => ({ id: String(index), name: `Player ${index}` }))];
    expect([2, 3, 4, 5, 6].map(count => claimBoardSize(count))).toEqual([5, 6, 6, 7, 7]);
    expect(claimBoardSize(6, 5)).toBe(7);
    expect(createPartyMatch('claim', six, startsAt, 55).tiles).toHaveLength(49);
    const custom = createPartyMatch('claim', six, startsAt, 55, {
      ...DEFAULT_PARTY_SETTINGS, claim: { ...DEFAULT_PARTY_SETTINGS.claim, boardSize: 8 },
    });
    expect(custom.tiles).toHaveLength(64);
    const value = claimPrompts(custom, 'host')[0].answer;
    const tile = boardValues(custom.seed, 8).indexOf(value);
    const neighbor = tile < 8 ? tile + 8 : tile - 8;
    custom.tiles[neighbor] = 'host';
    expect(answer(custom, 'host', value, 0).lastClaimBonus?.neighbors).toContain(neighbor);
  });

  it('pulls harder on a third correct answer and stops a streak after a miss', () => {
    let match = createPartyMatch('tug', players, startsAt, 42, {
      ...DEFAULT_PARTY_SETTINGS, tug: { ...DEFAULT_PARTY_SETTINGS.tug, teamSelection: 'chosen' },
    });
    for (let question = 0; question < 3; question++) {
      match = answer(match, 'host', arithmeticPrompt(match, 'host').answer, question);
    }
    expect(match.rope).toBe(-4);
    match = answer(match, 'host', 'bad', 3);
    expect(match.progress.host.streak).toBe(0);
    match = answer(match, 'guest', arithmeticPrompt(match, 'guest').answer, 0);
    expect(match.rope).toBe(-3);
    expect(advancePartyMatch(match, match.endsAt).finished).toBe(true);
  });

  it('uses balanced teams and the configured rope distance and streak rules', () => {
    const settings = {
      ...DEFAULT_PARTY_SETTINGS,
      tug: { ...DEFAULT_PARTY_SETTINGS.tug, pullsToWin: 5, streakBoost: false, teamSelection: 'chosen' as const, chosenTeams: { host: 1 as const, guest: 0 as const } },
    };
    expect(canStartPartyMatch('tug', players, settings)).toBe(true);
    expect(canStartPartyMatch('tug', players, {
      ...settings, tug: { ...settings.tug, chosenTeams: { host: 1, guest: 1 } },
    })).toBe(false);
    const three = [...players, { id: 'p3', name: 'Player 3' }];
    expect(canStartPartyMatch('tug', three, settings)).toBe(true);
    expect(canStartPartyMatch('tug', three, {
      ...settings, tug: { ...settings.tug, chosenTeams: { host: 1, guest: 1, p3: 1 } },
    })).toBe(false);
    let match = createPartyMatch('tug', players, startsAt, 42, settings);
    expect(playerTeam(match, 'host')).toBe(1);
    for (let question = 0; question < 5; question++) {
      expect(match.finished).toBe(false);
      match = answer(match, 'host', arithmeticPrompt(match, 'host').answer, question);
    }
    expect(match).toMatchObject({ rope: 5, finished: true });
    const fourPlayers = [...players, { id: 'p3', name: 'Player 3' }, { id: 'p4', name: 'Player 4' }];
    const random = createPartyMatch('tug', fourPlayers, startsAt, 42);
    expect(fourPlayers.map(player => playerTeam(random, player.id)).sort()).toEqual([0, 0, 1, 1]);
  });

  it('validates target expressions using the shared number inventory and locks each round', () => {
    expect(scoreTargetExpression('(4 + 7) × 3', [4, 7, 3], 33)).toBe(4);
    expect(scoreTargetExpression('4 * 4', [4, 7, 3], 16)).toBeNull();
    expect(scoreTargetExpression('4 + 7 * 3', [4, 7, 3], 25)).toBe(4);
    expect(scoreTargetExpression('4 ** 3', [4, 7, 3], 64)).toBeNull();
    const match = createPartyMatch('target', players, startsAt, 9);
    const { numbers, target } = targetPuzzle(match.seed, 0);
    const expression = '(3+10)*(3+10)';
    expect(scoreTargetExpression(expression, numbers, target)).toBe(3);
    const submitted = answer(match, 'host', expression, 0);
    expect(submitted.progress.host.score).toBe(3);
    expect(answer(submitted, 'host', expression, 0)).toBe(submitted);
    expect(answer(submitted, 'guest', expression, 0, startsAt + 25_000)).toBe(submitted);
    const next = advancePartyMatch(submitted, startsAt + 30_000);
    expect(next.round).toBe(1);
    expect(next.entries).toEqual({});
    expect(next.progress.host.score).toBe(3);
  });

  it('uses the configured solving time and number of target rounds', () => {
    const match = createPartyMatch('target', players, startsAt, 9, {
      ...DEFAULT_PARTY_SETTINGS, target: { solveSeconds: 10, rounds: 2 },
    });
    expect(targetPhase(match, startsAt + 9_999)).toEqual({ round: 0, reveal: false, deadline: startsAt + 10_000 });
    expect(targetPhase(match, startsAt + 10_000)).toEqual({ round: 0, reveal: true, deadline: startsAt + 15_000 });
    expect(advancePartyMatch(match, startsAt + 15_000).round).toBe(1);
    expect(match.endsAt).toBe(startsAt + 30_000);
    expect(advancePartyMatch(match, match.endsAt).finished).toBe(true);
  });

  it('reveals immediately after the last solver and starts the next puzzle after the reveal', () => {
    const match = createPartyMatch('target', players, startsAt, 9);
    const expression = '(3+10)*(3+10)';
    const first = answer(match, 'host', expression, 0, startsAt + 2_000);
    expect(targetPhase(first, startsAt + 2_000).reveal).toBe(false);
    const solvedAt = startsAt + 4_000;
    const solved = answer(first, 'guest', expression, 0, solvedAt);
    expect(targetPhase(solved, solvedAt)).toEqual({ round: 0, reveal: true, deadline: solvedAt + 5_000 });
    expect(solved.endsAt).toBe(match.endsAt - 21_000);
    expect(advancePartyMatch(solved, solvedAt + 4_999)).toBe(solved);
    const next = advancePartyMatch(solved, solvedAt + 5_000);
    expect(next.round).toBe(1);
    expect(next.entries).toEqual({});
    expect(targetPhase(next, solvedAt + 5_000)).toEqual({ round: 1, reveal: false, deadline: solvedAt + 30_000 });
  });

  it('scores an unsubmitted target solved before the buzzer, including an in-flight draft', () => {
    const match = createPartyMatch('target', players, startsAt, 9);
    const expression = '(3+10)*(3+10)';
    const deadline = startsAt + 25_000;
    const draft = { matchId: match.id, round: 0, revision: 1, changedAt: deadline - 1, expression };
    const saved = applyTargetDraft(match, 'guest', draft, deadline + 100);
    expect(saved.progress.guest.score).toBe(0);
    expect(advancePartyMatch(saved, deadline + 499)).toBe(saved);
    const scored = advancePartyMatch(saved, deadline + 500);
    expect(scored.progress.guest.score).toBe(3);
    expect(scored.entries.guest).toEqual({ expression, points: 3 });
    expect(advancePartyMatch(scored, deadline + 1_000)).toBe(scored);
    expect(applyTargetDraft(match, 'guest', { ...draft, changedAt: deadline }, deadline + 100)).toBe(match);
    expect(applyTargetDraft(match, 'guest', draft, deadline + 500)).toBe(match);
  });

  it('honors undo, ignores a reordered draft and awards a submitted answer only once', () => {
    const match = createPartyMatch('target', players, startsAt, 9);
    const expression = '(3+10)*(3+10)';
    const draft = { matchId: match.id, round: 0, revision: 1, changedAt: startsAt + 1, expression };
    const hostDraft = applyTargetDraft(match, 'host', draft, startsAt + 1);
    const submitted = answer(hostDraft, 'host', expression, 0, startsAt + 2);
    const guestDraft = applyTargetDraft(submitted, 'guest', draft, startsAt + 2);
    const cleared = applyTargetDraft(guestDraft, 'guest', { ...draft, revision: 2, expression: null }, startsAt + 3);
    expect(applyTargetDraft(cleared, 'guest', draft, startsAt + 4)).toBe(cleared);
    const scored = advancePartyMatch(cleared, startsAt + 30_000);
    expect(scored.round).toBe(1);
    expect(scored.progress.host.score).toBe(3);
    expect(scored.progress.guest.score).toBe(0);
    expect(applyTargetDraft(scored, 'guest', draft, startsAt + 30_001)).toBe(scored);
  });

  it('uses the same seeded question generator as Standard solo for Tug of War', () => {
    const match = createPartyMatch('tug', players, startsAt, 42);
    const { num1, num2, operation, answer: expectedAnswer } = generateQuestion(DEFAULT_SETTINGS, undefined, createSeededRandom(42));
    const symbol = { '+': '+', '-': '−', '*': '×', '/': '÷' }[operation];
    expect(arithmeticPrompt(match, 'host')).toEqual({ text: `${num1} ${symbol} ${num2}`, answer: expectedAnswer });
  });
});
