import { choiceBody, defineSkill, fmt, fmtTime, inRange, intStep, type MathSkill } from '../helpers';

const CONVERSIONS = [
  { from: 'm', to: 'cm', k: 100, kind: 'length' },
  { from: 'kg', to: 'g', k: 1000, kind: 'mass' },
  { from: 'L', to: 'mL', k: 1000, kind: 'capacity' },
  { from: 'cm', to: 'mm', k: 10, kind: 'length' },
  { from: 'm', to: 'mm', k: 1000, kind: 'length' },
] as const;

export const units = defineSkill({
  id: 'g4.units',
  name: 'Convert m/cm/mm, kg/g, L/mL',
  grade: 4,
  strand: 'Measurement',
  prerequisites: ['f.measure', 'g4.mulfacts'],
  difficultyLevels: 3,
  inputModes: ['numpad'],
  generate(d, rng) {
    if (d === 1) {
      const c = rng.pick(CONVERSIONS.slice(0, 3));
      const n = rng.int(2, 9);
      return { prompt: { text: `${n} ${c.from} = ? ${c.to}` }, answer: { kind: 'int', value: n * c.k }, inputMode: 'numpad', padMode: 'whole', vars: { n, k: c.k, from: c.from, to: c.to } };
    }
    if (d === 2) {
      const c = rng.pick(CONVERSIONS);
      if (rng.chance(0.5)) {
        const n = rng.int(2, 9);
        return { prompt: { text: `${fmt(n * c.k)} ${c.to} = ? ${c.from}` }, answer: { kind: 'int', value: n }, inputMode: 'numpad', padMode: 'whole', vars: { n, k: c.k, from: c.to, to: c.from, back: 1 } };
      }
      const n = rng.int(10, 25);
      return { prompt: { text: `${n} ${c.from} = ? ${c.to}` }, answer: { kind: 'int', value: n * c.k }, inputMode: 'numpad', padMode: 'whole', vars: { n, k: c.k, from: c.from, to: c.to } };
    }
    const c = rng.pick(CONVERSIONS.slice(0, 3));
    const big = rng.int(1, 9);
    const small = rng.int(1, c.k - 1);
    return { prompt: { text: `${big} ${c.from} ${small} ${c.to} = ? ${c.to}` }, answer: { kind: 'int', value: big * c.k + small }, inputMode: 'numpad', padMode: 'whole', vars: { n: big, small, k: c.k, from: c.from, to: c.to } };
  },
  explain(item) {
    const v = item.vars as Record<string, number | string>;
    const k = Number(v.k);
    if (v.back) return { steps: [`There are ${fmt(k)} ${v.from} in 1 ${v.to}.`, `Divide by ${fmt(k)}: the answer is ${(item.answer as { value: number }).value}.`] };
    return { steps: [`1 ${v.from} = ${fmt(k)} ${v.to}.`, `Multiply by ${fmt(k)}${v.small ? ` and add the ${v.small} ${v.to}` : ''}.`, `The answer is ${fmt((item.answer as { value: number }).value)} ${v.to}.`] };
  },
});

export const time = defineSkill({
  id: 'g4.time',
  name: 'Elapsed time in hours and minutes',
  grade: 4,
  strand: 'Measurement',
  prerequisites: ['f.clock'],
  difficultyLevels: 3,
  inputModes: ['numpad'],
  generate(d, rng) {
    const start = d === 1 ? rng.int(6, 13) * 60 : intStep(rng, 6 * 60, 14 * 60, d === 2 ? 15 : 5);
    const dur = d === 1 ? rng.int(1, 5) * 60 : d === 2 ? intStep(rng, 30, 240, 15) : intStep(rng, 25, 200, 5);
    const end = start + dur;
    if (d === 1) {
      return { prompt: { text: `How many hours long is a job that starts at ${fmtTime(start)} and ends at ${fmtTime(end)}?`, visual: { kind: 'clock', hours: Math.floor(end / 60) % 12, minutes: end % 60 } }, answer: { kind: 'int', value: dur / 60 }, inputMode: 'numpad', padMode: 'whole', vars: { start, end, dur, unit: 'hours' } };
    }
    return { prompt: { text: `How many minutes long is a job that starts at ${fmtTime(start)} and ends at ${fmtTime(end)}?`, visual: { kind: 'clock', hours: Math.floor(end / 60) % 12, minutes: end % 60 } }, answer: { kind: 'int', value: dur }, inputMode: 'numpad', padMode: 'whole', vars: { start, end, dur, unit: 'minutes' } };
  },
  explain(item) {
    const { start, end, dur } = item.vars as Record<string, number>;
    const h = Math.floor(dur / 60);
    const m = dur % 60;
    return { steps: [`From ${fmtTime(start)}, count whole hours first: ${h} hour${h === 1 ? '' : 's'} gets to ${fmtTime(start + h * 60)}.`, `Then count the minutes up to ${fmtTime(end)}: ${m} minutes.`, `${h} h ${m} min = ${dur} minutes${item.vars.unit === 'hours' ? ` = ${h} hours` : ''}.`] };
  },
  validate: (item) => (Number(item.vars.end) <= 23 * 60 + 59 ? null : 'crosses midnight'),
});

