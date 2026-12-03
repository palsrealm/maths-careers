import { beforeEach, describe, expect, it } from 'vitest';
import { GameDB } from '../src/game/db';
import { Game } from '../src/game/game';
import { mathsG4 } from '../src/packs/maths-g4';
import type { Item, Response } from '../src/engine/types';
import { DAY_MS } from '../src/engine/time';

let n = 0;
let now = new Date(2026, 10, 16, 16, 0).getTime(); // Monday 16 Nov 2026, 4 p.m.
let game: Game;

beforeEach(() => {
  now = new Date(2026, 10, 16, 16, 0).getTime();
  game = new Game(new GameDB(`test-${++n}`), mathsG4, () => now);
});

const right = (item: Item): Response => item.answer;
const wrong = (item: Item): Response => {
  const a = item.answer;
  switch (a.kind) {
    case 'int': return { ...a, value: a.value + 1 };
    case 'money': return { ...a, cents: a.cents + 5 };
    case 'decimal': return { ...a, hundredths: a.hundredths + 1 };
    case 'fraction': return { ...a, num: a.num + 1 };
    case 'choice': return { ...a, index: (a.index + 1) % item.choices!.length };
    case 'quotientRemainder': return { ...a, r: a.r + 1 };
  }
};

async function onboard(knows: (skillId: string) => boolean) {
  const p = await game.createProfile('Sam', '🧑');
  await game.saveInterests(p.id, { favourites: ['cooking', 'animals'], holiday: ['beach'], pet: ['rabbit'], saturday: ['bake'] });
  let run = await game.startPlacementSitting(p.id, 'round1');
  let guard = 0;
  while (run.position < run.items.length && guard++ < 40) {
    const item = run.items[run.position].item!;
    await game.answer(run.id, knows(item.skillId) ? right(item) : wrong(item), 2000);
    run = await game.run(run.id);
  }
  await game.complete(run.id);
  return p.id;
}

async function playShift(pid: string, careerId: string, accuracy = 1) {
  let run = await game.startShift(pid, careerId);
  let i = 0;
  while (run.position < run.items.length) {
    const item = run.items[run.position].item!;
    await game.answer(run.id, i++ % 10 < accuracy * 10 ? right(item) : wrong(item), 2000);
    run = await game.run(run.id);
  }
  return game.complete(run.id);
}

