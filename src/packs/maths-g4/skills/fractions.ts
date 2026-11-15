import { gcd, formatHundredths } from '../../../engine/answers';
import { choiceBody, defineSkill, inRange, type MathSkill } from '../helpers';

const DENS = [2, 3, 4, 5, 6, 8, 10, 12];

export const fracequiv = defineSkill({
  id: 'g4.fracequiv',
  name: 'Equivalent fractions',
  grade: 4,
  strand: 'Fractions',
  prerequisites: ['f.unitfrac', 'g4.mulfacts'],
  difficultyLevels: 3,
  inputModes: ['numpad', 'choice'],
  generate(d, rng) {
    const den = rng.pick([2, 3, 4, 5, 6]);
    const num = rng.int(1, den - 1);
    const k = rng.int(2, d === 1 ? 3 : 5);
    if (d === 1) {
      return { prompt: { text: `${num}/${den} = ?/${den * k}. What is the missing top number?`, visual: { kind: 'fractionStrip', num, den } }, answer: { kind: 'int', value: num * k }, inputMode: 'numpad', padMode: 'whole', vars: { num, den, k } };
    }
    if (d === 2) {
      return { prompt: { text: `${num}/${den} = ${num * k}/?. What is the missing bottom number?` }, answer: { kind: 'int', value: den * k }, inputMode: 'numpad', padMode: 'whole', vars: { num, den, k } };
    }
    const right = `${num * k}/${den * k}`;
    const wrong1 = `${num + k}/${den + k}`;
    const wrong2 = `${num * k}/${den + k}`;
    const wrong3 = `${num}/${den * k}`;
    const opts = rng.shuffle([...new Set([right, wrong1, wrong2, wrong3])]).slice(0, 4);
    if (!opts.includes(right)) opts[0] = right;
    return choiceBody(`Which fraction is equal to ${num}/${den}?`, opts, right, { num, den, k });
  },
  explain(item) {
    const { num, den, k } = item.vars as { num: number; den: number; k: number };
    return { steps: [`Multiply the top and the bottom by the same number.`, `${num} × ${k} = ${num * k} and ${den} × ${k} = ${den * k}.`, `So ${num}/${den} = ${num * k}/${den * k}.`] };
  },
  validate: (item) => (Number(item.vars.num) < Number(item.vars.den) ? null : 'not a proper fraction'),
});

export const fraccompare = defineSkill({
  id: 'g4.fraccompare',
  name: 'Compare fractions',
  grade: 4,
  strand: 'Fractions',
  prerequisites: ['g4.fracequiv'],
  difficultyLevels: 3,
  inputModes: ['choice'],
  generate(d, rng) {
    let a: [number, number];
    let b: [number, number];
    if (d === 1) {
      const den = rng.pick(DENS);
      a = [rng.int(1, den - 1), den];
      b = [rng.int(1, den - 1), den];
    } else if (d === 2) {
      const num = rng.int(1, 3);
      a = [num, rng.pick(DENS.filter((x) => x > num))];
      b = [num, rng.pick(DENS.filter((x) => x > num))];
    } else {
      const [small, big] = rng.pick([[2, 4], [3, 6], [5, 10], [4, 8], [2, 6], [3, 12]] as const);
      a = [rng.int(1, small - 1), small];
      b = [rng.int(1, big - 1), big];
      if (rng.chance(0.5)) [a, b] = [b, a];
    }
    const left = a[0] * b[1];
    const right = b[0] * a[1];
    const sign = left < right ? '<' : left > right ? '>' : '=';
    return choiceBody(`Which sign makes this true?  ${a[0]}/${a[1]}  ?  ${b[0]}/${b[1]}`, ['<', '>', '='], sign, { an: a[0], ad: a[1], bn: b[0], bd: b[1] });
  },
  explain(item) {
    const { an, ad, bn, bd } = item.vars as Record<string, number>;
    if (ad === bd) return { steps: ['The bottom numbers are the same, so compare the top numbers.', `${an}/${ad} and ${bn}/${bd}.`] };
    if (an === bn) return { steps: ['The top numbers are the same. A bigger bottom number means smaller pieces.', `${an}/${ad} and ${bn}/${bd}.`] };
    return { steps: ['Make the bottom numbers the same first.', `${an}/${ad} = ${an * bd}/${ad * bd} and ${bn}/${bd} = ${bn * ad}/${bd * ad}.`, 'Now compare the top numbers.'] };
  },
});