export const perim = defineSkill({
  id: 'g4.perim',
  name: 'Perimeter of rectangles and polygons',
  grade: 4,
  strand: 'Measurement',
  prerequisites: ['f.measure', 'f.addsub3'],
  difficultyLevels: 3,
  inputModes: ['numpad'],
  generate(d, rng) {
    const unit = rng.pick(['cm', 'm']);
    if (d === 3) {
      const n = rng.pick([3, 5, 6]);
      const sides = Array.from({ length: n }, () => rng.int(3, 25));
      return { prompt: { text: `A shape has ${n} sides: ${sides.join(' ' + unit + ', ')} ${unit}. What is its perimeter in ${unit}?` }, answer: { kind: 'int', value: sides.reduce((a, b) => a + b, 0) }, inputMode: 'numpad', padMode: 'whole', vars: { sides: sides.join(','), unit } };
    }
    const w = rng.int(2, d === 1 ? 12 : 30);
    const h = d === 2 && rng.chance(0.4) ? w : rng.int(2, d === 1 ? 12 : 30);
    const label = w === h ? `a square with sides of ${w} ${unit}` : `a rectangle ${w} ${unit} long and ${h} ${unit} wide`;
    return { prompt: { text: `What is the perimeter of ${label}?`, visual: { kind: 'rect', w, h, unit } }, answer: { kind: 'int', value: 2 * (w + h) }, inputMode: 'numpad', padMode: 'whole', vars: { w, h, unit } };
  },
  explain(item) {
    const v = item.vars as Record<string, number | string>;
    if (v.sides) return { steps: ['Perimeter is the distance all the way around.', `Add every side: ${String(v.sides).split(',').join(' + ')} = ${(item.answer as { value: number }).value} ${v.unit}.`] };
    return { steps: ['Perimeter is the distance all the way around.', `${v.w} + ${v.h} + ${v.w} + ${v.h} = ${(item.answer as { value: number }).value} ${v.unit}.`] };
  },
});

export const area = defineSkill({
  id: 'g4.area',
  name: 'Area of rectangles',
  grade: 4,
  strand: 'Measurement',
  prerequisites: ['g4.mulfacts'],
  difficultyLevels: 3,
  inputModes: ['numpad'],
  generate(d, rng) {
    const unit = rng.pick(['cm', 'm']);
    const w = rng.int(2, d === 1 ? 10 : d === 2 ? 12 : 20);
    const h = rng.int(2, d === 3 ? 9 : 10);
    return { prompt: { text: `What is the area of a rectangle ${w} ${unit} by ${h} ${unit}? (Answer in square ${unit === 'cm' ? 'centimetres' : 'metres'}.)`, visual: { kind: 'rect', w, h, unit } }, answer: { kind: 'int', value: w * h }, inputMode: 'numpad', padMode: 'whole', vars: { w, h, unit } };
  },
  explain(item) {
    const { w, h, unit } = item.vars as Record<string, number | string>;
    return { steps: ['Area = length × width (count the squares inside).', `${w} × ${h} = ${Number(w) * Number(h)} square ${unit}.`] };
  },
  validate: (item) => (inRange(Number(item.vars.w), 2, 20) && inRange(Number(item.vars.h), 2, 10) ? null : 'side out of range'),
});

