import type { InputMode, SkillId, TopicPack } from './types';
import type { SkillGraph } from './graph';
import type { SkillState } from './mastery';

/**
 * Placement (PRD 4.2): binary search along each prerequisite chain of a strand.
 * Round 1 runs in onboarding (Number and Money, max 12 items). The rest runs inside shifts
 * through the placement slot. A re-run is a single sitting over every strand.
 */
export type PlacementMode = 'round1' | 'inShift' | 'rerun';

export interface ChainState {
  strand: string;
  skills: SkillId[];
  lo: number;
  hi: number;
}

export interface PlacementState {
  mode: PlacementMode;
  itemsUsed: number; // total items across round 1 and in-shift placement
  sittingUsed: number; // items in the current sitting (round 1 or re-run)
  chains: ChainState[];
  tested: Record<SkillId, 'pass' | 'fail'>;
  marks: Record<SkillId, 'presumed' | 'learning'>;
  pending?: { skillId: SkillId; first: boolean };
  wrongStreak: Record<string, number>;
  stoppedStrands: string[];
  done: boolean;
}

export const PLACEMENT_LIMITS = { total: 30, roundOne: 12 };

export interface PlacementContext {
  pack: TopicPack;
  graph: SkillGraph;
  /** Skills placed first: Junior skills of the careers in play. */
  prioritySkills: SkillId[];
}

function strandsFor(mode: PlacementMode, pack: TopicPack): string[] {
  const all = [...new Set(pack.skills.filter((s) => s.grade === 4).map((s) => s.strand))];
  if (mode === 'rerun') return all;
  if (mode === 'round1') return all.filter((s) => pack.roundOneStrands.includes(s));
  return all.filter((s) => !pack.roundOneStrands.includes(s));
}

export function startPlacement(mode: PlacementMode, ctx: PlacementContext, prev?: PlacementState): PlacementState {
  const chains: ChainState[] = [];
  for (const strand of strandsFor(mode, ctx.pack)) {
    for (const skills of ctx.graph.chains(strand)) chains.push({ strand, skills, lo: 0, hi: skills.length - 1 });
  }
  return {
    mode,
    itemsUsed: mode === 'rerun' ? 0 : prev?.itemsUsed ?? 0,
    sittingUsed: 0,
    chains,
    tested: {},
    marks: {},
    wrongStreak: {},
    stoppedStrands: [],
    done: chains.length === 0,
  };
}

function sittingCap(st: PlacementState): number {
  if (st.mode === 'round1') return PLACEMENT_LIMITS.roundOne;
  return PLACEMENT_LIMITS.total;
}

function budgetLeft(st: PlacementState): boolean {
  if (st.mode === 'rerun') return st.sittingUsed < PLACEMENT_LIMITS.total;
  return st.itemsUsed < PLACEMENT_LIMITS.total && st.sittingUsed < sittingCap(st);
}

/** Narrow a chain's window past nodes that are already classified. */
function settle(chain: ChainState, st: PlacementState) {
  let moved = true;
  while (moved && chain.lo <= chain.hi) {
    moved = false;
    const lo = chain.skills[chain.lo];
    const hi = chain.skills[chain.hi];
    if (st.marks[lo] === 'presumed') {
      chain.lo++;
      moved = true;
    } else if (hi !== undefined && st.marks[hi] === 'learning') {
      chain.hi--;
      moved = true;
    }
  }
}

function chainOpen(chain: ChainState, st: PlacementState): boolean {
  settle(chain, st);
  return chain.lo <= chain.hi && !st.stoppedStrands.includes(chain.strand);
}

/** The next skill to test, or null when this sitting (or the whole placement) is over. */
export function nextPlacementSkill(st: PlacementState, ctx: PlacementContext): SkillId | null {
  if (st.done) return null;
  if (st.pending) return st.pending.skillId;
  if (!budgetLeft(st)) return null;
  const open = st.chains.filter((c) => chainOpen(c, st));
  if (open.length === 0) return null;
  const priority = ctx.prioritySkills;
  // Chains holding an untested priority skill go first, and that skill is probed first.
  for (const p of priority) {
    if (st.marks[p]) continue;
    const c = open.find((ch) => ch.skills.slice(ch.lo, ch.hi + 1).includes(p));
    if (c) return p;
  }
  const c = open[0];
  const mid = Math.floor((c.lo + c.hi) / 2);
  return c.skills[mid];
}

export interface PlacementAnswer {
  skillId: SkillId;
  correct: boolean;
  slow: boolean; // over the fluency threshold (only matters for skills that have one)
  inputMode: InputMode;
}

function markPass(st: PlacementState, ctx: PlacementContext, id: SkillId) {
  st.tested[id] = 'pass';
  st.marks[id] = 'presumed';
  for (const a of ctx.graph.ancestors(id)) {
    const sk = ctx.graph.byId.get(a)!;
    if (sk.grade === 4 && st.tested[a] !== 'fail') st.marks[a] = 'presumed';
  }
  st.wrongStreak[ctx.graph.byId.get(id)!.strand] = 0;
}

