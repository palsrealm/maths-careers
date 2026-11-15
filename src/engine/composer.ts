import type { Career, Rng, SkillId } from './types';
import type { SkillGraph } from './graph';
import { isSatisfied, type SkillState, type Slot } from './mastery';
import { rankPathSkills, type States } from './careers';

export interface PlannedItem {
  slot: Slot;
  skillId: SkillId | null; // null = placement item, chosen at run time by the placement session
  difficulty: number;
}

export interface ComposeInput {
  graph: SkillGraph;
  states: States;
  career: Career;
  rankIndex: number;
  placementActive: boolean;
  /** Foundation skills queued for a probe (gap repair), in priority order. */
  probes: SkillId[];
  rng: Rng;
  now: number;
}

export const SHIFT_TARGETS = { size: 15, frontier: 9, review: 4, stretch: 2, placement: 2, perSkill: 4, foundation: 3 };

const prereqsMet = (graph: SkillGraph, states: States, id: SkillId) =>
  graph.byId.get(id)!.prerequisites.every((p) => isSatisfied(states[p]?.status));

const st = (states: States, id: SkillId): SkillState | undefined => states[id];

/** Frontier skills for this career in priority order (PRD 4.4). */
export function frontierSkills(input: Pick<ComposeInput, 'graph' | 'states' | 'career' | 'rankIndex'>): SkillId[] {
  const { graph, states, career, rankIndex } = input;
  const out: SkillId[] = [];
  const add = (id: SkillId) => {
    if (!out.includes(id) && st(states, id)?.status === 'learning' && prereqsMet(graph, states, id)) out.push(id);
  };
  // 1. Demoted skills of ranks already reached.
  for (let r = 0; r <= rankIndex && r < career.ranks.length; r++) career.ranks[r].requiredSkills.forEach(add);
  // 2. The lowest unreached rank's skills, then their missing prerequisites, then the next rank's.
  for (let r = Math.max(0, rankIndex + 1); r < career.ranks.length; r++) {
    const unmet = career.ranks[r].requiredSkills.filter((id) => !isSatisfied(st(states, id)?.status));
    unmet.forEach(add);
    for (const id of unmet) {
      const anc = [...graph.ancestors(id)].sort((a, b) => graph.topoOrder.indexOf(a) - graph.topoOrder.indexOf(b));
      anc.forEach(add);
    }
  }
  return out;
}

export function composeShift(input: ComposeInput): PlannedItem[] {
  const { graph, states, career, rng, now } = input;
  const T = SHIFT_TARGETS;
  const plan: PlannedItem[] = [];
  const count = new Map<SkillId, number>();
  const levels = (id: SkillId) => graph.byId.get(id)!.difficultyLevels;
  const push = (slot: Slot, id: SkillId | null, difficulty: number) => {
    plan.push({ slot, skillId: id, difficulty });
    if (id) count.set(id, (count.get(id) ?? 0) + 1);
  };
  const isFoundation = (id: SkillId) => graph.byId.get(id)!.grade < 4;

  const placementN = input.placementActive ? T.placement : 0;
  let reviewTarget = T.review;
  let stretchTarget = T.stretch;
  // Placement items come out of review and stretch.
  for (let i = 0; i < placementN; i++) {
    if (reviewTarget > 3) reviewTarget--;
    else if (stretchTarget > 1) stretchTarget--;
    else reviewTarget--;
  }

  // Frontier: probes and foundation repair first (max 3), then grade-4 frontier skills.
  const frontier = frontierSkills(input);
  let foundationUsed = 0;
  for (const p of input.probes) {
    if (foundationUsed >= T.foundation || plan.length >= T.frontier) break;
    push('probe', p, 1);
    foundationUsed++;
  }
  for (const id of frontier.filter(isFoundation)) {
    while (foundationUsed < T.foundation && plan.length < T.frontier && (count.get(id) ?? 0) < 2) {
      push('frontier', id, st(states, id)!.difficulty);
      foundationUsed++;
    }
  }
  const core = frontier.filter((id) => !isFoundation(id));
  for (const cap of [3, T.perSkill]) {
    for (const id of core) {
      while (plan.length < T.frontier && (count.get(id) ?? 0) < cap) push('frontier', id, st(states, id)!.difficulty);
    }
  }

  // Review: unconfirmed presumed grade-4 skills (this career's first), then due skills, most overdue first.
  const path = rankPathSkills(career);
  const grade4 = graph.topoOrder.filter((id) => graph.byId.get(id)!.grade === 4);
  const presumed = grade4
    .filter((id) => st(states, id)?.status === 'presumed')
    .sort((a, b) => Number(path.includes(b)) - Number(path.includes(a)));
  const due = grade4
    .filter((id) => st(states, id)?.status === 'mastered' && (st(states, id)!.dueAt ?? 0) <= now)
    .sort((a, b) => (st(states, a)!.dueAt ?? 0) - (st(states, b)!.dueAt ?? 0));
  const reviewPool = [...presumed, ...due];
  const unusedFrontier = T.frontier - plan.length;
  let reviewWanted = reviewTarget + unusedFrontier;
  for (const id of reviewPool) {
    if (reviewWanted <= 0) break;
    push('review', id, levels(id));
    reviewWanted--;
  }

  // Stretch: placed learning skills whose prerequisites are not all met yet.
  const blocked = graph.topoOrder
    .filter((id) => graph.byId.get(id)!.grade === 4 && st(states, id)?.status === 'learning' && !prereqsMet(graph, states, id))
    .sort((a, b) => Number(path.includes(b)) - Number(path.includes(a)));
  let stretchWanted = stretchTarget + reviewWanted;
  for (const id of blocked) {
    if (stretchWanted <= 0) break;
    push('stretch', id, 1);
    stretchWanted--;
  }

  // Backfill at normal pay: more frontier (up to the per-skill cap), then mastered skills
  // least recently seen, then any frontier skill from another career.
  const size = T.size - placementN;
  for (const id of core) {
    while (plan.length < size && (count.get(id) ?? 0) < T.perSkill) push('frontier', id, st(states, id)!.difficulty);
  }
  const lru = grade4
    .filter((id) => st(states, id)?.status === 'mastered')
    .sort((a, b) => Number(path.includes(b)) - Number(path.includes(a)) || (st(states, a)!.lastSeenAt ?? 0) - (st(states, b)!.lastSeenAt ?? 0));
  for (const id of lru) {
    if (plan.length >= size) break;
    if ((count.get(id) ?? 0) < 2) push('review', id, levels(id));
  }
  const globalFrontier = grade4.filter((id) => st(states, id)?.status === 'learning' && prereqsMet(graph, states, id));
  for (const id of globalFrontier) {
    while (plan.length < size && (count.get(id) ?? 0) < T.perSkill) push('frontier', id, st(states, id)!.difficulty);
  }
  // Last resort: repeat this career's satisfied skills as review.
  const fallback = [...path, ...grade4];
  for (let i = 0; plan.length < size && i < 200; i++) {
    const id = fallback[i % fallback.length];
    if (st(states, id) && st(states, id)!.status !== 'unseen') push('review', id, levels(id));
  }

  for (let i = 0; i < placementN; i++) push('placement', null, 2);
  return rng.shuffle(plan);
}
