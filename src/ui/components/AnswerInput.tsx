import { useCallback, useEffect, useState } from 'react';
import type { Item, Response } from '../../engine/types';
import { Emoji } from '../components/Emoji';

interface Props {
  item: Item;
  disabled?: boolean;
  onSubmit(r: Response): void;
}

/** On-screen answer input. Never opens the OS keyboard; physical keys also work on desktop. */
export function AnswerInput({ item, disabled, onSubmit }: Props) {
  if (item.inputMode === 'choice') return <Choices item={item} disabled={disabled} onSubmit={onSubmit} />;
  return <Pad item={item} disabled={disabled} onSubmit={onSubmit} />;
}

function Choices({ item, disabled, onSubmit }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const n = Number(e.key);
      if (!disabled && n >= 1 && n <= (item.choices?.length ?? 0)) onSubmit({ kind: 'choice', index: n - 1 });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [item, disabled, onSubmit]);
  return (
    <div className="choices">
      {item.choices!.map((c, i) => (
        <button key={i} className="btn" disabled={disabled} onClick={() => onSubmit({ kind: 'choice', index: i })} data-testid={`choice-${i}`}>
          {c}
        </button>
      ))}
    </div>
  );
}

type Fields = [string, string];

function Pad({ item, disabled, onSubmit }: Props) {
  const two = item.inputMode === 'quotientRemainder' || item.padMode === 'fraction';
  const [fields, setFields] = useState<Fields>(['', '']);
  const [active, setActive] = useState(0);
  useEffect(() => {
    setFields(['', '']);
    setActive(0);
  }, [item]);

  const allowDot = item.padMode === 'decimal' || item.padMode === 'money';

  const press = useCallback(
    (k: string) => {
      if (disabled) return;
      setFields((f) => {
        const next: Fields = [...f] as Fields;
        const cur = next[active];
        if (k === 'back') next[active] = cur.slice(0, -1);
        else if (k === '.') {
          if (allowDot && !cur.includes('.')) next[active] = (cur || '0') + '.';
        } else if (/^\d$/.test(k)) {
          const dot = cur.indexOf('.');
          if (dot >= 0 && cur.length - dot > 2) return f;
          if (cur.replace('.', '').length >= 7) return f;
          next[active] = cur === '0' ? k : cur + k;
        }
        return next;
      });
    },
    [active, allowDot, disabled],
  );

  const build = useCallback((): Response | null => {
    const [a, b] = fields;
    if (item.inputMode === 'quotientRemainder') {
      if (a === '') return null;
      return { kind: 'quotientRemainder', q: Number(a), r: Number(b || '0') };
    }
    if (item.padMode === 'fraction') {
      if (a === '') return null;
      if (b === '') return { kind: 'int', value: Number(a) };
      return { kind: 'fraction', num: Number(a), den: Number(b) };
    }
    if (a === '' || a === '.') return null;
    if (item.padMode === 'money') return { kind: 'money', cents: Math.round(Number(a) * 100) };
    if (a.includes('.')) return { kind: 'decimal', hundredths: Math.round(Number(a) * 100) };
    return { kind: 'int', value: Number(a) };
  }, [fields, item]);

  const submit = useCallback(() => {
    const r = build();
    if (r && !disabled) onSubmit(r);
  }, [build, disabled, onSubmit]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === '.' || e.key === ',') press('.');
      else if (e.key === 'Backspace') press('back');
      else if (e.key === 'Enter') submit();
      else if (two && (e.key === '/' || e.key.toLowerCase() === 'r' || e.key === 'Tab' || e.key === ' ')) {
        e.preventDefault();
        setActive((x) => 1 - x);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [press, submit, two]);

  const field = (i: number, ph: string) => (
    <span className={`field ${active === i ? 'active' : ''}`} onClick={() => setActive(i)} data-testid={`field-${i}`}>
      {fields[i] || <span className="placeholder">{ph}</span>}
    </span>
  );

  return (
    <div className="stack">
      <div className="answer-box" aria-live="polite">
        {item.inputMode === 'quotientRemainder' ? (
          <>
            {field(0, 'answer')}
            <span>R</span>
            {field(1, '0')}
          </>
        ) : item.padMode === 'fraction' ? (
          <span className="frac">
            {field(0, 'top')}
            <span className="bar" />
            {field(1, 'bottom')}
          </span>
        ) : (
          <>
            {item.padMode === 'money' && <span>$</span>}
            {field(0, 'type your answer')}
          </>
        )}
      </div>
      <div className="pad">
        {['7', '8', '9', 'back', '4', '5', '6', allowDot ? '.' : '', '1', '2', '3', two ? 'switch' : '', '0'].map((k, i) =>
          k === '' ? (
            <span key={i} />
          ) : k === 'back' ? (
            <button key={i} className="btn key-fn" onClick={() => press('back')} aria-label="Backspace" disabled={disabled}>⌫</button>
          ) : k === 'switch' ? (
            <button key={i} className="btn key-fn" onClick={() => setActive((x) => 1 - x)} disabled={disabled} aria-label="Next box">
              {item.inputMode === 'quotientRemainder' ? 'R' : '⇅'}
            </button>
          ) : (
            <button key={i} className={`btn ${k === '0' ? 'wide' : ''}`} onClick={() => press(k)} disabled={disabled} data-testid={`key-${k}`}>{k}</button>
          ),
        )}
        <button className="btn good wide" onClick={submit} disabled={disabled || !build()} data-testid="submit"><Emoji e="✔" /> Submit</button>
      </div>
    </div>
  );
}
