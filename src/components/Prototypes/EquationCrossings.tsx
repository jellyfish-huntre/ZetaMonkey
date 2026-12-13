import { useState } from 'react';
import {
  computerCrossing, crossingHand, crossingPlacements, CROSS_WIDTH, evaluateTiles,
  newCrossBoard, placeCrossing, tileText, type Direction, type Placement, type Tile,
} from '../../lib/prototypeGames';
import { EquationBuilder, MatchResult, PrototypeScore } from './PrototypeControls';
import styles from './Prototypes.module.css';

const TURNS = 6;
const boardSymbol = (symbol: Tile | '=') => symbol === '=' ? symbol : tileText(symbol);

export default function EquationCrossings({ seed, onReplay }: { seed: number; onReplay: () => void }) {
  const [board, setBoard] = useState(newCrossBoard);
  const [turn, setTurn] = useState(1);
  const [scores, setScores] = useState({ you: 0, bot: 0 });
  const [tiles, setTiles] = useState<Tile[]>([]);
  const [direction, setDirection] = useState<Direction>('across');
  const [lastComputer, setLastComputer] = useState<number[]>([]);
  const [feedback, setFeedback] = useState('Build an equation and choose a highlighted starting square.');
  const hand = crossingHand(board, seed + turn * 1237);
  const placements = crossingPlacements(board, tiles, direction);
  const byStart = new Map(placements.map(placement => [placement.start, placement]));

  const play = (placement?: Placement) => {
    const afterPlayer = placement ? placeCrossing(board, placement, 'you') : board;
    const computerSeed = seed + turn * 2671;
    const computer = computerCrossing(afterPlayer, crossingHand(afterPlayer, computerSeed), computerSeed);
    setBoard(computer ? placeCrossing(afterPlayer, computer, 'bot') : afterPlayer);
    setLastComputer(computer?.cells ?? []);
    setScores(current => ({ you: current.you + (placement?.score ?? 0), bot: current.bot + (computer?.score ?? 0) }));
    setTiles([]);
    setTurn(turn + 1);
    const playerLine = placement ? `You scored ${placement.score}.` : 'You passed.';
    const computerLine = computer ? `Computer played ${computer.symbols.map(boardSymbol).join(' ')} for ${computer.score}.` : 'Computer passed.';
    setFeedback(`${playerLine} ${computerLine}`);
  };

  const hint = () => {
    const move = computerCrossing(board, hand, seed + turn);
    if (!move) { setFeedback('No crossing found with this hand. Pass to draw new tiles.'); return; }
    const [first, operator, second] = move.symbols;
    if (typeof first !== 'number' || typeof second !== 'number' || typeof operator !== 'string' || operator === '=') return;
    setTiles([first, operator, second]);
    setDirection(move.direction);
    setFeedback('Tap a highlighted square to place this equation.');
  };

  const finished = turn > TURNS;
  return (
    <>
      {!finished && <PrototypeScore round={turn} rounds={TURNS} {...scores} />}
      <div className={styles.crossBoard} aria-label="Equation Crossings board">
        {board.map((cell, index) => {
          const placement = byStart.get(index);
          const position = `row ${Math.floor(index / CROSS_WIDTH) + 1}, column ${index % CROSS_WIDTH + 1}`;
          const content = cell ? boardSymbol(cell.symbol) : placement && !finished ? '↳' : '';
          return !finished && placement
            ? <button type="button" key={index} className={styles.crossCell} data-owner={cell?.owner}
              data-placement="true" aria-label={`Place ${direction} at ${position}, ${placement.score} points`}
              onClick={() => play(placement)}>{content}</button>
            : <span key={index} className={styles.crossCell} data-owner={cell?.owner} data-recent={lastComputer.includes(index)}
              data-anchor={!!cell && cell.owner === null}
              aria-label={cell ? `${position}: ${content}` : undefined}>{content}</span>;
        })}
      </div>
      <p className={styles.status} role="status">{feedback}</p>
      {finished ? <MatchResult {...scores} onReplay={onReplay} /> : (
        <>
          <EquationBuilder hand={hand} tiles={tiles} onChange={setTiles} maxTiles={3} />
          <div className={styles.controls}>
            <div className={styles.segmented} role="group" aria-label="Placement direction">
              <button type="button" aria-pressed={direction === 'across'} onClick={() => setDirection('across')}>Across</button>
              <button type="button" aria-pressed={direction === 'down'} onClick={() => setDirection('down')}>Down</button>
            </div>
            <button type="button" className={styles.secondary} onClick={hint}>Show a move</button>
            <button type="button" className={styles.secondary} onClick={() => play()}>Pass</button>
          </div>
          {tiles.length === 3 && placements.length === 0 && (
            <p className={styles.muted}>{evaluateTiles(tiles, 99) === null
              ? 'Use an equation with a whole-number result from 0 to 99.'
              : 'No matching square in this direction. Try the other direction or change your equation.'}</p>
          )}
        </>
      )}
    </>
  );
}
