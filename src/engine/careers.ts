import type { Career, SkillId, TopicPack } from './types';
import { isSatisfied, type SkillState } from './mastery';

export type States = Record<SkillId, SkillState>;

/** Highest rank whose skills, and all lower ranks' skills, are presumed or mastered; -1 = not unlocked. */
export function computedRankIndex(career: Career, states: States): number {
  let rank = -1;
  for (let i = 0; i < career.ranks.length; i++) {
    if (career.ranks[i].requiredSkills.every((id) => isSatisfied(states[id]?.status))) rank = i;
    else break;
  }
  return rank;
}

export interface CareerProgressLite {
  careerId: string;
  unlocked: boolean;
  rank: number; // -1 = locked
  missionsCompleted: string[];
}

/** A rank, once reached, is never lost; an unlocked career is always at least Junior. */
export function effectiveRank(career: Career, states: States, stored?: CareerProgressLite): number {
  const computed = computedRankIndex(career, states);
  const floor = stored?.unlocked ? Math.max(0, stored.rank) : -1;
  return Math.max(computed, floor);
}

export function rankPathSkills(career: Career): SkillId[] {
  return [...new Set(career.ranks.flatMap((r) => r.requiredSkills))];
}

/** Review rate applies only when every rank-path skill is mastered (presumed does not count). */
export function rankPathMastered(career: Career, states: States): boolean {
  return rankPathSkills(career).every((id) => states[id]?.status === 'mastered');
}

export function interestScore(tags: string[], interests: string[]): number {
  return tags.filter((t) => interests.includes(t)).length;
}

/** Two careers to highlight on the job board, from the interest answers. */
export function suggestedCareers(pack: TopicPack, unlockedIds: string[], interests: string[]): string[] {
  const pool = pack.careers.filter((c) => unlockedIds.includes(c.id));
  return pool
    .map((c, i) => ({ id: c.id, score: interestScore(c.interestTags, interests), i }))
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .slice(0, 2)
    .map((x) => x.id);
}

/**
 * Safety net (5.2): at least 2 careers unlocked. Prefer careers whose skills are built
 * (available in the pack), then the interest answers. Returns career ids to force open at Junior.
 */
export function safetyNet(pack: TopicPack, states: States, progress: Record<string, CareerProgressLite>, interests: string[], builtSkills?: Set<SkillId>): string[] {
  const unlocked = pack.careers.filter((c) => effectiveRank(c, states, progress[c.id]) >= 0).map((c) => c.id);
  if (unlocked.length >= 2) return [];
  const candidates = pack.careers
    .filter((c) => !unlocked.includes(c.id))
    .map((c, i) => ({
      c,
      built: builtSkills ? c.ranks[0].requiredSkills.every((id) => builtSkills.has(id)) : true,
      score: interestScore(c.interestTags, interests),
      i,
    }))
    .sort((a, b) => Number(b.built) - Number(a.built) || b.score - a.score || a.i - b.i);
  return candidates.slice(0, 2 - unlocked.length).map((x) => x.c.id);
}

/** Career missions open at Senior when their skills are presumed or mastered, with at most one still learning. */
export function missionAvailable(career: Career, missionId: string, rank: number, states: States): boolean {
  const m = career.missions.find((x) => x.id === missionId);
  if (!m || rank < 2) return false;
  const ids = [...new Set(m.steps.map((s) => s.skillId))];
  const learning = ids.filter((id) => states[id]?.status === 'learning').length;
  const unmet = ids.filter((id) => !isSatisfied(states[id]?.status) && states[id]?.status !== 'learning').length;
  return unmet === 0 && learning <= 1;
}
