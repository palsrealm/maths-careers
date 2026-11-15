import { describe, expect, it } from 'vitest';
import { mathsG4 } from '../src/packs/maths-g4';
import { stubPack } from '../src/packs/stub';
import { buildGraph } from '../src/engine/graph';
import { defaultMasteryConfig, newSkillState, recordAttempt, type AttemptInput, type SkillState } from '../src/engine/mastery';
import { DAY_MS } from '../src/engine/time';

const g = buildGraph(mathsG4);
const skill = (id: string) => g.byId.get(id)!;
const T0 = new Date(2026, 10, 16, 10).getTime();

function run(s: SkillState, id: string, attempts: Partial<AttemptInput>[]) {
  const events: string[] = [];
  for (const a of attempts) {
    const r = recordAttempt(s, skill(id), { correct: true, responseMs: 2000, inputMode: 'numpad', difficulty: s.difficulty, slot: 'frontier', isRetry: false, seed: Math.random(), now: T0, ...a });
    s = r.state;
    events.push(...r.events.map((e) => e.type));
  }
  return { s, events };
}

describe('mastery (4.1)', () => {
  it('a perfect learner masters a 3-level skill in 6 attempts over 2 days', () => {
    let s = newSkillState(skill('g4.add4'), 'learning');
    const out: string[] = [];
    for (let i = 0; i < 6; i++) {
      const r = run(s, 'g4.add4', [{ now: T0 + (i >= 3 ? DAY_MS : 0) }]);
      s = r.s;
      out.push(s.status);
    }
    expect(out.slice(0, 5).every((x) => x === 'learning')).toBe(true);
    expect(s.status).toBe('mastered');
  });

  it('a choice-only skill can be mastered (threshold 80% of 3.75)', () => {
    let s = newSkillState(skill('g4.compare'), 'learning');
    for (let i = 0; i < 6; i++) s = run(s, 'g4.compare', [{ inputMode: 'choice', now: T0 + (i >= 3 ? DAY_MS : 0) }]).s;
    expect(s.status).toBe('mastered');
  });

  it('every grade-4 skill can be mastered by a perfect learner', () => {
    for (const sk of mathsG4.skills.filter((x) => x.grade === 4)) {
      let s = newSkillState(sk, 'learning');
      for (let i = 0; i < 2 * (sk.difficultyLevels - 1) + 2; i++) {
        s = recordAttempt(s, sk, { correct: true, responseMs: 1000, inputMode: sk.inputModes[0], difficulty: s.difficulty, slot: 'frontier', isRetry: false, seed: i, now: T0 + (i % 2) * DAY_MS }).state;
      }
      expect(s.status, sk.id).toBe('mastered');
    }
  });

  it('needs 2 distinct days', () => {
    let s = newSkillState(skill('g4.add4'), 'learning');
    for (let i = 0; i < 10; i++) s = run(s, 'g4.add4', [{}]).s;
    expect(s.status).toBe('learning');
  });

  it('slow fact answers score 0.5 and do not master', () => {
    let s = newSkillState(skill('g4.mulfacts'), 'learning');
    for (let i = 0; i < 10; i++) s = run(s, 'g4.mulfacts', [{ responseMs: 9000, now: T0 + (i % 2) * DAY_MS }]).s;
    expect(s.status).toBe('learning');
  });

  it('retries, stretch and placement items never count', () => {
    let s = newSkillState(skill('g4.add4'), 'learning');
    s = run(s, 'g4.add4', [{ isRetry: true }, { slot: 'stretch' }, { slot: 'placement' }]).s;
    expect(s.recent).toHaveLength(0);
  });

  it('a presumed skill is decided by its first review item', () => {
    const a = run(newSkillState(skill('g4.round'), 'presumed'), 'g4.round', [{ slot: 'review' }]);
    expect(a.s.status).toBe('mastered');
    const b = run(newSkillState(skill('g4.round'), 'presumed'), 'g4.round', [{ slot: 'review', correct: false }]);
    expect(b.s.status).toBe('learning');
  });

  it('spaced review doubles on a correct due review and resets on a miss', () => {
    let s = run(newSkillState(skill('g4.round'), 'presumed'), 'g4.round', [{ slot: 'review' }]).s;
    expect(s.reviewIntervalDays).toBe(1);
    s = run(s, 'g4.round', [{ slot: 'review', now: T0 + DAY_MS }]).s;
    expect(s.reviewIntervalDays).toBe(2);
    s = run(s, 'g4.round', [{ slot: 'review', now: T0 + 3 * DAY_MS }]).s;
    expect(s.reviewIntervalDays).toBe(4);
    s = run(s, 'g4.round', [{ slot: 'review', now: T0 + 7 * DAY_MS, correct: false }]).s;
    expect(s.reviewIntervalDays).toBe(1);
  });

  it('demotes a mastered skill when 2 of the last 3 are wrong', () => {
    let s = run(newSkillState(skill('g4.round'), 'presumed'), 'g4.round', [{ slot: 'review' }]).s;
    const r = run(s, 'g4.round', [{ correct: false }, { correct: true }, { correct: false }]);
    expect(r.s.status).toBe('learning');
    expect(r.events).toContain('demoted');
  });

  it('fires the gap trigger at 3 wrong in the last 5', () => {
    const r = run(newSkillState(skill('g4.add4'), 'learning'), 'g4.add4', [{ correct: false }, { correct: true }, { correct: false }, { correct: false }]);
    expect(r.events).toContain('gapTrigger');
  });

  it('repairs a foundation skill after 3 correct in a row across 2 shifts', () => {
    let s = newSkillState(skill('f.addsub3'), 'learning');
    s = run(s, 'f.addsub3', [{ shiftId: 'a' }, { shiftId: 'a' }, { shiftId: 'a' }]).s;
    expect(s.status).toBe('learning');
    s = run(s, 'f.addsub3', [{ shiftId: 'b' }]).s;
    expect(s.status).toBe('presumed');
  });

  it('difficulty goes up after 2 correct and down after a miss, and is kept per skill', () => {
    let s = newSkillState(skill('g4.add4'), 'learning');
    s = run(s, 'g4.add4', [{}, {}]).s;
    expect(s.difficulty).toBe(2);
    s = run(s, 'g4.add4', [{ correct: false }]).s;
    expect(s.difficulty).toBe(1);
  });

  it('config holds every threshold', () => {
    expect(defaultMasteryConfig).toMatchObject({ window: 5, minDays: 2, minTopDifficulty: 2, slowScore: 0.5, choiceScore: 0.75 });
  });

  it('runs on the stub spelling pack (framework has no maths code)', () => {
    const sg = buildGraph(stubPack);
    let s = newSkillState(sg.byId.get('spell.cvc')!, 'learning');
    for (let i = 0; i < 4; i++) s = recordAttempt(s, sg.byId.get('spell.cvc')!, { correct: true, responseMs: 1, inputMode: 'numpad', difficulty: s.difficulty, slot: 'frontier', isRetry: false, seed: i, now: T0 + (i % 2) * DAY_MS }).state;
    expect(s.status).toBe('learning');
  });
});
