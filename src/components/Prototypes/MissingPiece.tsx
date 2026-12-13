import { useMemo, useState } from 'react';
import { botMissingPuzzle, botSolveMs, dealTiles, evaluateTiles, expressionText, makeMissingPuzzle, tileText, type MissingPuzzle, type Tile } from '../../lib/prototypeGames';
import { EquationBuilder, EquationChallenge, MatchResult, PrototypeScore } from './PrototypeControls';
import styles from './Prototypes.module.css';
import { usePrototypeClock } from './usePrototypeClock';

const ROUNDS = 3;
const PLAYER_LIMIT = 15_000;
const COMPUTER_LIMIT = 8_000;

export default function MissingPiece({ seed, onReplay }: { seed: number; onReplay: () => void }) {
  const [scores, setScores] = useState({ round: 1, you: 0, bot: 0 });
  if (scores.round > ROUNDS) return <MatchResult {...scores} onReplay={onReplay} />;
  return <MissingRound key={scores.round} seed={seed + scores.round * 1237} {...scores}
    onNext={(you, bot) => setScores(current => ({ round: current.round + 1, you: current.you + you, bot: current.bot + bot }))} />;
}

function MissingRound({ seed, round, you, bot, onNext }: {
  seed: number;
  round: number;
  you: number;
  bot: number;
  onNext: (you: number, bot: number) => void;
}) {
  const hand = useMemo(() => dealTiles(seed), [seed]);
  const computerPuzzle = useMemo(() => botMissingPuzzle(hand, seed + 37), [hand, seed]);
  const [stage, setStage] = useState<'ready' | 'solve' | 'build' | 'judge'>('ready');
  const [startedAt, setStartedAt] = useState(0);
  const [guess, setGuess] = useState<Tile | null>(null);
  const [tiles, setTiles] = useState<Tile[]>([]);
  const [hole, setHole] = useState<number | null>(null);
  const [sent, setSent] = useState<MissingPuzzle | null>(null);
  const [miss, setMiss] = useState(false);
  const now = usePrototypeClock(stage === 'solve' || stage === 'judge' ? startedAt : null, stage === 'judge' ? COMPUTER_LIMIT : PLAYER_LIMIT);
  const elapsed = Math.max(0, now - startedAt);
  const solved = guess !== null && guess === computerPuzzle.tiles[computerPuzzle.hole];
  const solveOver = solved || elapsed >= PLAYER_LIMIT;
  const crafted = hole === null ? null : makeMissingPuzzle(tiles, hole, hand);
  const computerMs = sent ? botSolveMs(sent.tiles, seed + 44) + (typeof sent.tiles[sent.hole] === 'string' ? 1400 : 0) : Infinity;
  const computerSolved = computerMs <= COMPUTER_LIMIT;
  const judgeOver = elapsed >= Math.min(computerMs, COMPUTER_LIMIT);
  const updateTiles = (next: Tile[]) => { setTiles(next); setHole(null); };

  return (
    <>
      <PrototypeScore round={round} rounds={ROUNDS} you={you} bot={bot} />
      {stage === 'ready' && (
        <>
          <h3>Solve a missing tile</h3>
          <p className={styles.muted}>You have 15 seconds to fill the gap. Then use the same hand to make a puzzle for the computer.</p>
          <button type="button" className={styles.primary} onClick={() => { setStartedAt(Date.now()); setStage('solve'); }}>Start solving</button>
        </>
      )}
      {stage === 'solve' && (
        <>
          <div className={styles.phaseHeader}>
            <h3>{solved ? 'Correct' : solveOver ? 'Time’s up' : 'Which tile fits?'}</h3>
            {!solveOver && <span className={styles.timer}>{Math.ceil((PLAYER_LIMIT - elapsed) / 1000)}s</span>}
          </div>
          <EquationChallenge tiles={computerPuzzle.tiles} hole={solveOver ? undefined : computerPuzzle.hole} result={computerPuzzle.result} />
          {!solveOver ? (
            <>
              <div className={styles.rack} aria-label="Possible tiles">
                {computerPuzzle.choices.map(choice => (
                  <button type="button" key={choice} className={styles.tile}
                    onClick={() => {
                      if (Date.now() - startedAt >= PLAYER_LIMIT) return;
                      setGuess(choice);
                      setMiss(choice !== computerPuzzle.tiles[computerPuzzle.hole]);
                    }}>{tileText(choice)}</button>
                ))}
              </div>
              <p className={styles.status} role="status">{miss ? 'That tile doesn’t balance the equation.' : ''}</p>
            </>
          ) : <button type="button" className={styles.primary} onClick={() => setStage('build')}>Build your puzzle</button>}
        </>
      )}
      {stage === 'build' && (
        <>
          <h3>Build an equation, then tap a tile to hide it</h3>
          <EquationBuilder hand={hand} tiles={tiles} onChange={updateTiles} hidden={hole} onHide={setHole} />
          <p className={styles.status} role="status">
            {hole !== null && !crafted ? 'That gap has more than one answer. Hide another tile or change the equation.'
              : crafted ? `${crafted.choices.length} choices · one valid answer` : ''}
          </p>
          <button type="button" className={styles.primary} disabled={!crafted} onClick={() => {
            if (!crafted || evaluateTiles(tiles) === null) return;
            setSent(crafted);
            setStartedAt(Date.now());
            setStage('judge');
          }}>Challenge computer</button>
        </>
      )}
      {stage === 'judge' && sent && (
        <>
          <div className={styles.phaseHeader}>
            <h3>{judgeOver ? 'Round results' : 'Computer is solving…'}</h3>
            {!judgeOver && <span className={styles.timer}>{Math.ceil((COMPUTER_LIMIT - elapsed) / 1000)}s</span>}
          </div>
          <EquationChallenge tiles={sent.tiles} hole={judgeOver ? undefined : sent.hole} result={sent.result} />
          {judgeOver && (
            <>
              <div className={styles.recap} role="status">
                <span>Your puzzle: <b>{expressionText(sent.tiles)} = {sent.result}</b></span>
                <span>{solved ? 'You solved the computer’s puzzle.' : 'You timed out.'}</span>
                <span>{computerSolved ? 'The computer found your missing tile.' : 'Your puzzle stumped the computer.'}</span>
              </div>
              <button type="button" className={styles.primary}
                onClick={() => onNext(Number(solved) + Number(!computerSolved), Number(computerSolved) + Number(!solved))}>
                {round === ROUNDS ? 'See results' : 'Next round'}
              </button>
            </>
          )}
        </>
      )}
    </>
  );
}
