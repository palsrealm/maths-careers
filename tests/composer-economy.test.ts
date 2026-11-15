import { describe, expect, it } from 'vitest';
import { mathsG4 } from '../src/packs/maths-g4';
import { stubPack } from '../src/packs/stub';
import { buildGraph } from '../src/engine/graph';
import { makeRng } from '../src/engine/rng';
import { composeShift, frontierSkills, SHIFT_TARGETS } from '../src/engine/composer';
import { newSkillState, type SkillState } from '../src/engine/mastery';
import { computedRankIndex, effectiveRank, rankPathMastered, safetyNet } from '../src/engine/careers';
import { computePayslip, currentPriceForKey, defaultEconomyConfig as E, generationAt, listingsFor, makeLock, purchasePrice } from '../src/engine/economy';
import { employeeOfMonthMonths, isPunctualNow, onTimeDays } from '../src/engine/retention';
import { DAY_MS } from '../src/engine/time';

const g = buildGraph(mathsG4);
const career = (id: string) => mathsG4.careers.find((c) => c.id === id)!;
const T0 = new Date(2026, 10, 16, 10).getTime(); // Monday 16 Nov 2026

function states(fn: (id: string, grade: number) => SkillState['status']): Record<string, SkillState> {
  const out: Record<string, SkillState> = {};
  for (const s of mathsG4.skills) out[s.id] = { ...newSkillState(s, fn(s.id, s.grade)), dueAt: T0 - DAY_MS };
  return out;
}

describe('shift composer (4.4, 10.2)', () => {
  it('slot counts within ±1 of target, max 4 per skill, max 3 foundation items', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const rng = makeRng(seed);
      const st = states((_id, grade) => (grade < 4 ? (rng.chance(0.2) ? 'learning' : 'presumed') : rng.pick(['learning', 'presumed', 'mastered'] as const)));
      const c = rng.pick(mathsG4.careers);
      const rank = Math.max(0, computedRankIndex(c, st));
      const placementActive = rng.chance(0.3);
      const plan = composeShift({ graph: g, states: st, career: c, rankIndex: rank, placementActive, probes: [], rng, now: T0 });
      expect(plan).toHaveLength(SHIFT_TARGETS.size);
      const counts = new Map<string, number>();
      for (const p of plan) if (p.skillId && p.slot !== 'review') counts.set(p.skillId, (counts.get(p.skillId) ?? 0) + 1);
      for (const [id, n] of counts) expect(n, id).toBeLessThanOrEqual(SHIFT_TARGETS.perSkill);
      const foundation = plan.filter((p) => p.skillId && g.byId.get(p.skillId)!.grade < 4 && p.slot !== 'review').length;
      expect(foundation).toBeLessThanOrEqual(SHIFT_TARGETS.foundation);
      const n = (slot: string) => plan.filter((p) => p.slot === slot).length;
      expect(n('placement')).toBe(placementActive ? 2 : 0);
      const frontier = frontierSkills({ graph: g, states: st, career: c, rankIndex: rank });
      const core = frontier.filter((id) => g.byId.get(id)!.grade === 4);
      if (core.length >= 3) expect(n('frontier') + n('probe')).toBeGreaterThanOrEqual(SHIFT_TARGETS.frontier - 1);
    }
  });

  it('a new Junior Shopkeeper gets frontier work on Mid skills', () => {
    const st = states((id, grade) => (grade < 4 || id === 'g4.money' || id === 'g4.pv' ? 'presumed' : 'learning'));
    const plan = composeShift({ graph: g, states: st, career: career('shopkeeper'), rankIndex: 0, placementActive: false, probes: [], rng: makeRng(1), now: T0 });
    const frontier = plan.filter((p) => p.slot === 'frontier').map((p) => p.skillId);
    expect(frontier).toContain('g4.change');
    expect(frontier).toContain('g4.dec');
  });

  it('probes and foundation repair come first, capped at 3', () => {
    const st = states((id, grade) => (grade < 4 ? (id === 'f.addsub3' ? 'learning' : 'presumed') : 'learning'));
    const plan = composeShift({ graph: g, states: st, career: career('banker'), rankIndex: 0, placementActive: false, probes: ['f.coins', 'f.clock'], rng: makeRng(2), now: T0 });
    expect(plan.filter((p) => p.slot === 'probe')).toHaveLength(2);
    expect(plan.filter((p) => p.skillId && g.byId.get(p.skillId)!.grade < 4 && p.slot !== 'review').length).toBeLessThanOrEqual(3);
  });

  it('runs on the stub spelling pack', () => {
    const sg = buildGraph(stubPack);
    const st: Record<string, SkillState> = {};
    for (const s of stubPack.skills) st[s.id] = newSkillState(s, s.id === 'spell.cvc' ? 'presumed' : 'learning');
    const plan = composeShift({ graph: sg, states: st, career: stubPack.careers[0], rankIndex: 0, placementActive: false, probes: [], rng: makeRng(3), now: T0 });
    expect(plan).toHaveLength(15);
  });
});

