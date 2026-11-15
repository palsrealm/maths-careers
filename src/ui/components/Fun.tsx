import { useMemo, type CSSProperties } from 'react';
import { game } from '../store';

const HUES = ['--c1', '--c2', '--c3', '--c4', '--c5', '--c6'];

/** Colour for a career, by its position in the pack (keeps the pack free of UI concerns). */
export function hueStyle(careerId?: string | null): CSSProperties {
  const i = Math.max(0, game.pack.careers.findIndex((c) => c.id === careerId));
  const v = `var(${HUES[i % HUES.length]})`;
  return { '--hue': v, '--hue-soft': `color-mix(in srgb, ${v} 18%, var(--surface))` } as CSSProperties;
}

export function hueVar(name: string): CSSProperties {
  const v = `var(${name})`;
  return { '--hue': v, '--hue-soft': `color-mix(in srgb, ${v} 18%, var(--surface))` } as CSSProperties;
}

const COLOURS = ['#ff7a59', '#14b8a6', '#3b9eff', '#f25ca2', '#8bc34a', '#ff9f1c', '#6c4cf5', '#ffc83d'];

export function Confetti({ count = 60 }: { count?: number }) {
  const bits = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        left: Math.random() * 100,
        delay: Math.random() * 0.6,
        dur: 1.8 + Math.random() * 1.6,
        colour: COLOURS[i % COLOURS.length],
        round: Math.random() < 0.3,
      })),
    [count],
  );
  return (
    <div className="confetti" aria-hidden>
      {bits.map((b, i) => (
        <i
          key={i}
          style={{
            left: `${b.left}%`,
            background: b.colour,
            animationDuration: `${b.dur}s`,
            animationDelay: `${b.delay}s`,
            borderRadius: b.round ? '50%' : undefined,
            width: b.round ? 12 : undefined,
            height: b.round ? 12 : undefined,
          }}
        />
      ))}
    </div>
  );
}
