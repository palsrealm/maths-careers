// Grades 1–3: hidden gap-repair skills. Never labelled with a grade in the game.
import { choiceBody, countCarries, countBorrows, defineSkill, fmt, money, type MathSkill } from '../helpers';

const whole = (text: string, value: number, vars: Record<string, number | string | undefined> = {}) => ({
  prompt: { text },
  answer: { kind: 'int' as const, value },
  inputMode: 'numpad' as const,
  padMode: 'whole' as const,
  vars,
});

export const add20 = defineSkill({
  id: 'f.add20', name: 'Addition facts to 20', grade: 2, strand: 'Number', prerequisites: [], difficultyLevels: 2, fluencyThresholdMs: 4000, inputModes: ['numpad'],
  generate(d, rng) { const a = rng.int(d === 1 ? 1 : 5, 10); const b = rng.int(d === 1 ? 1 : 4, 10); return whole(`${a} + ${b} = ?`, a + b, { a, b }); },
  explain: (i) => ({ steps: [`Make a ten: ${i.vars.a} + ${i.vars.b} = ${Number(i.vars.a) + Number(i.vars.b)}.`] }),
});

export const sub20 = defineSkill({
  id: 'f.sub20', name: 'Subtraction facts to 20', grade: 2, strand: 'Number', prerequisites: [], difficultyLevels: 2, fluencyThresholdMs: 4000, inputModes: ['numpad'],
  generate(d, rng) { const b = rng.int(1, 9); const a = b + rng.int(d === 1 ? 1 : 3, d === 1 ? 9 : 11); return whole(`${a} − ${b} = ?`, a - b, { a, b }); },
  explain: (i) => ({ steps: [`Think addition: ${i.vars.b} + ? = ${i.vars.a}.`, `The answer is ${Number(i.vars.a) - Number(i.vars.b)}.`] }),
});

export const skip = defineSkill({
  id: 'f.skip', name: 'Skip counting by 2, 5 and 10', grade: 2, strand: 'Number', prerequisites: [], difficultyLevels: 2, inputModes: ['numpad'],
  generate(d, rng) { const k = rng.pick([2, 5, 10]); const start = k * rng.int(d === 1 ? 0 : 5, d === 1 ? 5 : 15); const seq = [0, 1, 2].map((i) => start + i * k); return whole(`Count by ${k}s: ${seq.join(', ')}, ?`, start + 3 * k, { k }); },
  explain: (i) => ({ steps: [`Add ${i.vars.k} each time.`] }),
});

export const pv1000 = defineSkill({
  id: 'f.pv1000', name: 'Place value to 1,000', grade: 3, strand: 'Number', prerequisites: [], difficultyLevels: 2, inputModes: ['numpad'],
  generate(d, rng) {
    const n = rng.int(100, 999);
    if (d === 1) return whole(`How many tens are in the tens place of ${n}?`, Math.floor(n / 10) % 10, { n });
    return whole(`Write the number: ${Math.floor(n / 100)} hundreds, ${Math.floor(n / 10) % 10} tens, ${n % 10} ones.`, n, { n });
  },
  explain: (i) => ({ steps: [`${i.vars.n} = ${Math.floor(Number(i.vars.n) / 100)} hundreds + ${Math.floor(Number(i.vars.n) / 10) % 10} tens + ${Number(i.vars.n) % 10} ones.`] }),
});

export const add2 = defineSkill({
  id: 'f.add2', name: '2-digit addition with regrouping', grade: 2, strand: 'Number', prerequisites: ['f.add20'], difficultyLevels: 2, inputModes: ['numpad'],
  generate(_d, rng) { let a = 0, b = 0; for (let i = 0; i < 50; i++) { a = rng.int(15, 79); b = rng.int(15, 99 - a); if (countCarries(a, b) >= 1) break; } return whole(`${a} + ${b} = ?`, a + b, { a, b }); },
  explain: (i) => ({ steps: ['Add the ones first; if they make 10 or more, carry 1 ten.', `${i.vars.a} + ${i.vars.b} = ${Number(i.vars.a) + Number(i.vars.b)}.`] }),
});

