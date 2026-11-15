import type { AnswerSpec, Item, Response } from './types';

export function gcd(a: number, b: number): number {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
}

/** Default exact checker shared by most skills. Equivalent fractions pass unless simplestForm. */
export function checkExact(item: Item, response: Response): boolean {
  const a = item.answer;
  const r = response;
  switch (a.kind) {
    case 'int':
      return (r.kind === 'int' && r.value === a.value) || (r.kind === 'decimal' && r.hundredths === a.value * 100);
    case 'decimal':
      return (r.kind === 'decimal' && r.hundredths === a.hundredths) || (r.kind === 'int' && r.value * 100 === a.hundredths);
    case 'money':
      return (r.kind === 'money' && r.cents === a.cents) || (r.kind === 'decimal' && r.hundredths === a.cents) || (r.kind === 'int' && r.value * 100 === a.cents);
    case 'choice':
      return r.kind === 'choice' && r.index === a.index;
    case 'quotientRemainder':
      return r.kind === 'quotientRemainder' && r.q === a.q && r.r === a.r;
    case 'fraction': {
      if (r.kind === 'int') return a.num === r.value * a.den;
      if (r.kind !== 'fraction' || r.den === 0) return false;
      if (item.simplestForm) {
        const g = gcd(a.num, a.den);
        return r.num === a.num / g && r.den === a.den / g;
      }
      return r.num * a.den === a.num * r.den;
    }
  }
}

export function formatMoney(cents: number): string {
  const neg = cents < 0;
  const c = Math.abs(cents);
  const dollars = Math.floor(c / 100);
  const rem = c % 100;
  const d = dollars.toLocaleString('en-CA');
  return `${neg ? '-' : ''}$${d}${rem ? '.' + String(rem).padStart(2, '0') : ''}`;
}

export function formatMoneyExact(cents: number): string {
  const c = Math.abs(cents);
  return `${cents < 0 ? '-' : ''}$${Math.floor(c / 100).toLocaleString('en-CA')}.${String(c % 100).padStart(2, '0')}`;
}

export function formatHundredths(h: number): string {
  const whole = Math.floor(h / 100);
  const rem = h % 100;
  if (rem === 0) return String(whole);
  if (rem % 10 === 0) return `${whole}.${rem / 10}`;
  return `${whole}.${String(rem).padStart(2, '0')}`;
}

export function formatAnswer(a: AnswerSpec, choices?: string[]): string {
  switch (a.kind) {
    case 'int':
      return a.value.toLocaleString('en-CA');
    case 'decimal':
      return formatHundredths(a.hundredths);
    case 'money':
      return formatMoneyExact(a.cents);
    case 'fraction':
      return `${a.num}/${a.den}`;
    case 'choice':
      return choices?.[a.index] ?? `option ${a.index + 1}`;
    case 'quotientRemainder':
      return a.r ? `${a.q} R ${a.r}` : `${a.q}`;
  }
}
