import styles from './Game.module.css';

const numericKeys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '-', '0', 'backspace'];
const expressionKeys = ['1', '2', '3', '+', '4', '5', '6', '-', '7', '8', '9', '*', '(', '0', ')', '/', 'backspace'];
const keyLabels: Record<string, string> = {
  backspace: 'Delete last character',
  '+': 'Plus',
  '-': 'Minus',
  '*': 'Multiply',
  '/': 'Divide',
  '(': 'Open parenthesis',
  ')': 'Close parenthesis',
};
const keySymbols: Record<string, string> = { backspace: '⌫', '-': '−', '*': '×', '/': '÷' };

interface MobileKeypadProps {
  onKey: (key: string) => void;
  onSkip?: () => void;
  expression?: boolean;
  inline?: boolean;
}

export default function MobileKeypad({ onKey, onSkip, expression = false, inline = false }: MobileKeypadProps) {
  return (
    <div className={`${styles.mobileNumpad} ${inline ? styles.inlineNumpad : ''}`}
      data-expression={expression} aria-label={expression ? 'Expression keypad' : 'Number pad'}>
      {(expression ? expressionKeys : numericKeys).map(key => (
        <button
          type="button"
          key={key}
          className={`${styles.numpadKey} ${key === 'backspace' ? styles.numpadUtility : ''}`}
          onPointerDown={event => event.preventDefault()}
          onClick={() => onKey(key)}
          aria-label={!expression && key === '-' ? 'Toggle negative' : keyLabels[key] ?? key}
        >
          {keySymbols[key] ?? key}
        </button>
      ))}
      {onSkip && (
        <button type="button" className={styles.mobileSkip} onClick={onSkip}>
          Skip question
        </button>
      )}
    </div>
  );
}
