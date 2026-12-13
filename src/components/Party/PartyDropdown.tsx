import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';
import styles from './PartyRoom.module.css';

interface PartyDropdownProps<Value> {
  label: string;
  value: Value;
  options: { value: Value; label: string }[];
  editable: boolean;
  onChange: (value: Value) => void;
}

export default function PartyDropdown<Value extends string | number>({
  label, value, options, editable, onChange,
}: PartyDropdownProps<Value>) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{
    left: number; width: number; maxHeight: number; top?: number; bottom?: number;
  } | null>(null);
  const selected = options.find(option => option.value === value)?.label;

  useEffect(() => {
    if (!position) return;
    const list = menu.current;
    const active = list?.querySelector<HTMLButtonElement>('[aria-selected="true"]');
    active?.focus({ preventScroll: true });
    if (list && active) list.scrollTop = Math.max(0, active.offsetTop - list.clientHeight / 2);
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Node && !trigger.current?.contains(event.target) && !list?.contains(event.target)) {
        setPosition(null);
      }
    };
    const closeOnScroll = (event: Event) => {
      if (!(event.target instanceof Node) || !list?.contains(event.target)) setPosition(null);
    };
    const closeOnResize = () => setPosition(null);
    document.addEventListener('pointerdown', dismiss);
    window.addEventListener('scroll', closeOnScroll, true);
    window.addEventListener('resize', closeOnResize);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      window.removeEventListener('scroll', closeOnScroll, true);
      window.removeEventListener('resize', closeOnResize);
    };
  }, [position]);

  const toggle = () => {
    if (position) { setPosition(null); return; }
    const rect = trigger.current?.getBoundingClientRect();
    if (!rect) return;
    const width = Math.min(Math.max(144, rect.width), document.documentElement.clientWidth - 16);
    const above = rect.top - 14;
    const below = window.innerHeight - rect.bottom - 14;
    const upwards = below < Math.min(224, options.length * 38 + 10) && above > below;
    setPosition({
      left: Math.max(8, Math.min(rect.right - width, document.documentElement.clientWidth - width - 8)),
      width,
      maxHeight: Math.min(224, upwards ? above : below),
      ...(upwards ? { bottom: window.innerHeight - rect.top + 6 } : { top: rect.bottom + 6 }),
    });
  };

  return (
    <div className={styles.setting}>
      <span>{label}</span>
      {editable ? (
        <button ref={trigger} type="button" className={styles.dropdownTrigger} aria-label={`${label}, ${selected}`}
          aria-haspopup="listbox" aria-expanded={!!position} aria-controls={position ? id : undefined} onClick={toggle}>
          {selected} <ChevronDown size={14} aria-hidden="true" />
        </button>
      ) : <span className={styles.settingValue}>{selected}</span>}
      {position && createPortal(
        <div id={id} ref={menu} className={styles.dropdownMenu} style={position}
          role="listbox" aria-label={label}
          onBlur={event => {
            if (!event.currentTarget.contains(event.relatedTarget) && event.relatedTarget !== trigger.current) setPosition(null);
          }}
          onKeyDown={event => {
            if (event.key === 'Escape') {
              event.stopPropagation();
              setPosition(null);
              trigger.current?.focus();
              return;
            }
            const buttons = [...event.currentTarget.querySelectorAll('button')];
            const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
            const keys: Record<string, number> = { ArrowDown: current + 1, ArrowUp: current - 1, Home: 0, End: buttons.length - 1 };
            if (!(event.key in keys)) return;
            event.preventDefault();
            buttons[Math.max(0, Math.min(buttons.length - 1, keys[event.key]))]?.focus();
          }}>
          {options.map(option => (
            <button key={option.value} type="button" role="option" aria-selected={option.value === value}
              onClick={() => {
                onChange(option.value);
                setPosition(null);
                trigger.current?.focus();
              }}>
              {option.label}
              {option.value === value && <Check size={14} aria-hidden="true" />}
            </button>
          ))}
        </div>,
        document.body,
      )}
    </div>
  );
}
