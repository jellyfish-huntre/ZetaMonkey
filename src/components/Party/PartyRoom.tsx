import { useEffect, useRef, useState, type FormEvent } from 'react';
import { DoorOpen, Plus, Swords, type LucideIcon } from 'lucide-react';
import {
  arithmeticPrompt, boardValues, canStartPartyMatch, claimMatchBoardSize, claimPrompts, PARTY_CAPACITY, PARTY_MODES, partyMatchSettings,
  playerTeam, targetPhase, targetPuzzle,
  type PartyMatch, type PartyMode,
} from '../../lib/partyGame';
import { type FruitId } from '../../lib/versus';
import { displayTargetExpression } from '../../lib/targetTiles';
import { usePartyStore } from '../../store/partyStore';
import gameStyles from '../Game/Game.module.css';
import MobileKeypad from '../Game/MobileKeypad';
import PartySettingsPanel from './PartySettingsPanel';
import TargetBuilder from './TargetBuilder';
import styles from './PartyRoom.module.css';

const modes = Object.keys(PARTY_MODES) as PartyMode[];

interface PartyRoomProps {
  name: string;
  fruits: { id: FruitId; label: string; Icon: LucideIcon }[];
}

export default function PartyRoom({ name, fruits }: PartyRoomProps) {
  const party = usePartyStore();
  const [screen, setScreen] = useState<'menu' | 'join' | 'room'>(() => party.playerId ? 'room' : 'menu');
  const [selected, setSelected] = useState<FruitId[]>([]);
  const isHost = party.playerId !== null && party.playerId === party.hostId;
  const joined = party.players.some(player => player.id === party.playerId);

  const fruitCode = screen === 'join' ? selected : party.code;
  return (
    <div>
      <div className={gameStyles.versusHeader}>
        <div className={gameStyles.versusMark}><Swords size={24} /></div>
        <h2 id="versus-title">{screen === 'room' ? 'Party Lobby' : screen === 'join' ? 'Join Party' : 'Party Games'}</h2>
        {screen === 'join' && <p>Enter the three-fruit code from your host.</p>}
        {screen === 'room' && (
          <p>{party.connection === 'connecting' ? 'Connecting to Supabase…'
            : isHost ? 'Share this fruit code with friends.' : 'Join your friends for a party game.'}</p>
        )}
      </div>
      {screen === 'menu' && (
        <div className={gameStyles.versusChoices}>
          <button className={gameStyles.versusChoice} onClick={() => { setScreen('room'); void party.createRoom(name); }}>
            <Plus size={22} /> Create Party
          </button>
          <button className={gameStyles.versusChoice} onClick={() => setScreen('join')}>
            <DoorOpen size={22} /> Join Party
          </button>
        </div>
      )}
      {screen !== 'menu' && (
        <div className={gameStyles.fruitCode} aria-label="Party code">
          {[0, 1, 2].map(index => {
            const fruit = fruits.find(option => option.id === fruitCode?.[index]);
            return (
              <div className={`${gameStyles.fruitBox} ${fruit ? '' : gameStyles.emptyFruitBox}`} key={index}>
                {fruit ? <><fruit.Icon className={gameStyles.fruitIcon} aria-hidden="true" />{fruit.label}</>
                  : <span className={gameStyles.emptyFruit}>?</span>}
              </div>
            );
          })}
        </div>
      )}
      {screen === 'join' && (
        <>
          <div className={gameStyles.fruitPicker}>
            {fruits.map(fruit => (
              <button key={fruit.id} className={gameStyles.fruitPickButton} disabled={selected.length === 3}
                onClick={() => setSelected(current => current.length < 3 ? [...current, fruit.id] : current)}>
                <fruit.Icon size={20} aria-hidden="true" /> {fruit.label}
              </button>
            ))}
          </div>
          <div className={gameStyles.joinActions}>
            <button className={gameStyles.btnSecondary} onClick={() => setSelected([])}>Clear</button>
            <button className={gameStyles.btnPrimary} disabled={selected.length !== 3} onClick={() => {
              if (selected.length !== 3) return;
              const [a, b, c] = selected;
              setScreen('room');
              void party.joinRoom([a, b, c], name);
            }}>Join Lobby</button>
          </div>
        </>
      )}
      {screen === 'room' && (
        <>
          {party.error && <p className={gameStyles.versusError} role="alert">{party.error}</p>}
          <div className={gameStyles.lobbyPlayers} aria-label="Players">
            {party.players.map(player => (
              <div className={gameStyles.playerSlot} key={player.id}>
                <span className={gameStyles.playerDot} aria-hidden="true" />
                <span>{player.id === party.playerId ? 'You' : player.name}</span>
              </div>
            ))}
            {party.players.length < 2 && (
              <div className={gameStyles.playerSlotMuted}>
                <span className={gameStyles.playerDot} aria-hidden="true" />
                <span>Waiting for players</span>
              </div>
            )}
          </div>
          <div className={gameStyles.lobbyStatus} role="status">
            <span className={party.connection === 'connected' ? gameStyles.statusOnline : gameStyles.statusOffline} />
            {party.connection === 'connected' ? 'Realtime connected' : party.connection === 'offline' ? 'Disconnected' : 'Connecting…'}
          </div>
          {party.connection === 'connected' && (
            <div className={styles.room}>
              {joined || isHost ? (
                <>
                  <div className={styles.modes} aria-label="Game mode">
                    {modes.map(mode => (
                      <button key={mode} disabled={!isHost} aria-pressed={party.mode === mode} onClick={() => party.selectMode(mode)}>
                        <strong>{PARTY_MODES[mode].name}</strong>
                      </button>
                    ))}
                  </div>
                  <p className={styles.description}>{PARTY_MODES[party.mode].description}</p>
                  <PartySettingsPanel isHost={isHost} />
                  {isHost ? (
                    <button className={gameStyles.btnPrimary} disabled={!canStartPartyMatch(party.mode, party.players, party.settings)} onClick={party.startMatch}>
                      Start {PARTY_MODES[party.mode].name}
                    </button>
                  ) : <p role="status">Waiting for the host to start.</p>}
                </>
              ) : <p role="status">{party.players.length >= PARTY_CAPACITY ? 'This party is full.' : 'Waiting for the host to add you to the lobby.'}</p>}
            </div>
          )}
        </>
      )}
    </div>
  );
}

