import { describe, expect, it } from 'vitest';
import { mathSkills } from '../src/packs/maths-g4';
import { generateItem } from '../src/engine/rng';

const SEEDS = Number(process.env.GEN_SEEDS ?? 10000);

describe('generator property tests (10.2)', () => {
  for (const skill of mathSkills) {
    it(`${skill.id}: ${SEEDS} seeds per difficulty`, () => {
      for (let d = 1; d <= skill.difficultyLevels; d++) {
        for (let seed = 1; seed <= SEEDS; seed++) {
          const item = generateItem(skill, d, seed);
          if (!skill.check(item, item.answer)) throw new Error(`${skill.id} d${d} seed ${seed}: own answer fails check`);
          const steps = skill.explain(item).steps;
          if (steps.length < 1 || steps.some((s) => !s || s.includes('undefined') || s.includes('NaN'))) throw new Error(`${skill.id} d${d} seed ${seed}: bad explanation ${JSON.stringify(steps)}`);
          if (item.prompt.text.includes('undefined') || item.prompt.text.includes('NaN') || /\.\.(?!\.)/.test(item.prompt.text)) throw new Error(`${skill.id} d${d} seed ${seed}: bad prompt ${item.prompt.text}`);
          const problem = skill.validate(item);
          if (problem) throw new Error(`${skill.id} d${d} seed ${seed}: ${problem}`);
          if (!skill.inputModes.includes(item.inputMode)) throw new Error(`${skill.id}: undeclared input mode ${item.inputMode}`);
          if (item.inputMode === 'choice') {
            if (!item.choices || item.choices.length < 2 || new Set(item.choices).size !== item.choices.length) throw new Error(`${skill.id} d${d} seed ${seed}: bad choices ${item.choices}`);
            if (item.answer.kind !== 'choice' || item.answer.index < 0 || item.answer.index >= item.choices.length) throw new Error(`${skill.id} d${d} seed ${seed}: answer not in choices`);
          }
          if (item.cash && item.answer.kind === 'money' && item.answer.cents % 5 !== 0) throw new Error(`${skill.id}: cash amount not a multiple of 5 cents`);
          if (seed <= 50) expect(generateItem(skill, d, seed)).toEqual(item);
        }
      }
    });
  }
});

describe('wrong answers fail', () => {
  it('a nearby wrong answer never passes check', () => {
    for (const skill of mathSkills) {
      for (let seed = 1; seed <= 200; seed++) {
        const item = generateItem(skill, skill.difficultyLevels, seed);
        const a = item.answer;
        const wrong =
          a.kind === 'int' ? { ...a, value: a.value + 1 } :
          a.kind === 'money' ? { ...a, cents: a.cents + 5 } :
          a.kind === 'decimal' ? { ...a, hundredths: a.hundredths + 1 } :
          a.kind === 'fraction' ? { ...a, num: a.num + 1 } :
          a.kind === 'choice' ? { ...a, index: (a.index + 1) % item.choices!.length } :
          { ...a, r: a.r + 1 };
        expect(skill.check(item, wrong as typeof a), `${skill.id} seed ${seed}`).toBe(false);
      }
    }
  });
});