describe('careers (5.2, 5.3)', () => {
  it('rank = highest rank with all skills presumed or mastered; never lost once stored', () => {
    const st = states((id, grade) => (grade < 4 || ['g4.money', 'g4.change', 'g4.dec'].includes(id) ? 'presumed' : 'learning'));
    expect(computedRankIndex(career('shopkeeper'), st)).toBe(1);
    st['g4.change'] = { ...st['g4.change'], status: 'learning' };
    expect(effectiveRank(career('shopkeeper'), st, { careerId: 'shopkeeper', unlocked: true, rank: 1, missionsCompleted: [] })).toBe(1);
  });
  it('review rate only when the whole path is mastered', () => {
    const st = states(() => 'presumed');
    expect(rankPathMastered(career('baker'), st)).toBe(false);
    const st2 = states(() => 'mastered');
    expect(rankPathMastered(career('baker'), st2)).toBe(true);
  });
  it('safety net opens careers up to 2, preferring built skills, then interests', () => {
    const st = states((_, grade) => (grade < 4 ? 'presumed' : 'learning'));
    const forced = safetyNet(mathsG4, st, {}, ['cooking'], new Set(mathsG4.skills.map((s) => s.id)));
    expect(forced).toHaveLength(2);
    expect(forced[0]).toBe('baker');
    const built = new Set(mathsG4.skills.filter((s) => ['Number', 'Money'].includes(s.strand)).map((s) => s.id));
    const forced2 = safetyNet(mathsG4, st, {}, ['cooking'], built);
    expect(forced2).not.toContain('baker');
  });
});

describe('economy (5.4, 6.5)', () => {
  const c = career('shopkeeper');
  it('payslip: base + 10% accuracy bonus + 5% punctual, capped per day', () => {
    const p = computePayslip({ career: c, rank: 0, reviewRate: false, firstTryCorrect: 12, firstTryTotal: 15, punctual: true, earnedTodayCents: 0, capCents: 24000, cfg: E });
    expect(p.baseCents).toBe(8000);
    expect(p.accuracyBonusCents).toBe(800);
    expect(p.punctualBonusCents).toBe(400);
    expect(p.paidCents).toBe(9200);
    const capped = computePayslip({ career: c, rank: 0, reviewRate: false, firstTryCorrect: 5, firstTryTotal: 15, punctual: false, earnedTodayCents: 20000, capCents: 24000, cfg: E });
    expect(capped.paidCents).toBe(4000);
    expect(capped.cappedCents).toBe(4000);
    const review = computePayslip({ career: c, rank: 3, reviewRate: true, firstTryCorrect: 15, firstTryTotal: 15, punctual: false, earnedTodayCents: 0, capCents: 99999, cfg: E });
    expect(review.baseCents).toBe(6000);
  });
  it('new models launch on schedule; the previous model drops 20%', () => {
    const phone = mathsG4.shopItems.find((i) => i.id === 'phone')!;
    const before = new Date(2026, 10, 19).getTime();
    const after = new Date(2026, 10, 21).getTime();
    expect(generationAt(phone, before)).toBe(0);
    expect(generationAt(phone, after)).toBe(1);
    const l = listingsFor(phone, after, E);
    expect(l).toHaveLength(2);
    expect(l[1].previousModel).toBe(true);
    expect(l[1].priceCents).toBeLessThan(l[0].priceCents);
  });
  it('prices rise with inflation', () => {
    const tee = mathsG4.shopItems.find((i) => i.id === 'tshirt')!;
    const now = listingsFor(tee, new Date(2026, 10, 1).getTime(), E)[0].priceCents;
    const later = listingsFor(tee, new Date(2027, 10, 1).getTime(), E)[0].priceCents;
    expect(later).toBeGreaterThan(now);
  });
  it('a lock lasts 2× the expected time and the child pays the lower price', () => {
    const lock = makeLock('bike#0', 30000, 8000, T0, E);
    expect(lock.expiresAt).toBe(T0 + 8 * DAY_MS);
    expect(purchasePrice(32000, lock, 'bike#0', T0 + DAY_MS)).toBe(30000);
    expect(purchasePrice(25000, lock, 'bike#0', T0 + DAY_MS)).toBe(25000);
    expect(purchasePrice(32000, lock, 'bike#0', T0 + 9 * DAY_MS)).toBe(32000);
    expect(currentPriceForKey(mathsG4.shopItems, 'bike#0', T0, E)).toBeGreaterThan(0);
  });
});

describe('retention (7.1, 7.2)', () => {
  it('4 on-time days in a week gives Punctual status the next week', () => {
    const days = onTimeDays([0, 1, 2, 3].map((i) => T0 + i * DAY_MS));
    expect(isPunctualNow(T0 + 7 * DAY_MS, days)).toBe(true);
    expect(isPunctualNow(T0 + 14 * DAY_MS, days)).toBe(false);
    expect(isPunctualNow(T0 + 7 * DAY_MS, onTimeDays([0, 1, 2].map((i) => T0 + i * DAY_MS)))).toBe(false);
  });
  it('Employee of the Month: 3 earning weeks whose Mondays fall in the month', () => {
    const start = new Date(2026, 11, 7, 10).getTime(); // Monday 7 Dec
    const times = [0, 1, 2].flatMap((w) => [0, 1, 2, 3].map((d) => start + (w * 7 + d) * DAY_MS));
    expect(employeeOfMonthMonths(start + 28 * DAY_MS, onTimeDays(times))).toEqual(['2026-12']);
    expect(employeeOfMonthMonths(start + 14 * DAY_MS, onTimeDays(times))).toEqual([]);
  });
});