describe('game flow (milestones 4–8)', () => {
  it('onboarding: round 1 is at most 12 items and opens at least 2 careers', async () => {
    const pid = await onboard(() => true);
    const runs = await game.db.shifts.toArray();
    expect(runs[0].items.length).toBeLessThanOrEqual(12);
    const board = await game.careerBoard(pid);
    expect(board.filter((c) => c.unlocked).length).toBeGreaterThanOrEqual(2);
    const p = await game.profile(pid);
    expect(p.onboarded).toBe(true);
    expect(['inShift', 'done']).toContain(p.placementPhase);
  });

  it('a weak child still gets 2 careers through the safety net, at Junior', async () => {
    const pid = await onboard(() => false);
    const board = await game.careerBoard(pid);
    const open = board.filter((c) => c.unlocked);
    expect(open.length).toBe(2);
    for (const c of open) expect(c.rank).toBe(0);
  });

  it('a shift pays into the wallet and records a session', async () => {
    const pid = await onboard((id) => ['g4.pv', 'g4.money', 'g4.mulfacts', 'g4.compare', 'g4.round'].includes(id));
    const board = await game.careerBoard(pid);
    const c = board.find((x) => x.unlocked)!;
    const res = await playShift(pid, c.career.id);
    expect(res.payslip!.paidCents).toBeGreaterThan(0);
    expect(await game.balance(pid)).toBe(res.payslip!.paidCents);
    const rep = await game.sessionsReport(pid);
    expect(rep.recent.length).toBe(1);
  });

  it('a wrong answer is requeued later in the same shift, once', async () => {
    const pid = await onboard(() => true);
    const c = (await game.careerBoard(pid)).find((x) => x.unlocked)!;
    let run = await game.startShift(pid, c.career.id);
    // Placement-slot items are never requeued (by design), so skip past any at the front.
    while (run.items[run.position].slot === 'placement') {
      await game.answer(run.id, right(run.items[run.position].item!), 2000);
      run = await game.startShift(pid, c.career.id); // resumes the same shift and fills its next item
    }
    const before = run.items.length;
    const at = run.position;
    const item = run.items[at].item!;
    const r = await game.answer(run.id, wrong(item), 2000);
    run = await game.run(run.id);
    expect(r.requeued).toBe(true);
    expect(run.items.length).toBe(before + 1);
    expect(run.items.some((x, i) => i > at && x.isRetry && x.item!.skillId === item.skillId)).toBe(true);
  });

  it('an interrupted shift resumes', async () => {
    const pid = await onboard(() => true);
    const c = (await game.careerBoard(pid)).find((x) => x.unlocked)!;
    const run = await game.startShift(pid, c.career.id);
    await game.answer(run.id, right(run.items[0].item!), 1500);
    const again = await game.startShift(pid, c.career.id);
    expect(again.id).toBe(run.id);
    expect(again.position).toBe(1);
  });

  it('daily pay cap: earnings stop at 3× the best wage', async () => {
    const pid = await onboard(() => true);
    const c = (await game.careerBoard(pid)).find((x) => x.unlocked)!;
    for (let i = 0; i < 5; i++) await playShift(pid, c.career.id);
    const cap = await game.capInfo(pid);
    expect(cap.earnedTodayCents).toBeLessThanOrEqual(cap.capCents);
    now += DAY_MS;
    const next = await playShift(pid, c.career.id);
    expect(next.payslip!.paidCents).toBeGreaterThan(0);
  });

  it('shop: buy a treat, lock a savings goal, pay the lower price', async () => {
    const pid = await onboard(() => true);
    await game.db.transactions.add({ profileId: pid, amountCents: 100000, kind: 'bonus', ref: 'test', ts: now });
    const shop = await game.shop(pid);
    const tee = shop.listings.find((l) => l.item.id === 'tshirt')!;
    expect((await game.buy(pid, tee.key)).ok).toBe(true);
    const bike = shop.listings.find((l) => l.item.id === 'bike')!;
    await game.setSavingsGoal(pid, bike.key);
    const locked = await game.priceFor(pid, bike.key);
    now += 20 * DAY_MS; // inflation and a model launch later
    const after = await game.priceFor(pid, bike.key);
    expect(after).toBeLessThanOrEqual(locked! * 1.2);
    const bal = await game.balance(pid);
    expect((await game.buy(pid, bike.key)).ok).toBe(true);
    expect(await game.balance(pid)).toBe(bal - after!);
  });

  it('life mission: price set aside at start, returned on abandon, item owned on completion', async () => {
    const pid = await onboard(() => true);
    // Make the car mission's skills ready.
    const states = await game.states(pid);
    for (const id of ['g4.money', 'g4.mul2x1', 'g4.compare']) await game.db.skillStates.put({ ...states[id], status: 'presumed', profileId: pid });
    await game.db.transactions.add({ profileId: pid, amountCents: 200000, kind: 'bonus', ref: 'test', ts: now });
    const goals = await game.lifeGoals(pid);
    const coupe = goals.find((g) => g.mission.id === 'car')!.tiers.find((t) => t.listing.item.id === 'car-coupe')!;
    let run = await game.startLifeMission(pid, 'car', coupe.listing.key);
    expect(await game.balance(pid)).toBe(200000 - coupe.priceCents);
    await game.abandonRun(run.id);
    expect(await game.balance(pid)).toBe(200000);
    run = await game.startLifeMission(pid, 'car', coupe.listing.key);
    const first = run.items[0].item!;
    await game.answer(run.id, wrong(first), 2000); // a wrong step is retried, no money lost
    run = await game.run(run.id);
    while (run.position < run.items.length) {
      await game.answer(run.id, right(run.items[run.position].item!), 2000);
      run = await game.run(run.id);
    }
    const res = await game.complete(run.id);
    expect(res.purchased).toBe('Battered coupe');
    expect((await game.inventory(pid)).some((i) => i.itemId === 'car-coupe')).toBe(true);
    expect(await game.balance(pid)).toBe(200000 - coupe.priceCents);
  });

  it('the clock never runs backwards', async () => {
    const pid = await onboard(() => true);
    const t1 = await game.now(pid);
    now -= 10 * DAY_MS;
    expect(await game.now(pid)).toBe(t1);
  });

  it('Punctual: 4 on-time days earns +5% the next week', async () => {
    const pid = await onboard(() => true);
    const c = (await game.careerBoard(pid)).find((x) => x.unlocked)!;
    for (let d = 0; d < 4; d++) {
      await playShift(pid, c.career.id);
      now += DAY_MS;
    }
    now += 3 * DAY_MS; // next Monday
    const res = await playShift(pid, c.career.id);
    expect(res.payslip!.punctualBonusCents).toBeGreaterThan(0);
  });

  it('export → wipe → import restores a profile exactly', async () => {
    const pid = await onboard(() => true);
    const c = (await game.careerBoard(pid)).find((x) => x.unlocked)!;
    await playShift(pid, c.career.id);
    const json = await game.exportProfile(pid);
    await game.deleteProfile(pid);
    expect(await game.db.profiles.get(pid)).toBeUndefined();
    await game.importProfile(json);
    const again = await game.exportProfile(pid);
    // Auto-increment ids are reassigned on import; everything else must match.
    const strip = (s: string) => {
      const d = JSON.parse(s);
      for (const t of ['transactions', 'attempts', 'inventory', 'badges']) d[t] = d[t].map(({ id: _id, ...r }: { id?: number }) => r);
      return { ...d, exportedAt: 0 };
    };
    expect(strip(again)).toEqual(strip(json));
  });

  it('a career mission opens at Senior and pays once', async () => {
    const pid = await onboard(() => true);
    const states = await game.states(pid);
    const baker = mathsG4.careers.find((c) => c.id === 'baker')!;
    for (const id of baker.ranks.slice(0, 3).flatMap((r) => r.requiredSkills)) await game.db.skillStates.put({ ...states[id], status: 'presumed', profileId: pid });
    await game.refreshCareers(pid);
    const view = (await game.careerBoard(pid)).find((c) => c.career.id === 'baker')!;
    expect(view.rank).toBeGreaterThanOrEqual(2);
    const m = view.missions[0];
    expect(m.available).toBe(true);
    let run = await game.startCareerMission(pid, 'baker', m.id);
    while (run.position < run.items.length) {
      await game.answer(run.id, right(run.items[run.position].item!), 2000);
      run = await game.run(run.id);
    }
    const res = await game.complete(run.id);
    expect(res.payslip!.paidCents).toBe(m.payCents);
  });

  it('PIN gate', async () => {
    await game.setPin('1234');
    expect(await game.checkPin('1234')).toBe(true);
    expect(await game.checkPin('0000')).toBe(false);
  });
});

