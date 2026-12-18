import { supabase } from './supabase';
import type { PartyMode } from './partyGame';

const pendingByRoom = new Map<string, Promise<void>>();

export function recordMultiplayerCompletion(roomId: string, playerId: string, matchId: string, mode: 'versus' | PartyMode) {
  const write = async () => {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const { data, error, status } = await supabase.rpc('record_multiplayer_completion', {
          p_room_id: roomId,
          p_player_id: playerId,
          p_match_id: matchId,
          p_mode: mode,
        }).abortSignal(AbortSignal.timeout(4_000));
        if (!error && data === true) return;
        if (!error) break;
        if (status >= 400 && status < 500 && status !== 429) break;
      } catch {
        // Reuse the same match ID if the request outcome is unknown.
      }
      if (attempt < 2) await new Promise(resolve => setTimeout(resolve, 500 * (attempt + 1)));
    }
    console.warn('Could not record multiplayer completion.');
  };
  const pending = Promise.all([pendingByRoom.get(roomId), write()]).then(() => undefined);
  pendingByRoom.set(roomId, pending);
  void pending.finally(() => {
    if (pendingByRoom.get(roomId) === pending) pendingByRoom.delete(roomId);
  });
}

export const waitForMultiplayerCompletion = (roomId: string) => pendingByRoom.get(roomId);
