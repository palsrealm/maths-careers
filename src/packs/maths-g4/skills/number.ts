import { choiceBody, countBorrows, countCarries, defineSkill, digits, fmt, inRange, type MathSkill } from '../helpers';

const PLACE = ['thousands', 'hundreds', 'tens', 'ones'];
const PLACE_VALUE = [1000, 100, 10, 1];

export const pv = defineSkill({
  id: 'g4.pv',
  name: 'Place value to 10,000',
  grade: 4,
  strand: 'Number',
  prerequisites: ['f.pv1000'],
  difficultyLevels: 3,
  inputModes: ['numpad'],
  generate(d, rng) {
    const n = rng.int(1000, 9999);
    const ds = digits(n);
    if (d === 1) {
      let pos = rng.int(0, 3);
      while (ds[pos] === 0) pos = (pos + 1) % 4;
      const value = ds[pos] * PLACE_VALUE[pos];
      return { prompt: { text: `What is the value of the digit ${ds[pos]} in ${fmt(n)}?` }, answer: { kind: 'int', value }, inputMode: 'numpad', padMode: 'whole', vars: { n, digit: ds[pos], place: PLACE[pos] } };
    }
    if (d === 2) {
      const parts = ds.map((x, i) => `${x} ${PLACE[i]}`).join(', ');
      return { prompt: { text: `Write the number with ${parts}.` }, answer: { kind: 'int', value: n }, inputMode: 'numpad', padMode: 'whole', vars: { n } };
    }
    const pos = rng.int(1, 2);
    const terms = ds.map((x, i) => x * PLACE_VALUE[i]);
    const shown = terms.map((t, i) => (i === pos ? '___' : fmt(t))).filter((t, i) => t !== '0' || i === pos);
    return { prompt: { text: `${shown.join(' + ')} = ${fmt(n)}. What number goes in the blank?` }, answer: { kind: 'int', value: terms[pos] }, inputMode: 'numpad', padMode: 'whole', vars: { n } };
  },
  explain(item) {
    const n = Number(item.vars.n);
    const ds = digits(n);
    return { steps: [`${fmt(n)} = ${ds.map((x, i) => `${x} ${PLACE[i]}`).join(' + ')}.`, `So ${ds.map((x, i) => fmt(x * PLACE_VALUE[i])).join(' + ')} = ${fmt(n)}.`] };
  },
  validate: (item) => (inRange(Number(item.vars.n), 1000, 9999) ? null : 'n out of range'),
});

export const compare = defineSkill({
  id: 'g4.compare',
  name: 'Compare and order numbers to 10,000',
  grade: 4,
  strand: 'Number',
  prerequisites: ['g4.pv'],
  difficultyLevels: 3,
  inputModes: ['choice'],
  generate(d, rng) {
    const a = rng.int(1000, 9999);
    if (d === 1) {
      let b = rng.chance(0.15) ? a : rng.int(1000, 9999);
      if (rng.chance(0.5) && b !== a) {
        // Same leading digits, so the child must look past the first place.
        const ds = digits(a);
        ds[rng.int(2, 3)] = rng.int(0, 9);
        b = Number(ds.join(''));
      }
      const sign = a < b ? '<' : a > b ? '>' : '=';
      return choiceBody(`Which sign makes this true?  ${fmt(a)}  ?  ${fmt(b)}`, ['<', '>', '='], sign, { a, b });
    }
    const set = new Set<number>([a]);
    while (set.size < 3) {
      const ds = digits(a);
      ds[rng.int(1, 3)] = rng.int(0, 9);
      set.add(Number(ds.join('')));
    }
    const nums = rng.shuffle([...set]);
    const sorted = [...nums].sort((x, y) => x - y);
    if (d === 2) return choiceBody('Which number is the greatest?', nums.map(fmt), fmt(sorted[2]), { a: sorted[2], b: sorted[0] });
    return choiceBody('Put these in order from least to greatest. Which one is in the middle?', nums.map(fmt), fmt(sorted[1]), { a: sorted[1], b: sorted[0] });
  },
  explain(item) {
    return { steps: ['Compare the thousands first, then the hundreds, then the tens, then the ones.', `The answer is ${item.choices![(item.answer as { index: number }).index]}.`] };
  },
});

