import type { InputMode, Skill, SkillId } from './types';
import { DAY_MS, dayKey } from './time';

export type SkillStatus = 'unseen' | 'presumed' | 'learning' | 'mastered';
export type Slot = 'frontier' | 'review' | 'stretch' | 'placement' | 'probe' | 'mission';

export interface CountedAttempt {
  correct: boolean;
  score: number;
  maxScore: number;
  day: string;
  top: boolean; // at the skill's top difficulty
}

export interface SkillState {
  skillId: SkillId;
  status: SkillStatus;
  placed: boolean;
  difficulty: number;
  correctStreak: number;
  /** Last N counted attempts (retries, stretch and placement items excluded). */
  recent: CountedAttempt[];
  lastSeenAt?: number;
  reviewIntervalDays: number;
  dueAt?: number;
  lastProbedShift?: number;
  seenSeeds: number[];
  /** Foundation repair: consecutive correct answers and the shifts they came from. */
  foundationStreak: { count: number; shifts: string[] };
}

export interface MasteryConfig {
  window: number;
  thresholdRatio: number; // share of the window's maximum score needed (0.8 → 4.0 of 5.0, 3.0 of 3.75)
  minDays: number;
  minTopDifficulty: number;
  slowScore: number;
  choiceScore: number;
  reviewIntervals: number[];
  demoteWrongOfLast3: number;
  gapWrongOfLast5: number;
  foundationStreak: number;
  foundationShifts: number;
  probeCooldownShifts: number;
}

export const defaultMasteryConfig: MasteryConfig = {
  window: 5,
  thresholdRatio: 0.8,
  minDays: 2,
  minTopDifficulty: 2,
  slowScore: 0.5,
  choiceScore: 0.75,
  reviewIntervals: [1, 2, 4, 8, 16],
  demoteWrongOfLast3: 2,
  gapWrongOfLast5: 3,
  foundationStreak: 3,
  foundationShifts: 2,
  probeCooldownShifts: 3,
};

export function newSkillState(skill: Skill, status: SkillStatus = 'unseen'): SkillState {
  return {
    skillId: skill.id,
    status,
    placed: status !== 'unseen',
    difficulty: 1,
    correctStreak: 0,
    recent: [],
    reviewIntervalDays: 1,
    seenSeeds: [],
    foundationStreak: { count: 0, shifts: [] },
  };
}

export interface AttemptInput {
  correct: boolean;
  responseMs: number;
  inputMode: InputMode;
  difficulty: number;
  slot: Slot;
  isRetry: boolean;
  seed: number;
  now: number;
  shiftId?: string;
}

export type MasteryEvent =
  | { type: 'mastered'; skillId: SkillId }
  | { type: 'confirmed'; skillId: SkillId }
  | { type: 'demoted'; skillId: SkillId }
  | { type: 'foundationRepaired'; skillId: SkillId }
  | { type: 'gapTrigger'; skillId: SkillId };

export function scoreAttempt(skill: Skill, a: Pick<AttemptInput, 'correct' | 'responseMs' | 'inputMode'>, cfg: MasteryConfig) {
  const maxScore = a.inputMode === 'choice' ? cfg.choiceScore : 1;
  if (!a.correct) return { score: 0, maxScore };
  if (a.inputMode === 'choice') return { score: cfg.choiceScore, maxScore };
  if (skill.fluencyThresholdMs && a.responseMs > skill.fluencyThresholdMs) return { score: cfg.slowScore, maxScore };
  return { score: 1, maxScore };
}

/** Mastery rule (4.1): the last N counted attempts reach 80% of their maximum, over 2+ days, 2+ at top difficulty. */
export function meetsMastery(recent: CountedAttempt[], cfg: MasteryConfig): boolean {
  if (recent.length < cfg.window) return false;
  const w = recent.slice(-cfg.window);
  const sum = w.reduce((s, a) => s + a.score, 0);
  const max = w.reduce((s, a) => s + a.maxScore, 0);
  const days = new Set(w.map((a) => a.day)).size;
  const top = w.filter((a) => a.top).length;
  return sum + 1e-9 >= cfg.thresholdRatio * max && days >= cfg.minDays && top >= cfg.minTopDifficulty;
}

function setReview(s: SkillState, intervalDays: number, now: number) {
  s.reviewIntervalDays = intervalDays;
  s.dueAt = now + intervalDays * DAY_MS;
}

