import { Delete } from 'lucide-react';
import { evaluateTiles, expressionText, OPERATORS, tileText, type Tile } from '../../lib/prototypeGames';
import styles from './Prototypes.module.css';

export function PrototypeScore({ round, rounds, you, bot, roundLabel = 'Round' }: {
  round: number; rounds: number; you: number; bot: number; roundLabel?: string;
}) {
  return (
    <div className={styles.scoreboard}>
      <span>You <b>{you}</b></span>
      <span>{roundLabel} {round} of {rounds}</span>
      <span>Computer <b>{bot}</b></span>
    </div>
  );
}

export function MatchResult({ you, bot, onReplay, lowerWins = false, unit }: {
  you: number; bot: number; onReplay: () => void; lowerWins?: boolean; unit?: string;
}) {
  const playerWon = lowerWins ? you < bot : you > bot;
  const result = you === bot ? 'Draw' : playerWon ? 'You win' : 'Computer wins';
  return (
    <div className={styles.result}>
      <h3>{result}</h3>
      <p>You {you}{unit && ` ${unit}`} · Computer {bot}{unit && ` ${unit}`}</p>
      <button type="button" className={styles.primary} onClick={onReplay}>Play again</button>
    </div>
  );
}

export function EquationBuilder({
  hand, tiles, onChange, maxTiles = 5, onHide, hidden,
}: {
  hand: number[];
  tiles: Tile[];
  onChange: (tiles: Tile[]) => void;
  maxTiles?: number;
  hidden?: number | null;
  onHide?: (index: number) => void;
}) {
  const expectNumber = tiles.length % 2 === 0;
  const result = evaluateTiles(tiles);
  const canHide = result !== null && onHide;
  return (
    <div className={styles.builder}>
      <div className={styles.expression} aria-label="Your expression">
        {tiles.length === 0 && <span className={styles.muted}>Choose a number</span>}
        {tiles.map((tile, index) => canHide ? (
          <button type="button" key={index} className={styles.tile} aria-pressed={hidden === index}
            aria-label={`Hide ${tileText(tile)} in position ${index + 1}`} onClick={() => onHide(index)}>
            {hidden === index ? '?' : tileText(tile)}
          </button>
        ) : <span className={styles.tile} key={index}>{tileText(tile)}</span>)}
        {result !== null && <span className={styles.equationResult}>= {result}</span>}
      </div>
      <div className={styles.rack} aria-label="Number tiles">
        {hand.map(number => (
          <button type="button" key={number} className={styles.tile}
            disabled={!expectNumber || tiles.includes(number) || tiles.length >= maxTiles}
            onClick={() => onChange([...tiles, number])}>{number}</button>
        ))}
      </div>
      <div className={styles.rack} aria-label="Operator tiles">
        {OPERATORS.map(operator => (
          <button type="button" key={operator} className={styles.tile}
            disabled={expectNumber || tiles.length >= maxTiles}
            onClick={() => onChange([...tiles, operator])}>{tileText(operator)}</button>
        ))}
        <button type="button" className={styles.tile} aria-label="Undo last tile" disabled={tiles.length === 0}
          onClick={() => onChange(tiles.slice(0, -1))}><Delete size={17} aria-hidden="true" /></button>
      </div>
    </div>
  );
}

export function EquationChallenge({ tiles, hole, result }: { tiles: Tile[]; hole?: number; result?: number }) {
  return (
    <div className={styles.challenge} aria-label={hole === undefined ? expressionText(tiles) : 'Equation with a missing tile'}>
      {tiles.map((tile, index) => (
        <span key={index} className={index === hole ? styles.hole : styles.tile}>{index === hole ? '?' : tileText(tile)}</span>
      ))}
      {result !== undefined && <span className={styles.equationResult}>= {result}</span>}
    </div>
  );
}