export const sub2 = defineSkill({
  id: 'f.sub2', name: '2-digit subtraction with regrouping', grade: 2, strand: 'Number', prerequisites: ['f.sub20'], difficultyLevels: 2, inputModes: ['numpad'],
  generate(_d, rng) { let a = 0, b = 0; for (let i = 0; i < 50; i++) { a = rng.int(30, 99); b = rng.int(11, a - 1); if (countBorrows(a, b) >= 1) break; } return whole(`${a} − ${b} = ?`, a - b, { a, b }); },
  explain: (i) => ({ steps: ['If the top ones digit is smaller, regroup 1 ten as 10 ones.', `${i.vars.a} − ${i.vars.b} = ${Number(i.vars.a) - Number(i.vars.b)}.`] }),
});

export const addsub3 = defineSkill({
  id: 'f.addsub3', name: '3-digit addition and subtraction', grade: 3, strand: 'Number', prerequisites: ['f.add2', 'f.sub2', 'f.pv1000'], difficultyLevels: 2, inputModes: ['numpad'],
  generate(_d, rng) {
    if (rng.chance(0.5)) { const a = rng.int(100, 600); const b = rng.int(100, 399); return whole(`${a} + ${b} = ?`, a + b, { a, b, op: '+' }); }
    const a = rng.int(300, 999); const b = rng.int(100, a - 1); return whole(`${a} − ${b} = ?`, a - b, { a, b, op: '-' });
  },
  explain: (i) => ({ steps: ['Line up hundreds, tens and ones; work from the right.', `The answer is ${fmt((i.answer as { value: number }).value)}.`] }),
});

export const groups = defineSkill({
  id: 'f.groups', name: 'Multiplication as equal groups', grade: 3, strand: 'Number', prerequisites: [], difficultyLevels: 2, inputModes: ['numpad'],
  generate(_d, rng) { const g = rng.int(2, 6); const e = rng.int(2, 6); return whole(`There are ${g} boxes with ${e} muffins in each box. How many muffins?`, g * e, { g, e }); },
  explain: (i) => ({ steps: [`${i.vars.g} groups of ${i.vars.e}: ${Array(Number(i.vars.g)).fill(i.vars.e).join(' + ')} = ${Number(i.vars.g) * Number(i.vars.e)}.`] }),
});

export const mul2510 = defineSkill({
  id: 'f.mul2510', name: 'Multiplication facts for 2, 5 and 10', grade: 3, strand: 'Number', prerequisites: ['f.skip', 'f.groups'], difficultyLevels: 2, fluencyThresholdMs: 5000, inputModes: ['numpad'],
  generate(_d, rng) { const a = rng.pick([2, 5, 10]); const b = rng.int(1, 10); return whole(`${a} × ${b} = ?`, a * b, { a, b }); },
  explain: (i) => ({ steps: [`Count by ${i.vars.a}s, ${i.vars.b} times: ${Number(i.vars.a) * Number(i.vars.b)}.`] }),
});

export const halves = defineSkill({
  id: 'f.halves', name: 'Halves and quarters of shapes', grade: 2, strand: 'Fractions', prerequisites: [], difficultyLevels: 2, inputModes: ['choice'],
  generate(_d, rng) {
    const parts = rng.pick([2, 4]);
    const opts = ['a half', 'a quarter', 'a third'];
    return choiceBody(`A pizza is cut into ${parts} equal parts. What is each part called?`, opts, parts === 2 ? 'a half' : 'a quarter', { parts }, { kind: 'fractionStrip', num: 1, den: parts });
  },
  explain: (i) => ({ steps: [Number(i.vars.parts) === 2 ? '2 equal parts: each is a half.' : '4 equal parts: each is a quarter.'] }),
});

export const unitfrac = defineSkill({
  id: 'f.unitfrac', name: 'Unit fractions', grade: 3, strand: 'Fractions', prerequisites: ['f.halves'], difficultyLevels: 2, inputModes: ['numpad'],
  generate(_d, rng) { const den = rng.int(2, 10); return { prompt: { text: `A strip is cut into ${den} equal parts. One part is shaded. What fraction is shaded?`, visual: { kind: 'fractionStrip', num: 1, den } }, answer: { kind: 'fraction', num: 1, den }, inputMode: 'numpad', padMode: 'fraction', vars: { den } }; },
  explain: (i) => ({ steps: [`1 part out of ${i.vars.den} equal parts is 1/${i.vars.den}.`] }),
});

