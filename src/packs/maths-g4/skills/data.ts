import type { Rng } from '../../../engine/types';
import { choiceBody, defineSkill, type MathSkill } from '../helpers';

const TOPICS = [
  { title: 'Cupcakes sold', labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], unit: 'cupcakes', s2: ['This week', 'Last week'] },
  { title: 'Goals scored', labels: ['Lions', 'Bears', 'Hawks', 'Wolves'], unit: 'goals', s2: ['Home games', 'Away games'] },
  { title: 'Favourite fruit', labels: ['Apple', 'Banana', 'Grape', 'Mango'], unit: 'votes', s2: ['Grade 3', 'Grade 4'] },
  { title: 'Customers', labels: ['9 a.m.', '11 a.m.', '1 p.m.', '3 p.m.'], unit: 'customers', s2: ['Saturday', 'Sunday'] },
];

function series(rng: Rng, n: number, step: number, max: number) {
  return Array.from({ length: n }, () => rng.int(1, max / step) * step);
}

export const data = defineSkill({
  id: 'g4.data',
  name: 'Read bar graphs and tables; find the mode',
  grade: 4,
  strand: 'Data',
  prerequisites: ['f.bargraph', 'g4.compare'],
  difficultyLevels: 3,
  inputModes: ['numpad', 'choice'],
  generate(d, rng) {
    const t = rng.pick(TOPICS);
    const step = d === 1 ? 1 : rng.pick([2, 5, 10]);
    const values = series(rng, t.labels.length, step, step * 10);
    const visual = { kind: 'bars' as const, title: t.title, labels: t.labels, series: [{ name: t.title, values }], unit: t.unit };
    if (d === 1) {
      const i = rng.int(0, t.labels.length - 1);
      return { prompt: { text: `How many ${t.unit} for ${t.labels[i]}?`, visual }, answer: { kind: 'int', value: values[i] }, inputMode: 'numpad', padMode: 'whole', vars: { label: t.labels[i], value: values[i] } };
    }
    if (d === 2) {
      let i = rng.int(0, t.labels.length - 1);
      let j = rng.int(0, t.labels.length - 1);
      if (i === j) j = (j + 1) % t.labels.length;
      if (values[i] < values[j]) [i, j] = [j, i];
      return { prompt: { text: `How many more ${t.unit} for ${t.labels[i]} than for ${t.labels[j]}?`, visual }, answer: { kind: 'int', value: values[i] - values[j] }, inputMode: 'numpad', padMode: 'whole', vars: { a: values[i], b: values[j] } };
    }
    // Mode of a list.
    const base = rng.int(2, 9);
    const list = rng.shuffle([base, base, base, rng.int(10, 15), rng.int(16, 20), base + 1, rng.int(21, 30)].slice(0, 7));
    return { prompt: { text: `Scores: ${list.join(', ')}. What is the mode (the number that appears most often)?`, visual: { kind: 'table', header: ['Scores'], rows: [list.map(String)] } }, answer: { kind: 'int', value: base }, inputMode: 'numpad', padMode: 'whole', vars: { list: list.join(','), mode: base } };
  },
  explain(item) {
    const v = item.vars as Record<string, number | string>;
    if (v.mode !== undefined) return { steps: ['The mode is the value that appears most often.', `${v.mode} appears 3 times.`] };
    if (v.a !== undefined) return { steps: ['Read both bars against the scale.', `${v.a} − ${v.b} = ${Number(v.a) - Number(v.b)}.`] };
    return { steps: ['Find the bar, then read across to the scale.', `The bar for ${v.label} reaches ${v.value}.`] };
  },
});