export const round = defineSkill({
  id: 'g4.round',
  name: 'Round to the nearest 10, 100 or 1,000',
  grade: 4,
  strand: 'Number',
  prerequisites: ['g4.pv'],
  difficultyLevels: 3,
  inputModes: ['numpad'],
  generate(d, rng) {
    const to = [10, 100, 1000][d - 1];
    const n = rng.int(d === 1 ? 100 : 1000, 9999);
    const value = Math.round(n / to) * to;
    return { prompt: { text: `Round ${fmt(n)} to the nearest ${fmt(to)}.` }, answer: { kind: 'int', value }, inputMode: 'numpad', padMode: 'whole', vars: { n, to } };
  },
  explain(item) {
    const n = Number(item.vars.n);
    const to = Number(item.vars.to);
    const down = Math.floor(n / to) * to;
    return { steps: [`${fmt(n)} is between ${fmt(down)} and ${fmt(down + to)}.`, `Look at the next digit: 5 or more rounds up, 4 or less rounds down.`, `${fmt(n)} rounds to ${fmt(Math.round(n / to) * to)}.`] };
  },
  validate: (item) => (inRange(Number(item.vars.n), 100, 9999) ? null : 'n out of range'),
});

export const add4 = defineSkill({
  id: 'g4.add4',
  name: 'Add 4-digit numbers with regrouping',
  grade: 4,
  strand: 'Number',
  prerequisites: ['g4.pv', 'f.addsub3'],
  difficultyLevels: 3,
  inputModes: ['numpad'],
  generate(d, rng) {
    let a = 0;
    let b = 0;
    for (let i = 0; i < 100; i++) {
      a = rng.int(1000, 8999);
      b = d === 1 ? rng.int(100, 999) : rng.int(1000, 9999 - a);
      const c = countCarries(a, b);
      if (a + b <= 9999 && b > 0 && (d === 1 ? c === 1 : d === 2 ? c >= 1 && c <= 2 : c >= 2)) break;
    }
    return { prompt: { text: `${fmt(a)} + ${fmt(b)} = ?` }, answer: { kind: 'int', value: a + b }, inputMode: 'numpad', padMode: 'whole', vars: { a, b } };
  },
  explain(item) {
    const a = Number(item.vars.a);
    const b = Number(item.vars.b);
    return { steps: ['Line up the ones, tens, hundreds and thousands.', 'Add each column from the right. If a column makes 10 or more, carry 1 to the next column.', `${fmt(a)} + ${fmt(b)} = ${fmt(a + b)}.`] };
  },
  validate: (item) => (Number(item.vars.a) + Number(item.vars.b) <= 9999 ? null : 'sum over 9,999'),
});

export const sub4 = defineSkill({
  id: 'g4.sub4',
  name: 'Subtract 4-digit numbers with regrouping',
  grade: 4,
  strand: 'Number',
  prerequisites: ['g4.pv', 'f.addsub3'],
  difficultyLevels: 3,
  inputModes: ['numpad'],
  generate(d, rng) {
    let a = 0;
    let b = 0;
    for (let i = 0; i < 200; i++) {
      a = d === 3 ? rng.pick([2000, 3005, 4000, 5002, 6030, 7000, 8004, 9000]) + rng.int(0, 9) * (rng.chance(0.5) ? 0 : 1) : rng.int(1000, 9999);
      b = d === 1 ? rng.int(100, 999) : rng.int(1000, a - 1);
      const borrows = countBorrows(a, b);
      if (b < a && (d === 1 ? borrows === 1 : d === 2 ? borrows >= 1 && borrows <= 2 : borrows >= 2)) break;
    }
    return { prompt: { text: `${fmt(a)} − ${fmt(b)} = ?` }, answer: { kind: 'int', value: a - b }, inputMode: 'numpad', padMode: 'whole', vars: { a, b } };
  },
  explain(item) {
    const a = Number(item.vars.a);
    const b = Number(item.vars.b);
    return { steps: ['Line up the columns and subtract from the right.', 'If the top digit is smaller, regroup: borrow 1 from the next column (it becomes 10 in this one).', `${fmt(a)} − ${fmt(b)} = ${fmt(a - b)}. Check: ${fmt(a - b)} + ${fmt(b)} = ${fmt(a)}.`] };
  },
  validate: (item) => (Number(item.vars.a) > Number(item.vars.b) && Number(item.vars.a) <= 9999 ? null : 'bad operands'),
});

function factPair(d: number, rng: { int(a: number, b: number): number; pick<T>(a: readonly T[]): T }) {
  if (d === 1) return [rng.pick([2, 3, 4, 5, 10]), rng.int(1, 10)];
  if (d === 2) return [rng.int(2, 7), rng.int(2, 9)];
  return [rng.int(6, 10), rng.int(6, 10)];
}