/** Record one attempt and apply every status rule. Returns a new state plus events. */
export function recordAttempt(
  prev: SkillState,
  skill: Skill,
  a: AttemptInput,
  cfg: MasteryConfig = defaultMasteryConfig,
): { state: SkillState; events: MasteryEvent[] } {
  const s: SkillState = {
    ...prev,
    recent: prev.recent.slice(),
    seenSeeds: prev.seenSeeds.includes(a.seed) ? prev.seenSeeds : [...prev.seenSeeds, a.seed],
    foundationStreak: { count: prev.foundationStreak.count, shifts: prev.foundationStreak.shifts.slice() },
  };
  const events: MasteryEvent[] = [];
  s.lastSeenAt = a.now;

  // Difficulty within a skill: up after 2 correct in a row, down after a wrong answer (stored per skill).
  if (a.slot === 'frontier' || a.slot === 'mission' || a.slot === 'probe') {
    if (a.correct) {
      s.correctStreak += 1;
      if (s.correctStreak >= 2 && s.difficulty < skill.difficultyLevels) {
        s.difficulty += 1;
        s.correctStreak = 0;
      }
    } else {
      s.correctStreak = 0;
      s.difficulty = Math.max(1, s.difficulty - 1);
    }
  }

  // Retries, stretch and placement items never count toward mastery, demotion or the gap trigger.
  if (a.isRetry || a.slot === 'stretch' || a.slot === 'placement') return { state: s, events };

  const { score, maxScore } = scoreAttempt(skill, a, cfg);
  s.recent.push({ correct: a.correct, score, maxScore, day: dayKey(a.now), top: a.difficulty >= skill.difficultyLevels });
  if (s.recent.length > cfg.window) s.recent.splice(0, s.recent.length - cfg.window);

  const foundation = skill.grade < 4;

  if (s.status === 'presumed' && !foundation) {
    // The first review item of a presumed grade-4 skill decides it.
    if (a.correct) {
      s.status = 'mastered';
      setReview(s, cfg.reviewIntervals[0], a.now);
      events.push({ type: 'confirmed', skillId: s.skillId });
    } else {
      s.status = 'learning';
      s.dueAt = undefined;
      events.push({ type: 'demoted', skillId: s.skillId });
    }
  } else if (s.status === 'learning' && foundation) {
    if (a.correct) {
      s.foundationStreak.count += 1;
      if (a.shiftId && !s.foundationStreak.shifts.includes(a.shiftId)) s.foundationStreak.shifts.push(a.shiftId);
      if (s.foundationStreak.count >= cfg.foundationStreak && s.foundationStreak.shifts.length >= cfg.foundationShifts) {
        s.status = 'presumed';
        s.foundationStreak = { count: 0, shifts: [] };
        events.push({ type: 'foundationRepaired', skillId: s.skillId });
      }
    } else {
      s.foundationStreak = { count: 0, shifts: [] };
    }
  } else if ((s.status === 'learning' || s.status === 'unseen') && !foundation) {
    s.status = 'learning';
    s.placed = true;
    if (meetsMastery(s.recent, cfg)) {
      s.status = 'mastered';
      setReview(s, cfg.reviewIntervals[0], a.now);
      events.push({ type: 'mastered', skillId: s.skillId });
    }
  } else if (s.status === 'mastered') {
    const wasDue = s.dueAt === undefined || a.now >= s.dueAt;
    if (a.correct && wasDue) {
      const idx = cfg.reviewIntervals.indexOf(s.reviewIntervalDays);
      const next = cfg.reviewIntervals[Math.min(cfg.reviewIntervals.length - 1, idx + 1)] ?? cfg.reviewIntervals[0];
      setReview(s, next, a.now);
    } else if (!a.correct) {
      setReview(s, cfg.reviewIntervals[0], a.now);
    }
  }

  // Demotion: a mastered or presumed skill drops to learning if 2 of its last 3 attempts are wrong.
  if (s.status === 'mastered' || (s.status === 'presumed' && foundation)) {
    const last3 = s.recent.slice(-3);
    if (last3.length === 3 && last3.filter((x) => !x.correct).length >= cfg.demoteWrongOfLast3) {
      s.status = 'learning';
      s.dueAt = undefined;
      events.push({ type: 'demoted', skillId: s.skillId });
    }
  }

  // Gap-repair trigger: a grade-4 skill with 3 wrong in its last 5 counted attempts.
  if (!foundation) {
    const last5 = s.recent.slice(-5);
    if (last5.filter((x) => !x.correct).length >= cfg.gapWrongOfLast5) events.push({ type: 'gapTrigger', skillId: s.skillId });
  }

  return { state: s, events };
}

export const isSatisfied = (st: SkillStatus | undefined) => st === 'presumed' || st === 'mastered';