const COINS = [
  { name: 'toonie', cents: 200 },
  { name: 'loonie', cents: 100 },
  { name: 'quarter', cents: 25 },
  { name: 'dime', cents: 10 },
  { name: 'nickel', cents: 5 },
];

export const coins = defineSkill({
  id: 'f.coins', name: 'Counting coins and bills', grade: 2, strand: 'Money', prerequisites: [], difficultyLevels: 2, inputModes: ['numpad'],
  generate(d, rng) {
    const picks = rng.shuffle(COINS).slice(0, d === 1 ? 2 : 3).map((c) => ({ ...c, n: rng.int(1, 4) }));
    const bill = d === 2 && rng.chance(0.5) ? rng.pick([500, 1000]) : 0;
    const total = picks.reduce((s, c) => s + c.n * c.cents, 0) + bill;
    const text = `${bill ? `A ${money(bill).replace('.00', '')} bill, ` : ''}${picks.map((c) => `${c.n} ${c.name}${c.n > 1 ? 's' : ''}`).join(', ')}. How much money is that?`;
    return { prompt: { text }, answer: { kind: 'money', cents: total }, inputMode: 'numpad', padMode: 'money', vars: { total }, cash: true };
  },
  explain: (i) => ({ steps: ['Count the biggest coins first, then add the smaller ones.', `Total: ${money(Number(i.vars.total))}.`] }),
});

export const clock = defineSkill({
  id: 'f.clock', name: 'Telling time to the minute', grade: 3, strand: 'Measurement', prerequisites: [], difficultyLevels: 2, inputModes: ['choice'],
  generate(_d, rng) {
    const h = rng.int(1, 12);
    const m = rng.int(0, 59);
    const f = (hh: number, mm: number) => `${hh}:${String(mm).padStart(2, '0')}`;
    const right = f(h, m);
    const opts = rng.shuffle([...new Set([right, f((h % 12) + 1, m), f(h, (m + 5) % 60), f(Math.max(1, (m / 5) | 0) % 12 || 12, h * 5 % 60)])]).slice(0, 3);
    if (!opts.includes(right)) opts[0] = right;
    return choiceBody('What time does the clock show?', opts, right, { h, m }, { kind: 'clock', hours: h, minutes: m });
  },
  explain: (i) => ({ steps: ['The short hand shows the hour; the long hand shows the minutes.', `It is ${i.vars.h}:${String(i.vars.m).padStart(2, '0')}.`] }),
});

export const measure = defineSkill({
  id: 'f.measure', name: 'Measuring length in centimetres', grade: 2, strand: 'Measurement', prerequisites: [], difficultyLevels: 2, inputModes: ['numpad'],
  generate(_d, rng) { const a = rng.int(0, 6); const len = rng.int(3, 15); return whole(`A ribbon starts at the ${a} cm mark on a ruler and ends at the ${a + len} cm mark. How long is it in cm?`, len, { a, b: a + len }); },
  explain: (i) => ({ steps: [`End − start: ${i.vars.b} − ${i.vars.a} = ${Number(i.vars.b) - Number(i.vars.a)} cm.`] }),
});

export const bargraph = defineSkill({
  id: 'f.bargraph', name: 'Reading a simple bar graph', grade: 2, strand: 'Data', prerequisites: [], difficultyLevels: 2, inputModes: ['numpad'],
  generate(_d, rng) {
    const labels = ['Dogs', 'Cats', 'Fish'];
    const values = labels.map(() => rng.int(1, 10));
    const i = rng.int(0, 2);
    return { prompt: { text: `How many pets are ${labels[i].toLowerCase()}?`, visual: { kind: 'bars', title: 'Class pets', labels, series: [{ name: 'Pets', values }], unit: 'pets' } }, answer: { kind: 'int', value: values[i] }, inputMode: 'numpad', padMode: 'whole', vars: { v: values[i] } };
  },
  explain: (i) => ({ steps: [`Read the top of the bar across to the scale: ${i.vars.v}.`] }),
});

export const foundationSkills: MathSkill[] = [add20, sub20, skip, pv1000, add2, sub2, addsub3, groups, mul2510, halves, unitfrac, coins, clock, measure, bargraph];
