import { useState, type FormEvent } from 'react';
import { wagerPuzzle } from '../../lib/prototypeExtraGames';
import { MatchResult, PrototypeScore } from './PrototypeControls';
import { usePrototypeClock } from './usePrototypeClock';
import styles from './Prototypes.module.css';

const ROUNDS = 5;
const TIME_MS = 10_000;
const INITIAL_CHIPS = 8;

export default function RiskIt({ seed, onReplay }: { seed: number; onReplay: () => void }) {
  const [scores, setScores] = useState({ round: 1, you: INITIAL_CHIPS, bot: INITIAL_CHIPS });
  if (scores.round > ROUNDS || Math.min(scores.you, scores.bot) === 0) return <MatchResult {...scores} onReplay={onReplay} />;
  return <WagerRound key={scores.round} seed={seed + scores.round * 1723} {...scores}
    onNext={(you, bot) => setScores(current => ({ round: current.round + 1, you: current.you + you, bot: current.bot + bot }))} />;
}

function WagerRound({ seed, round, you, bot, onNext }: {
  seed: number; round: number; you: number; bot: number; onNext: (you: number, bot: number) => void;
}) {
  const puzzle = wagerPuzzle(seed);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [stake, setStake] = useState(0);
  const [answer, setAnswer] = useState('');
  const [submitted, setSubmitted] = useState<number | null>(null);
  const now = usePrototypeClock(startedAt, TIME_MS);
  const elapsed = startedAt === null ? 0 : Math.max(0, now - startedAt);
  const done = submitted !== null || elapsed >= TIME_MS;
  const won = submitted === puzzle.answer;
  const botStake = Math.min(bot, puzzle.computerStake);
  const yourDelta = won ? stake : -stake;
  const botDelta = puzzle.computerSolved ? botStake : -botStake;
  const nextFinishes = round === ROUNDS || Math.min(you + yourDelta, bot + botDelta) === 0;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (startedAt === null || Date.now() - startedAt >= TIME_MS || !/^\d{1,5}$/.test(answer.trim())) return;
    setSubmitted(Number(answer));
  };

  return (
    <>
      <PrototypeScore round={round} rounds={ROUNDS} you={you} bot={bot} />
      {startedAt === null ? (
        <>
          <h3>{puzzle.operation} · {puzzle.difficulty}</h3>
          <p className={styles.muted}>Pick a stake before seeing the question. You’ll have 10 seconds and one guess.</p>
          <div className={styles.controls} aria-label="Choose your stake">
            {[1, 2, 3].map(amount => <button key={amount} type="button" className={styles.secondary} disabled={amount > you}
              onClick={() => { setStake(amount); setStartedAt(Date.now()); }}>Bet {amount} {amount === 1 ? 'chip' : 'chips'}</button>)}
          </div>
        </>
      ) : (
        <>
          <div className={styles.phaseHeader}>
            <h3>{done ? 'Round results' : `${stake} ${stake === 1 ? 'chip' : 'chips'} at stake`}</h3>
            {!done && <span className={styles.timer}>{Math.ceil((TIME_MS - elapsed) / 1000)}s</span>}
          </div>
          <p className={styles.featureEquation}>{puzzle.text}{done && ` = ${puzzle.answer}`}</p>
          {!done ? (
            <form className={styles.answerRow} onSubmit={submit}>
              <input autoFocus inputMode="numeric" aria-label="Your answer" maxLength={5} value={answer} onChange={event => setAnswer(event.target.value)} />
              <button type="submit" className={styles.primary} disabled={!/^\d{1,5}$/.test(answer.trim())}>Submit</button>
            </form>
          ) : (
            <>
              <div className={styles.recap} role="status">
                <span>{submitted === null ? 'You ran out of time.' : won ? 'You solved it.' : `You answered ${submitted}.`} <b>{won ? '+' : '−'}{stake}</b></span>
                <span>{puzzle.computerSolved ? 'The computer solved it.' : 'The computer missed.'} <b>{puzzle.computerSolved ? '+' : '−'}{botStake}</b></span>
              </div>
              <button type="button" className={styles.primary} onClick={() => onNext(yourDelta, botDelta)}>{nextFinishes ? 'See results' : 'Next round'}</button>
            </>
          )}
        </>
      )}
    </>
  );
}