export const areacomp = defineSkill({
  id: 'g4.areacomp',
  name: 'Area of composite rectangular shapes',
  grade: 4,
  strand: 'Measurement',
  prerequisites: ['g4.area'],
  difficultyLevels: 3,
  inputModes: ['numpad'],
  generate(d, rng) {
    const unit = 'm';
    if (d === 3) {
      const W = rng.int(6, 12);
      const H = rng.int(5, 10);
      const cw = rng.int(2, W - 2);
      const ch = rng.int(2, H - 2);
      return {
        prompt: { text: `A room is ${W} m by ${H} m. A ${cw} m by ${ch} m corner is taken out for a cupboard. What is the floor area left, in square metres?`, visual: { kind: 'composite', rects: [{ x: 0, y: 0, w: W, h: H }, { x: W - cw, y: 0, w: cw, h: ch }], unit, labels: [`${W} × ${H}`, `cut ${cw} × ${ch}`] } },
        answer: { kind: 'int', value: W * H - cw * ch },
        inputMode: 'numpad',
        padMode: 'whole',
        vars: { W, H, cw, ch, mode: 'cut' },
      };
    }
    const w1 = rng.int(2, 8);
    const h1 = rng.int(2, 8);
    const w2 = rng.int(2, 8);
    const h2 = rng.int(2, h1);
    return {
      prompt: { text: `An L-shaped floor is made of two rectangles: ${w1} m by ${h1} m, and ${w2} m by ${h2} m. What is the total area in square metres?`, visual: { kind: 'composite', rects: [{ x: 0, y: 0, w: w1, h: h1 }, { x: w1, y: h1 - h2, w: w2, h: h2 }], unit, labels: [`${w1} × ${h1}`, `${w2} × ${h2}`] } },
      answer: { kind: 'int', value: w1 * h1 + w2 * h2 },
      inputMode: 'numpad',
      padMode: 'whole',
      vars: { w1, h1, w2, h2, mode: 'add' },
    };
  },
  explain(item) {
    const v = item.vars as Record<string, number | string>;
    if (v.mode === 'cut') return { steps: ['Find the area of the whole rectangle, then take away the cut-out part.', `${v.W} × ${v.H} = ${Number(v.W) * Number(v.H)}; ${v.cw} × ${v.ch} = ${Number(v.cw) * Number(v.ch)}.`, `${Number(v.W) * Number(v.H)} − ${Number(v.cw) * Number(v.ch)} = ${(item.answer as { value: number }).value} square metres.`] };
    return { steps: ['Split the shape into two rectangles and add their areas.', `${v.w1} × ${v.h1} = ${Number(v.w1) * Number(v.h1)} and ${v.w2} × ${v.h2} = ${Number(v.w2) * Number(v.h2)}.`, `Total: ${(item.answer as { value: number }).value} square metres.`] };
  },
});

export const angles = defineSkill({
  id: 'g4.angles',
  name: 'Compare angles to a right angle',
  grade: 4,
  strand: 'Geometry',
  prerequisites: [],
  difficultyLevels: 3,
  inputModes: ['choice'],
  generate(d, rng) {
    const pool = d === 1 ? [30, 45, 90, 135, 150] : d === 2 ? [60, 70, 90, 110, 120] : [75, 80, 90, 100, 105];
    const deg = rng.pick(pool);
    const opts = ['Smaller than a right angle', 'A right angle', 'Bigger than a right angle'];
    const right = deg < 90 ? opts[0] : deg === 90 ? opts[1] : opts[2];
    return choiceBody('Look at the angle. Is it smaller than, equal to, or bigger than a right angle (a square corner)?', opts, right, { deg }, { kind: 'angle', degrees: deg });
  },
  explain(item) {
    const deg = Number(item.vars.deg);
    return { steps: ['A right angle is a square corner, like the corner of a page.', deg === 90 ? 'This angle makes a square corner.' : deg < 90 ? 'This angle is narrower than a square corner.' : 'This angle opens wider than a square corner.'] };
  },
});

export const measurementSkills: MathSkill[] = [units, time, perim, area, areacomp, angles];