export const data2 = defineSkill({
  id: 'g4.data2',
  name: 'Double bar graphs: compare two data sets',
  grade: 4,
  strand: 'Data',
  prerequisites: ['g4.data'],
  difficultyLevels: 3,
  inputModes: ['numpad', 'choice'],
  generate(d, rng) {
    const t = rng.pick(TOPICS);
    const step = rng.pick([1, 2, 5]);
    const A = series(rng, t.labels.length, step, step * 10);
    const B = series(rng, t.labels.length, step, step * 10);
    const visual = { kind: 'bars' as const, title: t.title, labels: t.labels, series: [{ name: t.s2[0], values: A }, { name: t.s2[1], values: B }], unit: t.unit };
    const i = rng.int(0, t.labels.length - 1);
    if (d === 1) {
      const which = rng.int(0, 1);
      const v = which ? B[i] : A[i];
      return { prompt: { text: `How many ${t.unit} for ${t.labels[i]} (${t.s2[which]})?`, visual }, answer: { kind: 'int', value: v }, inputMode: 'numpad', padMode: 'whole', vars: { v } };
    }
    if (d === 2) {
      return { prompt: { text: `For ${t.labels[i]}, what is the difference between ${t.s2[0]} and ${t.s2[1]}?`, visual }, answer: { kind: 'int', value: Math.abs(A[i] - B[i]) }, inputMode: 'numpad', padMode: 'whole', vars: { a: A[i], b: B[i] } };
    }
    const diffs = t.labels.map((_, k) => Math.abs(A[k] - B[k]));
    const best = Math.max(...diffs);
    if (diffs.filter((x) => x === best).length > 1) {
      return { prompt: { text: `What is the total for ${t.s2[0]}?`, visual }, answer: { kind: 'int', value: A.reduce((s, x) => s + x, 0) }, inputMode: 'numpad', padMode: 'whole', vars: { total: A.join('+') } };
    }
    return choiceBody(`Which one has the biggest difference between ${t.s2[0]} and ${t.s2[1]}?`, t.labels, t.labels[diffs.indexOf(best)], { best }, visual);
  },
  explain(item) {
    const v = item.vars as Record<string, number | string>;
    if (v.total) return { steps: ['Add every bar of that colour.', `${v.total} = ${(item.answer as { value: number }).value}.`] };
    if (v.best !== undefined) return { steps: ['For each label, subtract the shorter bar from the taller one.', `The biggest difference is ${v.best}.`] };
    if (v.a !== undefined) return { steps: ['Read both bars for that label.', `Bigger − smaller = ${Math.abs(Number(v.a) - Number(v.b))}.`] };
    return { steps: ['Use the key to find the right colour, then read the scale.'] };
  },
});

export const patterns = defineSkill({
  id: 'g4.patterns',
  name: 'Number patterns and missing numbers in equations',
  grade: 4,
  strand: 'Algebra',
  prerequisites: ['f.skip', 'g4.mulfacts'],
  difficultyLevels: 3,
  inputModes: ['numpad'],
  generate(d, rng) {
    if (d === 1) {
      const start = rng.int(1, 50);
      const k = rng.pick([2, 3, 4, 5, 10, 25]);
      const seq = Array.from({ length: 4 }, (_, i) => start + i * k);
      return { prompt: { text: `What comes next? ${seq.join(', ')}, ?` }, answer: { kind: 'int', value: start + 4 * k }, inputMode: 'numpad', padMode: 'whole', vars: { rule: `add ${k}`, seq: seq.join(',') } };
    }
    if (d === 2) {
      if (rng.chance(0.5)) {
        const start = rng.int(1, 6);
        const seq = Array.from({ length: 5 }, (_, i) => start * 2 ** i);
        const gap = rng.int(1, 3);
        return { prompt: { text: `Find the missing number: ${seq.map((x, i) => (i === gap ? '?' : x)).join(', ')}` }, answer: { kind: 'int', value: seq[gap] }, inputMode: 'numpad', padMode: 'whole', vars: { rule: 'double each time', seq: seq.join(',') } };
      }
      const k = rng.pick([3, 4, 6, 7, 9]);
      const start = rng.int(60, 100);
      const seq = Array.from({ length: 5 }, (_, i) => start - i * k);
      const gap = rng.int(1, 3);
      return { prompt: { text: `Find the missing number: ${seq.map((x, i) => (i === gap ? '?' : x)).join(', ')}` }, answer: { kind: 'int', value: seq[gap] }, inputMode: 'numpad', padMode: 'whole', vars: { rule: `subtract ${k}`, seq: seq.join(',') } };
    }
    if (rng.chance(0.5)) {
      const a = rng.int(2, 9);
      const b = rng.int(2, 10);
      return { prompt: { text: `${a} × ? = ${a * b}` }, answer: { kind: 'int', value: b }, inputMode: 'numpad', padMode: 'whole', vars: { rule: `${a * b} ÷ ${a}`, eq: 'mul' } };
    }
    const x = rng.int(10, 80);
    const c = rng.int(10, 90);
    return { prompt: { text: `? + ${c} = ${x + c}` }, answer: { kind: 'int', value: x }, inputMode: 'numpad', padMode: 'whole', vars: { rule: `${x + c} − ${c}`, eq: 'add' } };
  },
  explain(item) {
    const v = item.vars as Record<string, string>;
    if (v.eq) return { steps: ['Use the opposite operation to find the missing number.', `${v.rule} = ${(item.answer as { value: number }).value}.`] };
    return { steps: [`Look at how each number changes: the rule is "${v.rule}".`, `The missing number is ${(item.answer as { value: number }).value}.`] };
  },
});

export const dataSkills: MathSkill[] = [data, data2, patterns];
