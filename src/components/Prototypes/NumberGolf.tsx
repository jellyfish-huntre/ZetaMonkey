import { useState } from 'react';
import { GOLF_CLUBS, golfHole, golfShot, type GolfClub } from '../../lib/numberGolf';
import { MatchResult, PrototypeScore } from './PrototypeControls';
import styles from './Prototypes.module.css';

const HOLES = 5;

export default function NumberGolf({ seed, onReplay }: { seed: number; onReplay: () => void }) {
  const [scores, setScores] = useState({ hole: 1, you: 0, bot: 0 });
  if (scores.hole > HOLES) return <MatchResult {...scores} lowerWins unit="strokes" onReplay={onReplay} />;
  return <GolfHole key={scores.hole} seed={seed + scores.hole * 1777} {...scores}
    onNext={(you, bot) => setScores(current => ({ hole: current.hole + 1, you: current.you + you, bot: current.bot + bot }))} />;
}

function GolfHole({ seed, hole, you, bot, onNext }: {
  seed: number; hole: number; you: number; bot: number; onNext: (you: number, bot: number) => void;
}) {
  const course = golfHole(seed, hole);
  const [shots, setShots] = useState<{ club: string; value: number }[]>([]);
  const [pickedUp, setPickedUp] = useState(false);
  const current = shots.at(-1)?.value ?? course.start;
  const limit = course.par + 4;
  const holed = current === course.target;
  const done = holed || pickedUp || shots.length >= limit;
  const strokes = holed ? shots.length : limit;

  const swing = (club: GolfClub) => {
    if (done) return;
    const next = golfShot(current, club);
    if (next !== null) setShots([...shots, { club: club.label, value: next }]);
  };

  return (
    <>
      <PrototypeScore round={hole} rounds={HOLES} roundLabel="Hole" you={you} bot={bot} />
      <div className={styles.phaseHeader}>
        <h3>{done ? holed ? 'Holed it!' : 'Hole complete' : 'Choose a club'}</h3>
        <span className={styles.timer}>Par {course.par} · {done ? strokes : shots.length} {done && strokes === 1 ? 'stroke' : 'strokes'}</span>
      </div>
      <div className={styles.golfNumbers}>
        <div><span>Current number</span><b>{current}</b></div>
        <div><span>Target</span><b>{course.target}</b></div>
      </div>
      <div className={styles.golfTrail} aria-label="Shot history">
        <span>{course.start}</span>
        {shots.map(({ club, value }, index) => <span key={index}>{club} → {value}</span>)}
      </div>
      {done ? (
        <>
          <div className={styles.recap} role="status">
            <span>{holed ? `You reached the target in ${strokes} strokes.` : `You took the ${limit}-stroke maximum.`}</span>
            <span>The computer used <b>{course.computerStrokes} strokes</b>. Shortest route: {course.shortest}.</span>
          </div>
          <button type="button" className={styles.primary} onClick={() => onNext(strokes, course.computerStrokes)}>
            {hole === HOLES ? 'See results' : 'Next hole'}
          </button>
        </>
      ) : (
        <>
          <div className={styles.controls} aria-label="Arithmetic clubs">
            {GOLF_CLUBS.map(club => <button key={club.label} className={styles.tile} type="button"
              disabled={golfShot(current, club) === null} onClick={() => swing(club)}>{club.label}</button>)}
          </div>
          <p className={styles.muted}>Shots must stay within 0–99 and land on a whole number.</p>
          <button type="button" className={styles.secondary} onClick={() => setPickedUp(true)}>Pick up for {limit} strokes</button>
        </>
      )}
    </>
  );
}
