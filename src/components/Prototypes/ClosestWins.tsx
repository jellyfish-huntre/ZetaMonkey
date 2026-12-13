import { useState, type FormEvent } from 'react';
import { estimatePuzzle, estimationPoints } from '../../lib/prototypeExtraGames';
import { MatchResult, PrototypeScore } from './PrototypeControls';
import { usePrototypeClock } from './usePrototypeClock';
import styles from './Prototypes.module.css';

const ROUNDS = 5;
const GUESS_TIME = 7_000;
const format = new Intl.NumberFormat('en-US');

export default function ClosestWins({ seed, onReplay }: { seed: number; onReplay: () => void }) {
  const [scores, setScores] = useState({ round: 1, you: 0, bot: 0 });
  if (scores.round > ROUNDS) return <MatchResult {...scores} onReplay={onReplay} />;
  return <EstimateRound key={scores.round} seed={seed + scores.round * 211} {...scores}
    onNext={(you, bot) => setScores(current => ({ round: current.round + 1, you: current.you + you, bot: current.bot + bot }))} />;
}

function EstimateRound({ seed, round, you, bot, onNext }: {
  seed: number; round: number; you: number; bot: number; onNext: (you: number, bot: number) => void;
}) {
  const puzzle = estimatePuzzle(seed);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [input, setInput] = useState('');
  const [guess, setGuess] = useState<number | null>(null);
  const now = usePrototypeClock(startedAt, GUESS_TIME);
  const elapsed = startedAt === null ? 0 : Math.max(0, now - startedAt);
  const done = guess !== null || elapsed >= GUESS_TIME;
  const points = estimationPoints(puzzle.exact, guess, puzzle.computerGuess);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (startedAt === null || Date.now() - startedAt >= GUESS_TIME || !/^\d{1,6}$/.test(input.trim())) return;
    setGuess(Number(input));
  };

  return (
    <>
      <PrototypeScore round={round} rounds={ROUNDS} you={you} bot={bot} />
      {startedAt === null ? (
        <button type="button" className={styles.primary} onClick={() => setStartedAt(Date.now())}>Reveal expression</button>
      ) : (
        <>
          <div className={styles.phaseHeader}>
            <h3>{done ? 'Round results' : 'Estimate the answer'}</h3>
            {!done && <span className={styles.timer}>{Math.ceil((GUESS_TIME - elapsed) / 1000)}s</span>}
          </div>
          <p className={styles.featureEquation}>{puzzle.text}</p>
          {!done ? (
            <form className={styles.answerRow} onSubmit={submit}>
              <input autoFocus inputMode="numeric" aria-label="Your estimate" maxLength={6} value={input} onChange={event => setInput(event.target.value)} />
              <button type="submit" className={styles.primary} disabled={!/^\d{1,6}$/.test(input.trim())}>Lock guess</button>
            </form>
          ) : (
            <>
              <div className={styles.recap} role="status">
                <span>Exact answer <b>{format.format(puzzle.exact)}</b></span>
                <span>{guess === null ? 'You ran out of time.' : `You guessed ${format.format(guess)} · off by ${format.format(Math.abs(guess - puzzle.exact))}`} <b>+{points.you}</b></span>
                <span>Computer guessed {format.format(puzzle.computerGuess)} · off by {format.format(Math.abs(puzzle.computerGuess - puzzle.exact))} <b>+{points.bot}</b></span>
              </div>
              <button type="button" className={styles.primary} onClick={() => onNext(points.you, points.bot)}>{round === ROUNDS ? 'See results' : 'Next round'}</button>
            </>
          )}
        </>
      )}
    </>
  );
}
