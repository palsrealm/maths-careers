import type { Item, Rng, Skill } from '../../engine/types';
import { checkExact, formatMoneyExact } from '../../engine/answers';

/** A maths skill adds a range validator used by the property tests (10.2). */
export interface MathSkill extends Skill {
  /** Returns a problem description when an item breaks the skill's stated ranges, else null. */
  validate(item: Item): string | null;
}

type Body = ReturnType<Skill['generate']>;

export function defineSkill(
  s: Omit<MathSkill, 'check' | 'validate' | 'generate'> & {
    generate: (difficulty: number, rng: Rng) => Body;
    check?: Skill['check'];
    validate?: MathSkill['validate'];
  },
): MathSkill {
  return { check: checkExact, validate: () => null, ...s };
}

export const fmt = (n: number) => n.toLocaleString('en-CA');
export const money = (c: number) => formatMoneyExact(c);
export const dollars = (c: number) => (c % 100 === 0 ? `$${fmt(c / 100)}` : money(c));

/** Random multiple of `step` in [min, max]. */
export function intStep(rng: Rng, min: number, max: number, step: number): number {
  const lo = Math.ceil(min / step);
  const hi = Math.floor(max / step);
  return rng.int(lo, hi) * step;
}

export function digits(n: number): number[] {
  return String(n).split('').map(Number);
}

export function countCarries(a: number, b: number): number {
  let carry = 0;
  let n = 0;
  while (a > 0 || b > 0) {
    const s = (a % 10) + (b % 10) + carry;
    carry = s >= 10 ? 1 : 0;
    n += carry;
    a = Math.floor(a / 10);
    b = Math.floor(b / 10);
  }
  return n;
}

export function countBorrows(a: number, b: number): number {
  let borrow = 0;
  let n = 0;
  while (a > 0 || b > 0) {
    const d = (a % 10) - borrow - (b % 10);
    borrow = d < 0 ? 1 : 0;
    n += borrow;
    a = Math.floor(a / 10);
    b = Math.floor(b / 10);
  }
  return n;
}

export const inRange = (n: number, lo: number, hi: number) => Number.isInteger(n) && n >= lo && n <= hi;

export function choiceBody(text: string, options: string[], correct: string, vars: Record<string, number | string | undefined> = {}, visual?: Body['prompt']['visual']): Body {
  return { prompt: { text, visual }, answer: { kind: 'choice', index: options.indexOf(correct) }, inputMode: 'choice', choices: options, vars };
}

export function fmtTime(totalMinutes: number): string {
  const h24 = Math.floor(totalMinutes / 60) % 24;
  const m = totalMinutes % 60;
  const suffix = h24 < 12 ? 'a.m.' : 'p.m.';
  const h = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h}:${String(m).padStart(2, '0')} ${suffix}`;
}