describe('task templates', () => {
  it('every career dresses its skills without broken text', () => {
    const g = new Game(new GameDB('tpl'), mathsG4, () => now);
    for (const c of mathsG4.careers) {
      for (const sid of Object.keys(c.taskTemplates)) {
        const skill = g.graph.byId.get(sid)!;
        for (let d = 1; d <= skill.difficultyLevels; d++) {
          for (let seed = 1; seed <= 300; seed++) {
            const item = g.replay(sid, d, seed);
            for (const rank of [0, 1, 2, 3]) {
              const t = g.dress(item, c, rank, ['gaming', 'animals']).prompt.text;
              expect(t, `${c.id} ${sid}`).not.toMatch(/undefined|NaN|\.\.(?!\.)/);
            }
          }
        }
      }
    }
  });
});

describe('in-shift placement', () => {
  it('serves placement items in shifts until every skill is placed, never requeues them', async () => {
    const pid = await onboard(() => true);
    const c = (await game.careerBoard(pid)).find((x) => x.unlocked)!;
    for (let s = 0; s < 12; s++) {
      let run = await game.startShift(pid, c.career.id);
      while (run.position < run.items.length) {
        const it = run.items[run.position];
        const r = await game.answer(run.id, it.slot === 'placement' ? wrong(it.item!) : right(it.item!), 2000);
        if (it.slot === 'placement') expect(r.requeued).toBe(false);
        run = await game.run(run.id);
      }
      await game.complete(run.id);
      now += DAY_MS;
    }
    const p = await game.profile(pid);
    expect(p.placementPhase).toBe('done');
    const states = await game.states(pid);
    expect(Object.values(states).filter((s) => s.status === 'unseen')).toHaveLength(0);
  });
});

