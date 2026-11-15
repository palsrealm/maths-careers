import { describe, expect, it } from 'vitest';
import { mathsG4 } from '../src/packs/maths-g4';
import { buildGraph } from '../src/engine/graph';
import { checkExact } from '../src/engine/answers';
import type { Item } from '../src/engine/types';

describe('maths pack structure', () => {
  const g = buildGraph(mathsG4);
  it('has 26 grade-4 skills, 15 foundation skills and 5 careers', () => {
    expect(mathsG4.skills.filter((s) => s.grade === 4)).toHaveLength(26);
    expect(mathsG4.skills.filter((s) => s.grade < 4)).toHaveLength(15);
    expect(mathsG4.careers).toHaveLength(5);
  });
  it('every rank skill exists and every grade-4 skill is on some rank path', () => {
    const onPath = new Set(mathsG4.careers.flatMap((c) => c.ranks.flatMap((r) => r.requiredSkills)));
    for (const id of onPath) expect(g.byId.has(id), id).toBe(true);
    for (const s of mathsG4.skills.filter((x) => x.grade === 4)) expect(onPath.has(s.id), s.id).toBe(true);
  });
  it('every foundation skill is reachable by gap repair', () => {
    for (const f of mathsG4.skills.filter((s) => s.grade < 4)) {
      const reaches = [...g.descendants(f.id)].some((d) => g.byId.get(d)!.grade === 4);
      expect(reaches, f.id).toBe(true);
    }
  });
  it('mission and life-mission steps reference real skills', () => {
    for (const c of mathsG4.careers) for (const m of c.missions) for (const s of m.steps) expect(g.byId.has(s.skillId), s.skillId).toBe(true);
    for (const m of mathsG4.lifeMissions) for (const s of m.steps) expect(g.byId.has(s.skillId), s.skillId).toBe(true);
  });
  it('treats are $10–$150 and wishlist items $150–$600', () => {
    for (const i of mathsG4.shopItems) {
      if (i.kind === 'treat') expect(i.basePriceCents >= 1000 && i.basePriceCents <= 15000, i.id).toBe(true);
      if (i.kind === 'wishlist') expect(i.basePriceCents >= 15000 && i.basePriceCents <= 60000, i.id).toBe(true);
    }
  });
  it('Number chains match the prerequisite table', () => {
    const chains = g.chains('Number').map((c) => c.join('>'));
    expect(chains).toContain('g4.pv>g4.compare');
    expect(chains).toContain('g4.pv>g4.round');
    expect(chains).toContain('g4.mulfacts>g4.divfacts>g4.div2x1');
  });
});

describe('marking', () => {
  const item = (answer: Item['answer'], extra: Partial<Item> = {}): Item => ({ skillId: 'x', seed: 1, difficulty: 1, prompt: { text: '' }, answer, inputMode: 'numpad', vars: {}, ...extra });
  it('accepts any equivalent fraction unless simplest form is asked', () => {
    expect(checkExact(item({ kind: 'fraction', num: 1, den: 2 }), { kind: 'fraction', num: 2, den: 4 })).toBe(true);
    expect(checkExact(item({ kind: 'fraction', num: 6, den: 4 }), { kind: 'fraction', num: 3, den: 2 })).toBe(true);
    expect(checkExact(item({ kind: 'fraction', num: 1, den: 2 }, { simplestForm: true }), { kind: 'fraction', num: 2, den: 4 })).toBe(false);
    expect(checkExact(item({ kind: 'fraction', num: 1, den: 2 }), { kind: 'fraction', num: 1, den: 0 })).toBe(false);
  });
  it('money accepts a decimal entry', () => {
    expect(checkExact(item({ kind: 'money', cents: 655 }), { kind: 'decimal', hundredths: 655 })).toBe(true);
  });
});
