import { create } from 'zustand';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { recordMultiplayerCompletion, waitForMultiplayerCompletion } from '../lib/multiplayerStats';
import { createEnvelope, isValidEnvelope, parseFruitCode, serializeFruitCode, type FruitCode } from '../lib/versus';
import {
  advancePartyMatch, applyPartyAnswer, applyTargetDraft, canStartPartyMatch, createPartyMatch, DEFAULT_PARTY_SETTINGS, PARTY_CAPACITY, targetPhase,
  type PartyAnswer, type PartyMatch, type PartyMode, type PartyPlayer, type PartySettings, type TargetDraft,
} from '../lib/partyGame';

interface PartyPresence extends PartyPlayer {
  host: boolean;
  roomId: string | null;
}
interface PartySnapshot {
  revision: number;
  players: PartyPlayer[];
  match: PartyMatch | null;
  mode: PartyMode;
  settings: PartySettings;
  acknowledgements: Record<string, string>;
}
interface PartyState extends PartySnapshot {
  code: FruitCode | null;
  playerId: string | null;
  hostId: string | null;
  connection: 'idle' | 'connecting' | 'connected' | 'offline';
  error: string | null;
  offset: number;
  createRoom(name: string): Promise<void>;
  joinRoom(code: FruitCode, name: string): Promise<void>;
  leaveRoom(): Promise<void>;
  selectMode(mode: PartyMode): void;
  setModeSettings<M extends PartyMode>(mode: M, settings: PartySettings[M]): void;
  startMatch(): void;
  returnToLobby(): void;
  saveTargetDraft(matchId: string, round: number, expression: string | null): void;
  submit(value: string, targetRound?: number): Promise<void>;
}

const blankSnapshot: PartySnapshot = {
  revision: 0, players: [], match: null, mode: 'claim', settings: DEFAULT_PARTY_SETTINGS, acknowledgements: {},
};
const initial = { ...blankSnapshot, code: null, playerId: null, hostId: null, connection: 'idle' as const, error: null, offset: 0 };
const channelTopic = (code: FruitCode) => `versus:party:v1:${serializeFruitCode(code)}`;

interface PartySession {
  channel: RealtimeChannel | null;
  host: boolean;
  roomId: string | null;
  id: string;
  name: string;
  trackedRoom: string | null;
  closed: boolean;
  timer?: ReturnType<typeof setInterval>;
  lastSeen: number;
  lastHeartbeat: number;
  targetDraftRevision: number;
}
let session: PartySession | null = null;

const send = async (event: string, data: unknown) => {
  const current = session;
  if (!current?.channel || !current.roomId) return false;
  try {
    const result = await current.channel.send({
      type: 'broadcast', event, payload: createEnvelope(current.roomId, current.id, data),
    });
    return result === 'ok';
  } catch {
    return false;
  }
};

const snapshot = () => {
  const { players, match, mode, settings, revision, acknowledgements } = usePartyStore.getState();
  let visibleMatch = match;
  if (match?.mode === 'target') {
    const entries = !match.finished && !targetPhase(match, Date.now()).reveal
      ? Object.fromEntries(Object.keys(match.entries).map(id => [id, { expression: '', points: 0 }])) : match.entries;
    visibleMatch = { ...match, targetDrafts: undefined, entries };
  }
  return { players, match: visibleMatch, mode, settings, revision, acknowledgements } satisfies PartySnapshot;
};

const publish = () => { void send('snapshot', snapshot()); };
const update = (data: Partial<PartySnapshot>) => {
  const current = session;
  if (current?.host && current.roomId && data.match?.finished && !usePartyStore.getState().match?.finished) {
    recordMultiplayerCompletion(current.roomId, current.id, data.match.id, data.match.mode);
  }
  usePartyStore.setState(state => ({ ...data, revision: state.revision + 1 }));
  publish();
};

const handleAnswer = (playerId: string, answer: PartyAnswer, requestId: string) => {
  const { match, acknowledgements } = usePartyStore.getState();
  if (!match?.players.some(player => player.id === playerId) || match.id !== answer.matchId) return;
  if (acknowledgements[playerId] === requestId) { publish(); return; }
  const now = Date.now();
  update({
    match: applyPartyAnswer(advancePartyMatch(match, now), playerId, answer, now),
    acknowledgements: { ...acknowledgements, [playerId]: requestId },
  });
};

const handleTargetDraft = (playerId: string, draft: TargetDraft) => {
  const { match } = usePartyStore.getState();
  if (!match) return;
  const next = applyTargetDraft(match, playerId, draft, Date.now());
  if (next !== match) usePartyStore.setState({ match: next });
};

const track = async (current: PartySession, roomId: string | null) => {
  if (session !== current) return;
  current.trackedRoom = roomId;
  await current.channel?.track({ id: current.id, name: current.name, host: current.host, roomId } satisfies PartyPresence);
};

const readPresence = (channel: RealtimeChannel) => Object.values(channel.presenceState<PartyPresence>())
  .flat().filter(player => typeof player.id === 'string' && typeof player.name === 'string');