describe('review fixes: stuck runs, races, re-runs', () => {
  it('a run whose last answer was saved but never completed can be completed later', async () => {
    const pid = await onboard(() => true);
    const c = (await game.careerBoard(pid)).find((x) => x.unlocked)!;
    let run = await game.startShift(pid, c.career.id);
    while (run.position < run.items.length) {
      await game.answer(run.id, right(run.items[run.position].item!), 2000);
      run = await game.run(run.id);
    }
    // App closed before complete(): the same run comes back and can be finished.
    const again = await game.startShift(pid, c.career.id);
    expect(again.id).toBe(run.id);
    const repaired = await game.repairRun(run.id);
    expect(repaired!.position).toBe(repaired!.items.length);
    const res = await game.complete(run.id);
    expect(res.payslip!.paidCents).toBeGreaterThan(0);
    expect((await game.startShift(pid, c.career.id)).id).not.toBe(run.id);
  });

  it('stopping a life mission while its last answer saves never gives both the item and the refund', async () => {
    const pid = await onboard(() => true);
    const states = await game.states(pid);
    for (const id of ['g4.money', 'g4.mul2x1', 'g4.compare']) await game.db.skillStates.put({ ...states[id], status: 'presumed', profileId: pid });
    await game.db.transactions.add({ profileId: pid, amountCents: 200000, kind: 'bonus', ref: 'test', ts: now });
    const coupe = (await game.lifeGoals(pid)).find((g) => g.mission.id === 'car')!.tiers.find((t) => t.listing.item.id === 'car-coupe')!;
    let run = await game.startLifeMission(pid, 'car', coupe.listing.key);
    while (run.position < run.items.length - 1) {
      await game.answer(run.id, right(run.items[run.position].item!), 2000);
      run = await game.run(run.id);
    }
    await Promise.allSettled([game.answer(run.id, right(run.items[run.position].item!), 2000), game.abandonRun(run.id)]);
    await game.complete(run.id).catch(() => undefined);
    const owned = (await game.inventory(pid)).some((i) => i.itemId === 'car-coupe');
    const balance = await game.balance(pid);
    expect(balance + (owned ? coupe.priceCents : 0)).toBe(200000);
  });

  it('a double tap on Buy pays only once', async () => {
    const pid = await onboard(() => true);
    const tee = (await game.shop(pid)).listings.find((l) => l.item.id === 'tshirt')!;
    await game.db.transactions.add({ profileId: pid, amountCents: tee.priceCents + 500, kind: 'bonus', ref: 'test', ts: now });
    const results = await Promise.all([game.buy(pid, tee.key), game.buy(pid, tee.key)]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(await game.balance(pid)).toBe(500);
  });

  it('a double tap on Start reserves a life mission only once', async () => {
    const pid = await onboard(() => true);
    const states = await game.states(pid);
    for (const id of ['g4.money', 'g4.mul2x1', 'g4.compare']) await game.db.skillStates.put({ ...states[id], status: 'presumed', profileId: pid });
    await game.db.transactions.add({ profileId: pid, amountCents: 300000, kind: 'bonus', ref: 'test', ts: now });
    const coupe = (await game.lifeGoals(pid)).find((g) => g.mission.id === 'car')!.tiers.find((t) => t.listing.item.id === 'car-coupe')!;
    const [a, b] = await Promise.all([game.startLifeMission(pid, 'car', coupe.listing.key), game.startLifeMission(pid, 'car', coupe.listing.key)]);
    expect(a.id).toBe(b.id);
    expect(await game.balance(pid)).toBe(300000 - coupe.priceCents);
  });

  it('an unfinished parent re-run is stopped when a shift starts, restoring the old placement', async () => {
    const pid = await onboard(() => true);
    const before = await game.profile(pid);
    expect(before.placementPhase).toBe('inShift');
    await game.startPlacementSitting(pid, 'rerun');
    expect((await game.profile(pid)).placementPhase).toBe('rerun');
    expect(await game.activeRun(pid)).toBeUndefined();
    const c = (await game.careerBoard(pid)).find((x) => x.unlocked)!;
    const run = await game.startShift(pid, c.career.id);
    const after = await game.profile(pid);
    expect(after.placementPhase).toBe('inShift');
    expect(run.items.some((i) => i.slot === 'placement')).toBe(true);
    expect(await game.activePlacementRun(pid)).toBeUndefined();
  });
});

describe('second review fixes', () => {
  it('importing a backup never touches another profile', async () => {
    const x = await onboard(() => true);
    const y = await onboard(() => true);
    const cx = (await game.careerBoard(x)).find((c) => c.unlocked)!;
    const cy = (await game.careerBoard(y)).find((c) => c.unlocked)!;
    await playShift(x, cx.career.id);
    await playShift(y, cy.career.id);
    await playShift(y, cy.career.id);
    const yBalance = await game.balance(y);
    const yAttempts = await game.db.attempts.where('profileId').equals(y).count();
    const json = await game.exportProfile(x);
    // A fresh device where only Y played, with X imported on top.
    const other = new Game(new GameDB(`other-${++n}`), mathsG4, () => now);
    await other.importProfile(await game.exportProfile(y));
    await other.importProfile(json);
    expect(await other.balance(y)).toBe(yBalance);
    expect(await other.db.attempts.where('profileId').equals(y).count()).toBe(yAttempts);
    expect(await other.balance(x)).toBe(await game.balance(x));
  });

  it('a bad inflation setting cannot make prices NaN or let a purchase through', async () => {
    const pid = await onboard(() => true);
    const s = await game.settings();
    await game.saveSettings({ economy: { ...s.economy, inflationPctPer30Days: Number('2%') } });
    const tee = (await game.shop(pid)).listings.find((l) => l.item.id === 'tshirt')!;
    expect(Number.isFinite(tee.priceCents)).toBe(true);
    expect((await game.buy(pid, tee.key)).ok).toBe(false);
    expect(await game.balance(pid)).toBe(0);
  });

  it('stopping a re-run restores the skill states too', async () => {
    const pid = await onboard(() => true);
    const before = await game.states(pid);
    let run = await game.startPlacementSitting(pid, 'rerun');
    for (let i = 0; i < 4; i++) {
      await game.answer(run.id, wrong(run.items[run.position].item!), 2000);
      run = await game.run(run.id);
    }
    await game.abandonRun(run.id);
    const after = await game.states(pid);
    for (const id of Object.keys(before)) expect(after[id].status, id).toBe(before[id].status);
    expect((await game.profile(pid)).placementPhase).toBe('inShift');
  });

  it('a double tap on Start a shift opens one shift', async () => {
    const pid = await onboard(() => true);
    const c = (await game.careerBoard(pid)).find((x) => x.unlocked)!;
    const [a, b] = await Promise.all([game.startShift(pid, c.career.id), game.startShift(pid, c.career.id)]);
    expect(a.id).toBe(b.id);
    const open = await game.db.shifts.where('[profileId+status]').equals([pid, 'inProgress']).toArray();
    expect(open.filter((r) => r.kind === 'shift')).toHaveLength(1);
  });

  it('two answers to the same item count once', async () => {
    const pid = await onboard(() => true);
    const c = (await game.careerBoard(pid)).find((x) => x.unlocked)!;
    const run = await game.startShift(pid, c.career.id);
    const item = run.items[0].item!;
    const results = await Promise.allSettled([game.answer(run.id, right(item), 1000), game.answer(run.id, right(item), 1000)]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(await game.db.attempts.where('shiftId').equals(run.id).count()).toBe(1);
  });

  it('a placement question left open in a shift does not feed a finished placement', async () => {
    const pid = await onboard(() => true);
    const c = (await game.careerBoard(pid)).find((x) => x.unlocked)!;
    let run = await game.startShift(pid, c.career.id);
    while (run.items[run.position].slot !== 'placement') {
      await game.answer(run.id, right(run.items[run.position].item!), 1000);
      run = await game.run(run.id);
    }
    // Placement finishes elsewhere (e.g. a completed parent re-run).
    const p = await game.profile(pid);
    await game.db.profiles.update(pid, { placementPhase: 'done' });
    const used = p.placement!.itemsUsed;
    await game.answer(run.id, right(run.items[run.position].item!), 1000);
    expect((await game.profile(pid)).placement!.itemsUsed).toBe(used);
  });

  it('a placement sitting interrupted between writes gets its next question back', async () => {
    const p = await game.createProfile('Kim', '🧑');
    let run = await game.startPlacementSitting(p.id, 'round1');
    await game.answer(run.id, right(run.items[0].item!), 1000);
    run = await game.run(run.id);
    // Simulate the old crash window: position moved but no next question saved.
    await game.db.shifts.put({ ...run, items: run.items.slice(0, run.position) });
    const repaired = await game.repairRun(run.id);
    expect(repaired!.items[repaired!.position]?.item).toBeTruthy();
  });

  it('starting round 1 again returns the open sitting', async () => {
    const p = await game.createProfile('Lee', '🧑');
    const a = await game.startPlacementSitting(p.id, 'round1');
    await game.answer(a.id, right(a.items[0].item!), 1000);
    const b = await game.startPlacementSitting(p.id, 'round1');
    expect(b.id).toBe(a.id);
  });
});