const roundResult = (match: PartyMatch) => {
  if (match.mode === 'tug') return match.rope === 0 ? 'It’s a draw' : `Team ${match.rope < 0 ? 'A' : 'B'} wins`;
  const high = Math.max(...Object.values(match.progress).map(progress => progress.score));
  const winners = match.players.filter(player => match.progress[player.id].score === high);
  return winners.length === 1 ? `${winners[0].name} wins` : 'It’s a draw';
};

export function PartyRound({ match, onLeave }: { match: PartyMatch; onLeave: () => void }) {
  const { playerId, hostId, offset, acknowledgements, connection, error, submit, saveTargetDraft, startMatch, returnToLobby, mode, players, settings } = usePartyStore();
  const [now, setNow] = useState(Date.now);
  const [answer, setAnswer] = useState('');
  const [submission, setSubmission] = useState<{ previous: string; expiry: number } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const target = match.mode === 'target';
  const adjusted = now + offset;
  const targetTiming = targetPhase(match, adjusted);
  const progress = playerId ? match.progress[playerId] : undefined;
  const acknowledgement = playerId ? acknowledgements[playerId] : undefined;
  const incorrectAnswer = Boolean(progress?.feedback);
  const pending = !!submission && (acknowledgement ?? '') === submission.previous && now < submission.expiry;
  const countdown = Math.max(0, Math.ceil((match.startsAt - adjusted) / 1000));
  const timeLeft = Math.max(0, Math.ceil(((target ? targetTiming.deadline : match.endsAt) - adjusted) / 1000));
  const ready = !match.finished && countdown === 0 && adjusted < match.endsAt && connection === 'connected';
  const targetSubmitted = !!(playerId && match.entries[playerId]);
  const targetScoresReady = match.targetScoredRound === match.round || match.players.every(player => match.entries[player.id]);
  const locked = target && (targetTiming.reveal || targetTiming.round !== match.round || targetSubmitted);
  const canAnswer = !!progress && ready && !locked;
  const questionKey = target ? match.round : progress?.question;

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 150);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (canAnswer) input.current?.focus();
  }, [canAnswer, questionKey]);
  useEffect(() => {
    const element = input.current;
    if (element && canAnswer) element.focus();
  }, [acknowledgement, canAnswer]);
  useEffect(() => {
    const element = input.current;
    if (!element || !incorrectAnswer || !acknowledgement) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const animation = element.animate([
      { borderColor: '#ef4444', backgroundColor: 'color-mix(in srgb, #ef4444 25%, var(--input-bg))', offset: 0 },
      { borderColor: '#ef4444', offset: 0.48 },
      { offset: 1 },
    ], { duration: 360, easing: 'ease-out' });
    const shake = reducedMotion ? undefined : element.animate(
      [0, -4, 4, -3, 2, 0].map(pixels => ({ transform: `translateX(${pixels}px)` })),
      { duration: 260, easing: 'ease-out' },
    );
    return () => { animation.cancel(); shake?.cancel(); };
  }, [acknowledgement, incorrectAnswer]);

  const sendAnswer = (value: string) => {
    if (!canAnswer || pending || !value.trim()) return;
    setSubmission({ previous: acknowledgement ?? '', expiry: Date.now() + 3500 });
    if (!target) setAnswer('');
    void submit(value.trim(), target ? match.round : undefined);
  };

  const submitAnswer = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    sendAnswer(answer);
  };

  const pressKeypadKey = (key: string) => {
    if (key === 'backspace') setAnswer(answer.slice(0, -1));
    else if (key === '-') setAnswer(answer.startsWith('-') ? answer.slice(1) : `-${answer}`.slice(0, 6));
    else setAnswer(`${answer}${key}`.slice(0, 6));
  };

  const puzzle = targetPuzzle(match.seed, match.round);
  const prompts = ready && playerId && progress && !target
    ? match.mode === 'claim' ? claimPrompts(match, playerId) : [arithmeticPrompt(match, playerId)]
    : [];
  const ownTeam = playerId ? playerTeam(match, playerId) : -1;
  const rules = partyMatchSettings(match);
  const ropeLimit = rules.tug.pullsToWin;
  const boardSize = claimMatchBoardSize(match);
  const bonus = match.lastClaimBonus && adjusted - match.lastClaimBonus.awardedAt < 1400 ? match.lastClaimBonus : null;
  const bonusPlayer = match.players.find(player => player.id === bonus?.playerId);

  return (
    <main className={styles.playfield}>
    <div className={`${styles.room} ${styles.round}`}>
      <header className={styles.roundHeader}>
        <h2 id="versus-title">{PARTY_MODES[match.mode].name}</h2>
        {!match.finished && <span className={styles.clock}>{countdown ? `Starts in ${countdown}` : `${timeLeft}s`}</span>}
      </header>
      {error && <p className={gameStyles.versusError} role="alert">{error}</p>}
      {match.finished && <h3 className={styles.result}>{roundResult(match)}</h3>}
      <div className={styles.scores} aria-label="Scores">
        {match.players.map((player, index) => (
          <span key={player.id} className={styles.score} data-color={match.mode === 'tug' ? playerTeam(match, player.id) : index}>
            <span className={styles.scoreName}>
              {player.id === playerId ? 'You' : player.name}
              {match.mode === 'tug' && ` · Team ${playerTeam(match, player.id) === 0 ? 'A' : 'B'}`}
            </span>
            <b>{match.progress[player.id].score}</b>
          </span>
        ))}
      </div>

      {match.mode === 'claim' && (
        <>
        {rules.claim.adjacencyBonus && (
          <span className={styles.bonusNotice} role="status">
            {bonus && <span key={bonus.tile}>{bonus.playerId === playerId ? 'You' : bonusPlayer?.name} · +{bonus.neighbors.length} adjacency bonus</span>}
          </span>
        )}
        <div className={styles.board} data-large-board={boardSize > 6} aria-label="Number Claim board"
          style={{ gridTemplateColumns: `repeat(${boardSize}, minmax(0, 1fr))` }}>
          {boardValues(match.seed, boardSize).map((number, index) => {
            const ownerIndex = match.players.findIndex(player => player.id === match.tiles[index]);
            const owner = match.players[ownerIndex];
            return <div key={number} className={styles.tile} data-owned={!!owner} data-color={ownerIndex}
              aria-label={owner ? `${number}, claimed by ${owner.id === playerId ? 'you' : owner.name}` : String(number)}>
              {number}{owner && <small>{owner.id === playerId ? 'You' : owner.name}</small>}
              {bonus && (bonus.tile === index || bonus.neighbors.includes(index)) && (
                <span key={bonus.tile} className={styles.tilePulse} aria-hidden="true" />
              )}
            </div>;
          })}
        </div>
        </>
      )}
      {match.mode === 'tug' && (
        <>
          <div className={styles.ropeLabels}><span>Team A</span><span>Team B</span></div>
          <div className={styles.rope} role="meter" aria-label="Rope position" aria-valuemin={-ropeLimit} aria-valuemax={ropeLimit} aria-valuenow={match.rope}>
            <span className={styles.ropeMarker} style={{ left: `${50 + 45 * match.rope / ropeLimit}%` }} />
          </div>
          {ownTeam >= 0 && !match.finished && <p className={styles.description}>You’re on Team {ownTeam === 0 ? 'A' : 'B'} · Streak {progress?.streak ?? 0}</p>}
        </>
      )}
      {target && !match.finished && countdown === 0 && (
        <div className={styles.target}>
          <span>Round {match.round + 1} of {rules.target.rounds}</span>
          <strong>Target {puzzle.target}</strong>
          {targetTiming.round !== match.round ? <p role="status">Loading the next puzzle…</p> : targetTiming.reveal && !targetScoresReady ? (
            <p role="status">Scoring answers…</p>
          ) : targetTiming.reveal ? (
            <ul className={styles.reveal}>
              {match.players.map(player => {
                const entry = match.entries[player.id];
                return <li key={player.id}>{player.id === playerId ? 'You' : player.name} <b>{entry?.expression ? `${displayTargetExpression(entry.expression)} · +${entry.points}` : '—'}</b></li>;
              })}
            </ul>
          ) : targetSubmitted ? <p role="status">Answer locked. Waiting for the reveal.</p> : progress && (
            <TargetBuilder key={match.round} numbers={puzzle.numbers} target={puzzle.target}
              pending={pending} disabled={!canAnswer} error={progress.feedback} onSubmit={sendAnswer}
              onDraft={expression => saveTargetDraft(match.id, match.round, expression)} />
          )}
        </div>
      )}
      {prompts.length > 0 && <div className={styles.prompts}>{prompts.map(prompt => <span key={prompt.text}>{prompt.text}</span>)}</div>}
      {canAnswer && !target && (
        <form className={styles.answer} onSubmit={submitAnswer}>
          <input ref={input} aria-label="Answer" placeholder="Answer"
            inputMode="none" autoComplete="off" spellCheck={false}
            maxLength={6} value={answer} onChange={event => setAnswer(event.target.value)} />
          <button className={gameStyles.btnPrimary} disabled={pending || !answer.trim()}>Submit</button>
        </form>
      )}
      {canAnswer && !target && <MobileKeypad onKey={pressKeypadKey} inline />}
      {canAnswer && !target && (
        <span className={styles.screenReaderOnly} role="status">
          {incorrectAnswer && (
            <span key={acknowledgement}>Incorrect answer.</span>
          )}
        </span>
      )}
      {!progress && !match.finished && <p role="status">Watching this round. You can play the next one.</p>}
      <div className={styles.actions}>
        {match.finished && playerId === hostId && (
          <>
            <button className={gameStyles.btnPrimary} disabled={connection !== 'connected' || !canStartPartyMatch(mode, players, settings)} onClick={startMatch}>
              Rematch
            </button>
            <button className={gameStyles.btnSecondary} onClick={returnToLobby}>Lobby</button>
          </>
        )}
        {match.finished && playerId !== hostId && <span>Waiting for the host.</span>}
        <button className={gameStyles.btnSecondary} onClick={onLeave}>Leave Party</button>
      </div>
    </div>
    </main>
  );
}