const syncPresence = (current: PartySession) => {
  if (session !== current || current.closed || !current.channel) return;
  const players = readPresence(current.channel);
  if (!current.host) {
    const activeHost = players.find(player => player.host && player.roomId && (!current.roomId || player.roomId === current.roomId));
    if (!activeHost?.roomId) return;
    current.lastSeen = Date.now();
    usePartyStore.setState({ hostId: activeHost.id, connection: 'connected', error: null });
    if (!current.roomId) current.roomId = activeHost.roomId;
    if (current.trackedRoom !== current.roomId) {
      void track(current, current.roomId).then(() => send('request', {}));
    }
    return;
  }
  const eligible = new Map(players.filter(player => !player.host && player.roomId === current.roomId).map(player => [player.id, player]));
  const previous = usePartyStore.getState().players;
  const host = { id: current.id, name: current.name };
  const ordered = [...new Set([...previous.map(player => player.id), ...eligible.keys()])];
  const usedNames = new Set([host.name, ...previous.map(player => player.name)]);
  let guestNumber = 1;
  const guests = ordered.flatMap(id => {
    const player = eligible.get(id);
    if (!player) return [];
    const existing = previous.find(member => member.id === id);
    if (existing) return [existing];
    let name = player.name.slice(0, 24).trim() || 'Guest';
    if (name === 'Guest') {
      while (usedNames.has(`Guest ${guestNumber}`)) guestNumber++;
      name = `Guest ${guestNumber++}`;
    }
    usedNames.add(name);
    return [{ id, name }];
  });
  const roster = [host, ...guests].slice(0, PARTY_CAPACITY);
  if (JSON.stringify(roster) !== JSON.stringify(previous)) {
    const { settings } = usePartyStore.getState();
    const chosenTeams = Object.fromEntries(Object.entries(settings.tug.chosenTeams)
      .filter(([id]) => roster.some(player => player.id === id)));
    update({ players: roster, settings: { ...settings, tug: { ...settings.tug, chosenTeams } } });
  }
};

const onMessage = (current: PartySession, event: string, raw: unknown) => {
  if (session !== current || current.closed || !current.roomId || !isValidEnvelope(raw, current.roomId)) return;
  const state = usePartyStore.getState();
  if (current.host) {
    if (!state.players.some(player => player.id === raw.senderId)) return;
    if (event === 'request') publish();
    if (event === 'target_draft' && raw.data && typeof raw.data === 'object') {
      const draft = raw.data as Partial<TargetDraft>;
      if (typeof draft.matchId === 'string' && Number.isSafeInteger(draft.round) && Number.isSafeInteger(draft.revision)
        && Number.isSafeInteger(draft.changedAt)
        && (draft.expression === null || (typeof draft.expression === 'string' && draft.expression.length <= 64))) {
        handleTargetDraft(raw.senderId, draft as TargetDraft);
      }
    }
    if (event === 'answer' && raw.data && typeof raw.data === 'object') {
      const answer = raw.data as Partial<PartyAnswer> & { requestId?: unknown };
      if (typeof answer.matchId === 'string' && typeof answer.question === 'number' && typeof answer.value === 'string'
        && answer.value.length <= 64 && typeof answer.requestId === 'string' && answer.requestId.length <= 40) {
        handleAnswer(raw.senderId, answer as PartyAnswer, answer.requestId);
      }
    }
    return;
  }
  if (raw.senderId !== state.hostId) return;
  current.lastSeen = Date.now();
  if (event === 'closed') {
    current.closed = true;
    clearInterval(current.timer);
    usePartyStore.setState({ error: 'The host closed this room.', connection: 'offline' });
  }
  if (event === 'snapshot' && raw.data && typeof raw.data === 'object') {
    const incoming = raw.data as PartySnapshot;
    if (!Number.isSafeInteger(incoming.revision) || incoming.revision < state.revision || !Array.isArray(incoming.players)) return;
    usePartyStore.setState({
      revision: incoming.revision, players: incoming.players, match: incoming.match,
      mode: incoming.mode, settings: incoming.settings ?? DEFAULT_PARTY_SETTINGS, acknowledgements: incoming.acknowledgements,
      offset: raw.sentAt - Date.now(), connection: 'connected', error: null,
    });
  }
};

const tick = (current: PartySession) => {
  if (session !== current) return;
  const now = Date.now();
  if (!current.host) {
    if (now - current.lastSeen > 8_000) {
      usePartyStore.setState({ connection: 'offline', error: current.roomId ? 'Waiting for the host to reconnect.' : 'No party found for that fruit code.' });
    }
    return;
  }
  const { match, connection } = usePartyStore.getState();
  if (connection !== 'connected') return;
  if (current.roomId && now - current.lastHeartbeat > 60_000) {
    current.lastHeartbeat = now;
    void supabase.rpc('heartbeat_versus_room', { p_room_id: current.roomId, p_player_id: current.id });
  }
  const next = match && advancePartyMatch(match, now);
  if (next && next !== match) update({ match: next });
  else publish();
};

