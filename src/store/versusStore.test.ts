import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createEnvelope, VERSUS_COUNTDOWN_MS, VERSUS_DURATION_SECONDS, type MatchStartData } from '../lib/versus';
import { useGameStore } from './gameStore';
import { useVersusStore } from './versusStore';

const realtime = vi.hoisted(() => {
  const roomId = '00000000-0000-4000-8000-000000000001';
  const opponentId = '00000000-0000-4000-8000-000000000002';
  const listeners = new Map<string, (message: { payload?: unknown }) => void>();
  const channel = {
    on: vi.fn((_type: string, { event }: { event: string }, callback: (message: { payload?: unknown }) => void) => {
      listeners.set(event, callback);
      return channel;
    }),
    subscribe: vi.fn((callback: (status: string) => void) => callback('SUBSCRIBED')),
    track: vi.fn(),
    send: vi.fn(),
    presenceState: () => ({
      opponent: [{ roomId, playerId: opponentId, role: 'guest', displayName: 'Friend' }],
    }),
  };
  const rpc = vi.fn(async (name: string) => ({
    data: name === 'create_versus_room' || name === 'join_versus_room'
      ? [{ room_code: 'apple-banana-cherry', room_id: roomId }] : true,
    error: null,
  }));
  return { channel, listeners, opponentId, roomId, rpc };
});

vi.mock('../lib/supabase', () => ({
  supabase: { channel: () => realtime.channel, rpc: realtime.rpc },
}));
vi.mock('../lib/multiplayerStats', () => ({
  recordMultiplayerCompletion: vi.fn(),
  waitForMultiplayerCompletion: vi.fn(),
}));

const receive = (event: string, data: unknown) => {
  realtime.listeners.get(event)?.({ payload: createEnvelope(realtime.roomId, realtime.opponentId, data) });
};

const finish = async () => {
  useGameStore.setState({ status: 'finished', finishReason: 'time_up', score: 7 });
  await useVersusStore.getState().finishLocal(7);
};

describe('Versus rematches', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    useVersusStore.getState().resetSession();
    useGameStore.getState().resetGame();
    vi.useRealTimers();
    vi.clearAllMocks();
    realtime.listeners.clear();
  });

  it('waits for both players, keeps the room, and ignores scores from the previous game', async () => {
    const created = await useVersusStore.getState().createRoom('Host');
    expect(created).toBe(true);
    realtime.listeners.get('sync')?.({});
    await vi.advanceTimersByTimeAsync(VERSUS_COUNTDOWN_MS);
    await finish();

    useVersusStore.getState().requestRematch();
    expect(useVersusStore.getState()).toMatchObject({ phase: 'finished', rematchReady: true });
    receive('state_snapshot', { start: null, score: 5, sequence: 1, finished: true, finishReason: 'time_up', rematchReady: true });
    expect(useVersusStore.getState()).toMatchObject({
      phase: 'countdown', roomId: realtime.roomId, localScore: 0, opponentScore: 0, rematchReady: false,
    });

    await vi.advanceTimersByTimeAsync(VERSUS_COUNTDOWN_MS);
    expect(useGameStore.getState()).toMatchObject({ status: 'playing', score: 0, timeLeft: VERSUS_DURATION_SECONDS });
    receive('score_update', { score: 5, sequence: 2 });
    expect(useVersusStore.getState().opponentScore).toBe(0);
    expect(realtime.rpc.mock.calls.map(([name]) => name)).toEqual(['create_versus_room', 'start_versus_room']);
  });

  it('lets the guest accept the host’s next round and reject a repeated start', async () => {
    expect(await useVersusStore.getState().joinRoom(['apple', 'banana', 'cherry'], 'Guest')).toBe(true);
    useVersusStore.setState({ opponentConnected: true, opponentId: realtime.opponentId });

    const firstStart: MatchStartData = { seed: 1, startsAt: Date.now(), endsAt: Date.now() + 120_000 };
    receive('match_start', firstStart);
    await vi.advanceTimersByTimeAsync(120_000);
    await finish();
    useVersusStore.getState().requestRematch();
    const start: MatchStartData = {
      matchId: crypto.randomUUID(), seed: 2,
      startsAt: Date.now() + VERSUS_COUNTDOWN_MS, endsAt: Date.now() + 123_000,
    };
    receive('match_start', start);
    await vi.advanceTimersByTimeAsync(VERSUS_COUNTDOWN_MS);
    receive('score_update', { matchId: start.matchId, score: 4, sequence: 1 });
    receive('match_start', start);
    expect(useVersusStore.getState()).toMatchObject({ phase: 'playing', opponentScore: 4, roomId: realtime.roomId });
  });
});
