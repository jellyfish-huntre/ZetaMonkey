import styles from './Game.module.css';

const numericKeys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '-', '0', 'backspace'];
const keyLabels: Record<string, string> = { backspace: 'Delete last character', '-': 'Toggle negative' };
const keySymbols: Record<string, string> = { backspace: '⌫', '-': '−' };

interface MobileKeypadProps {
  onKey: (key: string) => void;
  onSkip?: () => void;
  inline?: boolean;
}

export default function MobileKeypad({ onKey, onSkip, inline = false }: MobileKeypadProps) {
  return (
    <div className={`${styles.mobileNumpad} ${inline ? styles.inlineNumpad : ''}`}
      aria-label="Number pad">
      {numericKeys.map(key => (
        <button
          type="button"
          key={key}
          className={`${styles.numpadKey} ${key === 'backspace' ? styles.numpadUtility : ''}`}
          onPointerDown={event => event.preventDefault()}
          onClick={() => onKey(key)}
          aria-label={keyLabels[key] ?? key}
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