export const fracaddsame = defineSkill({
  id: 'g4.fracaddsame',
  name: 'Add and subtract fractions with the same denominator',
  grade: 4,
  strand: 'Fractions',
  prerequisites: ['f.unitfrac'],
  difficultyLevels: 3,
  inputModes: ['numpad'],
  generate(d, rng) {
    const den = rng.pick(DENS.filter((x) => x >= 3));
    if (d === 2) {
      const a = rng.int(2, den);
      const b = rng.int(1, a - 1);
      return { prompt: { text: `${a}/${den} − ${b}/${den} = ?` }, answer: { kind: 'fraction', num: a - b, den }, inputMode: 'numpad', padMode: 'fraction', vars: { a, b, den, op: '-' } };
    }
    const a = rng.int(1, den - 1);
    const b = d === 1 ? rng.int(1, Math.max(1, den - a - 1)) : rng.int(Math.max(1, den - a), den - 1);
    return { prompt: { text: `${a}/${den} + ${b}/${den} = ?${a + b > den ? '  (You can answer with a top number bigger than the bottom.)' : ''}` }, answer: { kind: 'fraction', num: a + b, den }, inputMode: 'numpad', padMode: 'fraction', vars: { a, b, den, op: '+' } };
  },
  explain(item) {
    const { a, b, den, op } = item.vars as { a: number; b: number; den: number; op: string };
    const r = op === '+' ? a + b : a - b;
    return { steps: ['The bottom number stays the same: the pieces are the same size.', `${op === '+' ? 'Add' : 'Subtract'} the top numbers: ${a} ${op === '+' ? '+' : '−'} ${b} = ${r}.`, `The answer is ${r}/${den}. Do not ${op === '+' ? 'add' : 'subtract'} the bottom numbers.`] };
  },
  validate: (item) => (item.answer.kind === 'fraction' && item.answer.num >= 1 ? null : 'empty answer'),
});

export const fracofset = defineSkill({
  id: 'g4.fracofset',
  name: 'Fraction of a set or amount',
  grade: 4,
  strand: 'Fractions',
  prerequisites: ['f.unitfrac', 'g4.divfacts'],
  difficultyLevels: 3,
  inputModes: ['numpad'],
  generate(d, rng) {
    const den = rng.pick(d === 1 ? [2, 3, 4, 5, 6, 8, 10] : [3, 4, 5, 6, 8, 10]);
    const each = rng.int(2, d === 3 ? 12 : 9);
    const total = den * each;
    const num = d === 1 ? 1 : rng.int(2, den - 1);
    return { prompt: { text: `What is ${num}/${den} of ${total}?` }, answer: { kind: 'int', value: num * each }, inputMode: 'numpad', padMode: 'whole', vars: { num, den, total } };
  },
  explain(item) {
    const { num, den, total } = item.vars as Record<string, number>;
    return { steps: [`Split ${total} into ${den} equal groups: ${total} ÷ ${den} = ${total / den}.`, `Take ${num} of those groups: ${num} × ${total / den} = ${(num * total) / den}.`] };
  },
  validate: (item) => (Number(item.vars.total) % Number(item.vars.den) === 0 && Number(item.vars.total) <= 120 ? null : 'not a whole share'),
});

