import { useState, type FormEvent } from 'react';
import { botSolveMs, dealTiles, evaluateTiles, expressionText, pick, puzzleExpressions, type Tile } from '../../lib/prototypeGames';
import { EquationBuilder, EquationChallenge, MatchResult, PrototypeScore } from './PrototypeControls';
import styles from './Prototypes.module.css';
import { usePrototypeClock } from './usePrototypeClock';

const ROUNDS = 5;
const ROUND_MS = 12_000;

interface Race {
  startedAt: number;
  computerProblem: Tile[];
  computerMs: number;
}

export default function SetTheProblem({ seed, onReplay }: { seed: number; onReplay: () => void }) {
  const [scores, setScores] = useState({ round: 1, you: 0, bot: 0 });
  if (scores.round > ROUNDS) return <MatchResult {...scores} onReplay={onReplay} />;
  return <ProblemRound key={scores.round} seed={seed + scores.round * 1237} {...scores}
    onNext={(you, bot) => setScores(current => ({ round: current.round + 1, you: current.you + you, bot: current.bot + bot }))} />;
}

function ProblemRound({ seed, round, you, bot, onNext }: {
  seed: number;
  round: number;
  you: number;
  bot: number;
  onNext: (you: number, bot: number) => void;
}) {
  const hand = dealTiles(seed);
  const [tiles, setTiles] = useState<Tile[]>([]);
  const [race, setRace] = useState<Race | null>(null);
  const [answer, setAnswer] = useState('');
  const [solvedMs, setSolvedMs] = useState<number | null>(null);
  const [feedback, setFeedback] = useState('');
  const now = usePrototypeClock(race?.startedAt ?? null, ROUND_MS);
  const elapsed = race ? Math.max(0, now - race.startedAt) : 0;
  const computerSolved = race !== null && race.computerMs <= ROUND_MS && elapsed >= race.computerMs;
  const finished = race !== null && (elapsed >= ROUND_MS || (computerSolved && solvedMs !== null));
  const youWonRace = race && solvedMs !== null && solvedMs < race.computerMs;
  const computerWonRace = race && (solvedMs === null || race.computerMs < solvedMs);
  const youPoints = Number(solvedMs !== null) + Number(finished && (!computerSolved || youWonRace));
  const botPoints = Number(computerSolved) + Number(finished && (solvedMs === null || computerWonRace));

  const start = () => {
    if (evaluateTiles(tiles) === null) return;
    setRace({
      startedAt: Date.now(),
      computerProblem: pick(puzzleExpressions(hand).filter(expression => expression.length === 5), seed + 81),
      computerMs: botSolveMs(tiles, seed + 31),
    });
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!race || solvedMs !== null || Date.now() - race.startedAt >= ROUND_MS || !answer.trim()) return;
    if (Number(answer) !== evaluateTiles(race.computerProblem)) {
      setFeedback('Incorrect. Try again.');
      return;
    }
    setSolvedMs(Date.now() - race.startedAt);
    setFeedback('');
  };

  return (
    <>
      <PrototypeScore round={round} rounds={ROUNDS} you={you} bot={bot} />
      {!race ? (
        <>
          <h3>Build the computer’s problem</h3>
          <p className={styles.muted}>Make a whole-number expression with two or three numbers. Both players draw from the same hand.</p>
          <EquationBuilder hand={hand} tiles={tiles} onChange={setTiles} />
          <button className={styles.primary} type="button" disabled={evaluateTiles(tiles) === null} onClick={start}>Send problem and solve</button>
        </>
      ) : (
        <>
          <div className={styles.phaseHeader}>
            <h3>{finished ? 'Round results' : 'Solve the computer’s problem'}</h3>
            {!finished && <span className={styles.timer}>{Math.ceil((ROUND_MS - elapsed) / 1000)}s</span>}
          </div>
          <EquationChallenge tiles={race.computerProblem} result={finished ? evaluateTiles(race.computerProblem) ?? undefined : undefined} />
          {!finished && solvedMs === null && (
            <form className={styles.answerRow} onSubmit={submit}>
              <input autoFocus aria-label="Your answer" inputMode="numeric" value={answer} onChange={event => setAnswer(event.target.value)} />
              <button type="submit" className={styles.primary}>Submit</button>
            </form>
          )}
          {!finished && <p role="status" className={styles.status}>{feedback || (solvedMs !== null ? 'Correct! Waiting for the computer.' : computerSolved ? 'The computer solved your problem.' : '')}</p>}
          {finished && (
            <>
              <div className={styles.recap} role="status">
                <span>Your problem: <b>{expressionText(tiles)}</b></span>
                <span>{solvedMs === null ? 'You ran out of time.' : `You solved it in ${(solvedMs / 1000).toFixed(1)}s.`} <b>+{youPoints}</b></span>
                <span>{computerSolved ? `The computer solved it in ${(race.computerMs / 1000).toFixed(1)}s.` : 'The computer timed out.'} <b>+{botPoints}</b></span>
              </div>
              <button type="button" className={styles.primary} onClick={() => onNext(youPoints, botPoints)}>{round === ROUNDS ? 'See results' : 'Next round'}</button>
            </>
          )}
        </>
      )}
    </>
  );
}