export const mulfacts = defineSkill({
  id: 'g4.mulfacts',
  name: 'Multiplication facts to 10 × 10',
  grade: 4,
  strand: 'Number',
  prerequisites: ['f.groups', 'f.mul2510', 'f.skip'],
  difficultyLevels: 3,
  fluencyThresholdMs: 5000,
  inputModes: ['numpad'],
  generate(d, rng) {
    let [a, b] = factPair(d, rng);
    if (rng.chance(0.5)) [a, b] = [b, a];
    return { prompt: { text: `${a} × ${b} = ?` }, answer: { kind: 'int', value: a * b }, inputMode: 'numpad', padMode: 'whole', vars: { a, b } };
  },
  explain(item) {
    const a = Number(item.vars.a);
    const b = Number(item.vars.b);
    return { steps: [`${a} × ${b} means ${a} groups of ${b}.`, `Skip count by ${b}: ${Array.from({ length: Math.min(a, 10) }, (_, i) => (i + 1) * b).join(', ')}.`, `${a} × ${b} = ${a * b}.`] };
  },
  validate: (item) => (inRange(Number(item.vars.a), 1, 10) && inRange(Number(item.vars.b), 1, 10) ? null : 'factor out of range'),
});

export const divfacts = defineSkill({
  id: 'g4.divfacts',
  name: 'Division facts to 100 ÷ 10',
  grade: 4,
  strand: 'Number',
  prerequisites: ['g4.mulfacts'],
  difficultyLevels: 3,
  fluencyThresholdMs: 5000,
  inputModes: ['numpad'],
  generate(d, rng) {
    const [a, b] = factPair(d, rng);
    return { prompt: { text: `${a * b} ÷ ${a} = ?` }, answer: { kind: 'int', value: b }, inputMode: 'numpad', padMode: 'whole', vars: { a, b, n: a * b } };
  },
  explain(item) {
    const a = Number(item.vars.a);
    const b = Number(item.vars.b);
    return { steps: [`Think: ${a} × what = ${a * b}?`, `${a} × ${b} = ${a * b}, so ${a * b} ÷ ${a} = ${b}.`] };
  },
  validate: (item) => (Number(item.vars.n) <= 100 ? null : 'dividend over 100'),
});

export const mul2x1 = defineSkill({
  id: 'g4.mul2x1',
  name: 'Multiply 2-digit by 1-digit',
  grade: 4,
  strand: 'Number',
  prerequisites: ['g4.mulfacts', 'g4.pv'],
  difficultyLevels: 3,
  inputModes: ['numpad'],
  generate(d, rng) {
    let a = 0;
    let b = 0;
    for (let i = 0; i < 100; i++) {
      a = rng.int(11, 99);
      b = rng.int(2, 9);
      const carry = (a % 10) * b >= 10;
      if (d === 1 ? !carry && (Math.floor(a / 10) * b) < 10 : d === 2 ? carry && a < 50 : carry) break;
    }
    return { prompt: { text: `${a} × ${b} = ?` }, answer: { kind: 'int', value: a * b }, inputMode: 'numpad', padMode: 'whole', vars: { a, b } };
  },
  explain(item) {
    const a = Number(item.vars.a);
    const b = Number(item.vars.b);
    const t = Math.floor(a / 10) * 10;
    const o = a % 10;
    return { steps: [`Split ${a} into ${t} + ${o}.`, `${t} × ${b} = ${t * b} and ${o} × ${b} = ${o * b}.`, `${t * b} + ${o * b} = ${a * b}.`] };
  },
  validate: (item) => (inRange(Number(item.vars.a), 10, 99) && inRange(Number(item.vars.b), 2, 9) ? null : 'operand out of range'),
});

export const div2x1 = defineSkill({
  id: 'g4.div2x1',
  name: 'Divide 2-digit by 1-digit with remainder',
  grade: 4,
  strand: 'Number',
  prerequisites: ['g4.divfacts', 'f.sub2'],
  difficultyLevels: 3,
  inputModes: ['quotientRemainder'],
  generate(d, rng) {
    let n = 0;
    let b = 0;
    for (let i = 0; i < 200; i++) {
      b = rng.int(2, 9);
      n = rng.int(10, 99);
      const r = n % b;
      if (d === 1 ? r === 0 && n / b >= 10 : d === 2 ? r > 0 && n / b < 10 : r > 0 && n / b >= 10) break;
    }
    return {
      prompt: { text: `${n} ÷ ${b} = ?  (Type the answer and the remainder. Type 0 if there is no remainder.)` },
      answer: { kind: 'quotientRemainder', q: Math.floor(n / b), r: n % b },
      inputMode: 'quotientRemainder',
      vars: { n, b },
    };
  },
  explain(item) {
    const n = Number(item.vars.n);
    const b = Number(item.vars.b);
    const q = Math.floor(n / b);
    return { steps: [`How many groups of ${b} fit in ${n}?`, `${b} × ${q} = ${b * q}, and ${b} × ${q + 1} = ${b * (q + 1)} is too big.`, `${n} − ${b * q} = ${n % b} left over, so the answer is ${q} R ${n % b}.`] };
  },
  validate: (item) => (inRange(Number(item.vars.n), 10, 99) ? null : 'dividend out of range'),
});

export const numberSkills: MathSkill[] = [pv, compare, round, add4, sub4, mulfacts, divfacts, mul2x1, div2x1];
