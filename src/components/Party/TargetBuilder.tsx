import { useState } from 'react';
import { RotateCcw, Undo2 } from 'lucide-react';
import type { Operation } from '../../lib/mathEngine';
import { scoreTargetExpression } from '../../lib/partyGame';
import { combineTargetTiles, createTargetTile, formatTargetTile, TARGET_OPERATORS, type TargetTile } from '../../lib/targetTiles';
import gameStyles from '../Game/Game.module.css';
import styles from './TargetBuilder.module.css';

interface TargetBuilderProps {
  numbers: number[];
  target: number;
  pending: boolean;
  disabled: boolean;
  error?: string;
  onDraft: (expression: string | null) => void;
  onSubmit: (expression: string) => void;
}

interface Move {
  tiles: (TargetTile | null)[];
  equation: string;
  resultIndex?: number;
}

interface Selection {
  index: number;
  operator?: Operation;
}

const operators = Object.keys(TARGET_OPERATORS) as Operation[];

const bestTargetSolution = (tiles: Move['tiles'], numbers: number[], target: number) => {
  const solutions = tiles.flatMap(tile => {
    if (!tile || tile.numerator !== target * tile.denominator) return [];
    const points = scoreTargetExpression(tile.expression, numbers, target);
    return points === null ? [] : [{ expression: tile.expression, points }];
  });
  return solutions.sort((a, b) => b.points - a.points)[0];
};

export default function TargetBuilder({ numbers, target, pending, disabled, error, onDraft, onSubmit }: TargetBuilderProps) {
  const [moves, setMoves] = useState<Move[]>(() => [{ tiles: numbers.map(createTargetTile), equation: '' }]);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [invalidMove, setInvalidMove] = useState('');
  const [draftExpression, setDraftExpression] = useState<string | null>(null);
  const { tiles, equation, resultIndex } = moves[moves.length - 1];
  const solution = bestTargetSolution(tiles, numbers, target);

  const saveDraft = (expression: string | null) => {
    if (expression === draftExpression) return;
    setDraftExpression(expression);
    onDraft(expression);
  };

  const updateBoard = (nextMoves: Move[]) => {
    saveDraft(bestTargetSolution(nextMoves[nextMoves.length - 1].tiles, numbers, target)?.expression ?? null);
    setMoves(nextMoves);
  };

  const chooseTile = (index: number, tile: TargetTile) => {
    setInvalidMove('');
    if (selection?.index === index) {
      setSelection(null);
      return;
    }
    const left = selection && tiles[selection.index];
    if (!selection?.operator || !left) {
      if (solution && tile.numerator === target * tile.denominator) saveDraft(solution.expression);
      setSelection({ index });
      return;
    }
    const result = combineTargetTiles(left, selection.operator, tile);
    if (!result) {
      setInvalidMove('You can’t divide by zero. Choose another tile or operation.');
      return;
    }
    const symbol = TARGET_OPERATORS[selection.operator].symbol;
    updateBoard([...moves, {
      tiles: tiles.map((previous, i) => i === index ? result : i === selection.index ? null : previous),
      equation: `${formatTargetTile(left)} ${symbol} ${formatTargetTile(tile)} = ${formatTargetTile(result)}`,
      resultIndex: index,
    }]);
    setSelection({ index });
  };

  const restore = (length: number) => {
    updateBoard(moves.slice(0, length));
    setSelection(null);
    setInvalidMove('');
  };

  const chooseOperator = (operator: Operation) => {
    if (!selection) return;
    setInvalidMove('');
    setSelection({ index: selection.index, operator: selection.operator === operator ? undefined : operator });
  };

  const hasMoves = tiles.filter(Boolean).length > 1;
  const instruction = !hasMoves ? 'Undo or reset to try another combination.'
    : selection?.operator ? 'Choose another tile.'
      : selection ? 'Choose an operation.' : 'Choose a number to combine.';
  const controlsDisabled = disabled || pending;
  const solutionHint = solution && (draftExpression === solution.expression
    ? `Target reached · +${solution.points} points. Submit now or let the timer lock it in.`
    : `Target reached · +${solution.points} points. Select the target tile or submit.`);

  return (
    <section className={styles.builder} aria-label="Build an expression">
      <div className={styles.tiles} aria-label="Number tiles">
        {tiles.map((tile, index) => tile ? (
          <button key={index} type="button" className={styles.tile} onClick={() => chooseTile(index, tile)}
            disabled={controlsDisabled} aria-pressed={selection?.index === index} data-result={resultIndex === index}
            data-compact={Math.max(String(tile.numerator).length, String(tile.denominator).length) > 3}
            data-target={tile.numerator === target * tile.denominator}
            aria-label={`${formatTargetTile(tile)}, tile ${index + 1}`}>
            {tile.denominator === 1 ? tile.numerator : (
              <span className={styles.fraction}><span>{tile.numerator}</span><span>{tile.denominator}</span></span>
            )}
          </button>
        ) : <span key={index} className={styles.emptyTile} aria-hidden="true" />)}
      </div>
      <div className={styles.operators} aria-label="Operations">
        {operators.map(operator => (
          <button key={operator} type="button" className={styles.operator} disabled={controlsDisabled || !selection || !hasMoves}
            aria-pressed={selection?.operator === operator} aria-label={TARGET_OPERATORS[operator].label}
            onClick={() => chooseOperator(operator)}>
            {TARGET_OPERATORS[operator].symbol}
          </button>
        ))}
      </div>
      <div className={styles.feedback} data-invalid={!!(invalidMove || error)} role="status" aria-atomic="true">
        {equation && <strong>{equation}</strong>}
        <span>{invalidMove || error || (pending ? 'Submitting…' : solutionHint || instruction)}</span>
      </div>
      <div className={styles.actions}>
        <button type="button" className={gameStyles.btnSecondary} onClick={() => restore(moves.length - 1)}
          disabled={controlsDisabled || moves.length === 1}><Undo2 size={18} aria-hidden="true" /> Undo</button>
        <button type="button" className={gameStyles.btnSecondary} onClick={() => restore(1)}
          disabled={controlsDisabled || (moves.length === 1 && !selection)}><RotateCcw size={16} aria-hidden="true" /> Reset</button>
        <button type="button" className={gameStyles.btnPrimary} disabled={controlsDisabled || !solution}
          onClick={() => { if (solution) onSubmit(solution.expression); }}>Submit</button>
      </div>
    </section>
  );
}