function markFail(st: PlacementState, ctx: PlacementContext, id: SkillId) {
  st.tested[id] = 'fail';
  st.marks[id] = 'learning';
  const strand = ctx.graph.byId.get(id)!.strand;
  for (const d of ctx.graph.descendants(id)) {
    const sk = ctx.graph.byId.get(d)!;
    // Descendants are marked only inside the skill's own strand; other strands stay unplaced.
    if (sk.grade === 4 && sk.strand === strand && st.tested[d] !== 'pass') st.marks[d] = 'learning';
  }
  st.wrongStreak[strand] = (st.wrongStreak[strand] ?? 0) + 1;
  if (st.wrongStreak[strand] >= 3) {
    st.stoppedStrands.push(strand);
    for (const sk of ctx.pack.skills) if (sk.grade === 4 && sk.strand === strand && !st.marks[sk.id]) st.marks[sk.id] = 'learning';
  }
}

function inStrandDescendants(ctx: PlacementContext, id: SkillId): number {
  const strand = ctx.graph.byId.get(id)!.strand;
  return [...ctx.graph.descendants(id)].filter((d) => {
    const s = ctx.graph.byId.get(d)!;
    return s.grade === 4 && s.strand === strand;
  }).length;
}

export function answerPlacement(prev: PlacementState, ctx: PlacementContext, ans: PlacementAnswer): PlacementState {
  const st: PlacementState = structuredClone(prev);
  st.itemsUsed++;
  st.sittingUsed++;
  const skill = ctx.graph.byId.get(ans.skillId)!;
  const timed = !!skill.fluencyThresholdMs;
  const choice = ans.inputMode === 'choice';

  if (st.pending && st.pending.skillId === ans.skillId) {
    // Second item decides. Choice and slow-fact skills need both right; a wrong first answer
    // on a skill with many dependants is forgiven if the second is right (a slip).
    const firstCorrect = st.pending.first;
    st.pending = undefined;
    const pass = firstCorrect ? ans.correct && !(timed && ans.slow) : ans.correct && !choice;
    if (pass) markPass(st, ctx, ans.skillId);
    else markFail(st, ctx, ans.skillId);
  } else {
    const needSecond =
      (ans.correct && choice) ||
      (ans.correct && timed && ans.slow) ||
      (!ans.correct && inStrandDescendants(ctx, ans.skillId) > 2);
    if (needSecond && budgetLeft(st)) {
      st.pending = { skillId: ans.skillId, first: ans.correct };
    } else if (ans.correct && !(timed && ans.slow) && !choice) {
      markPass(st, ctx, ans.skillId);
    } else {
      // No room for a second item: an ambiguous result is set one skill lower.
      markFail(st, ctx, ans.skillId);
    }
  }
  for (const c of st.chains) settle(c, st);
  if (!st.pending && st.chains.every((c) => !chainOpen(c, st))) st.done = true;
  return st;
}

/** Finish a sitting. When the overall budget is spent, every unplaced skill in scope becomes learning. */
export function closePlacement(prev: PlacementState, _ctx: PlacementContext): PlacementState {
  const st: PlacementState = structuredClone(prev);
  st.pending = undefined;
  const exhausted = st.mode === 'rerun' || st.itemsUsed >= PLACEMENT_LIMITS.total || st.chains.every((c) => !chainOpen(c, st));
  if (exhausted) {
    for (const c of st.chains) for (const id of c.skills) if (!st.marks[id]) st.marks[id] = 'learning';
    st.done = true;
  }
  return st;
}

/**
 * Apply placement marks to skill states. Mastered skills are never touched. A re-run may move
 * learning up to presumed and presumed down to learning.
 */
export function applyPlacement(
  states: Record<SkillId, SkillState>,
  st: PlacementState,
  ctx: PlacementContext,
): Record<SkillId, SkillState> {
  const out = { ...states };
  for (const [id, mark] of Object.entries(st.marks)) {
    const cur = out[id];
    if (!cur || cur.status === 'mastered') continue;
    if (st.mode !== 'rerun' && cur.placed && cur.status !== 'unseen') continue;
    const skill = ctx.graph.byId.get(id)!;
    out[id] = {
      ...cur,
      status: mark,
      placed: true,
      difficulty: mark === 'presumed' ? skill.difficultyLevels : Math.min(cur.difficulty || 1, skill.difficultyLevels),
    };
  }
  return out;
}

/** Order for in-shift placement: Junior skills of locked careers first, then everything else. */
export function placementPriority(pack: TopicPack, states: Record<SkillId, SkillState>): SkillId[] {
  const juniors = pack.careers.map((c) => c.ranks[0].requiredSkills).flat();
  const locked = juniors.filter((id) => states[id]?.status === 'unseen');
  const rest = juniors.filter((id) => !locked.includes(id));
  return [...new Set([...locked, ...rest])];
}