const connect = (current: PartySession, code: FruitCode) => {
  const channel = supabase.channel(channelTopic(code), {
    config: { broadcast: { self: false, ack: true }, presence: { key: current.id } },
  });
  current.channel = channel;
  for (const event of ['snapshot', 'answer', 'target_draft', 'request', 'closed']) {
    channel.on('broadcast', { event }, ({ payload }) => onMessage(current, event, payload));
  }
  channel.on('presence', { event: 'sync' }, () => syncPresence(current));
  channel.subscribe(status => {
    if (session !== current || current.closed) return;
    if (status === 'SUBSCRIBED') {
      if (current.host) usePartyStore.setState({ connection: 'connected', error: null });
      void track(current, current.roomId).then(() => {
        if (current.host) publish();
        else if (current.roomId) void send('request', {});
      });
    } else {
      usePartyStore.setState({ connection: 'offline', error: 'Party connection interrupted.' });
    }
  });
  current.timer = setInterval(() => tick(current), 1000);
};

const newSession = (host: boolean, name: string): PartySession => ({
  channel: null, host, roomId: null, id: crypto.randomUUID(),
  name: (host && name === 'Guest' ? 'Host' : name.trim().slice(0, 24)) || (host ? 'Host' : 'Guest'),
  trackedRoom: null, closed: false, lastSeen: Date.now(), lastHeartbeat: Date.now(),
  targetDraftRevision: 0,
});

const releaseReservation = (current: PartySession) => {
  const roomId = current.roomId;
  if (current.host && roomId) {
    const release = () => supabase.rpc('leave_versus_room', { p_room_id: roomId, p_player_id: current.id });
    void Promise.resolve(waitForMultiplayerCompletion(roomId)).then(release);
  }
};

export const usePartyStore = create<PartyState>((set, get) => ({
  ...initial,
  createRoom: async name => {
    await get().leaveRoom();
    const current = newSession(true, name);
    session = current;
    set({ playerId: current.id, hostId: current.id, connection: 'connecting', players: [{ id: current.id, name: current.name }] });
    const { data, error } = await supabase.rpc('create_versus_room', { p_host_id: current.id });
    const row = data?.[0] as { room_id: string; room_code: string } | undefined;
    current.roomId = row?.room_id ?? null;
    if (session !== current) { releaseReservation(current); return; }
    const code = row && parseFruitCode(row.room_code);
    if (error || !code) {
      set({ error: 'Could not create a party room. Try again.', connection: 'offline' });
      return;
    }
    set({ code });
    connect(current, code);
  },
  joinRoom: async (code, name) => {
    await get().leaveRoom();
    const current = newSession(false, name);
    session = current;
    set({ code, playerId: current.id, connection: 'connecting' });
    connect(current, code);
  },
  leaveRoom: async () => {
    const current = session;
    const closing = current?.host ? send('closed', {}) : undefined;
    session = null;
    set(initial);
    if (!current) return;
    clearInterval(current.timer);
    try { await closing; } finally {
      if (current.channel) await supabase.removeChannel(current.channel);
      releaseReservation(current);
    }
  },
  selectMode: mode => {
    if (session?.host && !get().match) update({ mode });
  },
  setModeSettings: (mode, settings) => {
    const state = get();
    if (!session?.host || state.mode !== mode || state.match || state.connection !== 'connected') return;
    update({ settings: { ...state.settings, [mode]: settings } });
  },
  startMatch: () => {
    const { mode, players, settings, match, connection } = get();
    if (!session?.host || connection !== 'connected' || (match && !match.finished) || !canStartPartyMatch(mode, players, settings)) return;
    const seed = crypto.getRandomValues(new Uint32Array(1))[0];
    update({ match: createPartyMatch(mode, players, Date.now() + 3000, seed, settings), acknowledgements: {} });
  },
  returnToLobby: () => {
    if (session?.host && get().match?.finished) update({ match: null, acknowledgements: {} });
  },
  saveTargetDraft: (matchId, round, expression) => {
    const { match, playerId, offset, connection } = get();
    if (!session || connection !== 'connected' || !match || match.id !== matchId || match.round !== round || !playerId) return;
    const draft = { matchId, round, expression, revision: ++session.targetDraftRevision, changedAt: Date.now() + offset };
    if (session.host) handleTargetDraft(playerId, draft);
    else void send('target_draft', draft);
  },
  submit: async (value, targetRound) => {
    const { match, playerId, offset, connection } = get();
    if (!session || connection !== 'connected' || !match || !playerId || !match.progress[playerId]) return;
    const requestId = crypto.randomUUID();
    let question = match.progress[playerId].question;
    if (match.mode === 'target') {
      const phase = targetPhase(match, Date.now() + offset);
      if (phase.reveal || phase.round !== match.round || phase.round !== targetRound) return;
      question = phase.round;
    }
    const answer = { matchId: match.id, question, value, requestId };
    if (session.host) handleAnswer(playerId, answer, requestId);
    else await send('answer', answer);
  },
}));