export const dec = defineSkill({
  id: 'g4.dec',
  name: 'Decimals: tenths and hundredths',
  grade: 4,
  strand: 'Decimals',
  prerequisites: ['g4.pv', 'f.unitfrac'],
  difficultyLevels: 3,
  inputModes: ['numpad', 'choice'],
  generate(d, rng) {
    if (d === 1) {
      const whole = rng.int(0, 9);
      const t = rng.int(1, 9);
      return { prompt: { text: `Write ${whole ? `${whole} and ` : ''}${t} tenth${t > 1 ? 's' : ''} as a decimal.` }, answer: { kind: 'decimal', hundredths: whole * 100 + t * 10 }, inputMode: 'numpad', padMode: 'decimal', vars: { whole, t } };
    }
    if (d === 2) {
      const whole = rng.int(0, 9);
      const h = rng.int(1, 99);
      return { prompt: { text: `Write ${whole ? `${whole} and ` : ''}${h} hundredth${h > 1 ? 's' : ''} as a decimal.` }, answer: { kind: 'decimal', hundredths: whole * 100 + h }, inputMode: 'numpad', padMode: 'decimal', vars: { whole, h } };
    }
    const t = rng.int(1, 9);
    const h = rng.int(1, 99);
    const a = t * 10;
    const b = h === a ? h + 1 : h;
    const opts = [formatHundredths(a), formatHundredths(b)];
    const bigger = a > b ? opts[0] : opts[1];
    return choiceBody(`Which decimal is greater?`, opts, bigger, { a, b });
  },
  explain(item) {
    if (item.inputMode === 'choice') return { steps: ['Write both with two decimal places, then compare.', `${formatHundredths(Number(item.vars.a))} = ${(Number(item.vars.a) / 100).toFixed(2)} and ${formatHundredths(Number(item.vars.b))} = ${(Number(item.vars.b) / 100).toFixed(2)}.`] };
    return { steps: ['Tenths go in the first place after the decimal point; hundredths go in the second.', `The answer is ${formatHundredths((item.answer as { hundredths: number }).hundredths)}.`] };
  },
});

export const fracdec = defineSkill({
  id: 'g4.fracdec',
  name: 'Fractions and decimals (tenths, hundredths)',
  grade: 4,
  strand: 'Decimals',
  prerequisites: ['g4.dec', 'g4.fracequiv'],
  difficultyLevels: 3,
  inputModes: ['numpad'],
  generate(d, rng) {
    if (d === 1) {
      const n = rng.int(1, 9);
      return { prompt: { text: `Write ${n}/10 as a decimal.` }, answer: { kind: 'decimal', hundredths: n * 10 }, inputMode: 'numpad', padMode: 'decimal', vars: { n, den: 10 } };
    }
    if (d === 2) {
      const n = rng.int(1, 99);
      return { prompt: { text: `Write ${n}/100 as a decimal.` }, answer: { kind: 'decimal', hundredths: n }, inputMode: 'numpad', padMode: 'decimal', vars: { n, den: 100 } };
    }
    const n = rng.int(1, 9);
    return { prompt: { text: `Write 0.${n} as a fraction.` }, answer: { kind: 'fraction', num: n, den: 10 }, inputMode: 'numpad', padMode: 'fraction', vars: { n, den: 10 } };
  },
  explain(item) {
    const { n, den } = item.vars as Record<string, number>;
    const g = gcd(n, den);
    return { steps: [den === 10 ? 'Tenths: one digit after the decimal point.' : 'Hundredths: two digits after the decimal point.', `${n}/${den} = ${formatHundredths(den === 10 ? n * 10 : n)}${g > 1 ? ` (also ${n / g}/${den / g})` : ''}.`] };
  },
  validate: (item) => (inRange(Number(item.vars.n), 1, 99) ? null : 'n out of range'),
});

export const fractionSkills: MathSkill[] = [fracequiv, fraccompare, fracaddsame, fracofset, dec, fracdec];
