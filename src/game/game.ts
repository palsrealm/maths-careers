import type { Career, Item, Response, SkillId, TopicPack } from '../engine/types';
import { buildGraph, type SkillGraph } from '../engine/graph';
import { freshSeed, generateItem, hashString, makeRng } from '../engine/rng';
import { defaultMasteryConfig, isSatisfied, newSkillState, recordAttempt, type SkillState, type Slot } from '../engine/mastery';
import { answerPlacement, applyPlacement, closePlacement, nextPlacementSkill, placementPriority, startPlacement, type PlacementContext, type PlacementState } from '../engine/placement';
import { composeShift } from '../engine/composer';
import { effectiveRank, missionAvailable, rankPathMastered, safetyNet, suggestedCareers, type States } from '../engine/careers';
import {
  computePayslip,
  currentPriceForKey,
  dailyCapCents,
  defaultEconomyConfig,
  listingsFor,
  makeLock,
  purchasePrice,
  rankWage,
  type EconomyConfig,
  type Listing,
  type Payslip,
} from '../engine/economy';
import { employeeOfMonthMonths, isPunctualNow, onTimeDays } from '../engine/retention';
import { dayKey, effectiveNow } from '../engine/time';
import type { GameDB, Profile, RunItem, SettingsRow, ShiftRow, TransactionRow } from './db';
import { SCHEMA_VERSION } from './db';

export const SESSION_GAP_MS = 30 * 60 * 1000;

export interface AnswerResult {
  correct: boolean;
  correctAnswer: Item['answer'];
  explanation: string[];
  finished: boolean;
  requeued: boolean;
}

export interface CareerView {
  career: Career;
  unlocked: boolean;
  rank: number;
  suggested: boolean;
  reviewRate: boolean;
  checklist: { skillId: SkillId; name: string; met: boolean; reason: string; assessed: boolean }[];
  nextRank?: { name: string; skills: { skillId: SkillId; name: string; met: boolean }[] };
  missions: { id: string; name: string; emoji: string; available: boolean; completed: boolean; payCents: number }[];
}

export interface CompletionResult {
  payslip?: Payslip;
  promotions: { careerId: string; rankName: string }[];
  unlocked: string[];
  badges: string[];
  purchased?: string;
}

const uid = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

export class Game {
  readonly graph: SkillGraph;
  constructor(
    readonly db: GameDB,
    readonly pack: TopicPack,
    private clock: () => number = () => Date.now(),
  ) {
    this.graph = buildGraph(pack);
  }

  setClock(clock: () => number) {
    this.clock = clock;
  }

  // ---------- basics ----------

  async settings(): Promise<SettingsRow> {
    const s = await this.db.settings.get('global');
    if (s) return { ...s, economy: sanitizeEconomy(s.economy), masteryConfig: { ...defaultMasteryConfig, ...s.masteryConfig } };
    const fresh: SettingsRow = { key: 'global', masteryConfig: defaultMasteryConfig, economy: defaultEconomyConfig };
    await this.db.settings.put(fresh);
    return fresh;
  }

  async saveSettings(patch: Partial<SettingsRow>) {
    const s = await this.settings();
    await this.db.settings.put({ ...s, ...patch, key: 'global' });
  }

  /** The effective clock never runs backwards (device clock changes cannot rewind prices or days). */
  async now(profileId: string): Promise<number> {
    const p = await this.profile(profileId);
    const t = effectiveNow(this.clock(), p.maxSeenTime);
    if (t > p.maxSeenTime) await this.db.profiles.update(profileId, { maxSeenTime: t });
    return t;
  }

  async profile(id: string): Promise<Profile> {
    const p = await this.db.profiles.get(id);
    if (!p) throw new Error(`No profile ${id}`);
    return p;
  }

  async listProfiles(): Promise<Profile[]> {
    return this.db.profiles.toArray();
  }

  async states(profileId: string): Promise<States> {
    const rows = await this.db.skillStates.where('profileId').equals(profileId).toArray();
    const out: States = {};
    for (const r of rows) {
      const { profileId: _p, ...s } = r;
      out[r.skillId] = s;
    }
    return out;
  }

  private async putStates(profileId: string, states: States, only?: SkillId[]) {
    const ids = only ?? Object.keys(states);
    await this.db.skillStates.bulkPut(ids.map((id) => ({ ...states[id], profileId })));
  }

  async progress(profileId: string) {
    const rows = await this.db.careerProgress.where('profileId').equals(profileId).toArray();
    return Object.fromEntries(rows.map((r) => [r.careerId, r]));
  }

  async balance(profileId: string): Promise<number> {
    const tx = await this.db.transactions.where('profileId').equals(profileId).toArray();
    return tx.reduce((s, t) => s + t.amountCents, 0);
  }

  async transactions(profileId: string): Promise<TransactionRow[]> {
    return (await this.db.transactions.where('profileId').equals(profileId).toArray()).sort((a, b) => b.ts - a.ts);
  }

  // ---------- profile and onboarding ----------

  async createProfile(name: string, avatar: string): Promise<Profile> {
    const now = this.clock();
    const p: Profile = {
      id: uid(),
      name,
      avatar,
      interests: [],
      interestAnswers: {},
      createdAt: now,
      packId: this.pack.id,
      packVersion: this.pack.version,
      placementPhase: 'none',
      probes: [],
      shiftCount: 0,
      maxSeenTime: now,
      onboarded: false,
    };
    await this.db.profiles.put(p);
    const states: States = {};
    for (const s of this.pack.skills) states[s.id] = newSkillState(s, s.grade < 4 ? 'presumed' : 'unseen');
    await this.putStates(p.id, states);
    await this.settings();
    return p;
  }

  async saveInterests(profileId: string, answers: Record<string, string[]>) {
    const tags = new Set<string>();
    for (const q of this.pack.story.interestQuestions) {
      for (const optId of answers[q.id] ?? []) q.options.find((o) => o.id === optId)?.tags.forEach((t) => tags.add(t));
    }
    await this.db.profiles.update(profileId, { interestAnswers: answers, interests: [...tags] });
  }

  async updateProfile(profileId: string, patch: Partial<Pick<Profile, 'name' | 'avatar' | 'trialStartAt'>>) {
    await this.db.profiles.update(profileId, patch);
  }

  private placementCtx(states: States): PlacementContext {
    return { pack: this.pack, graph: this.graph, prioritySkills: placementPriority(this.pack, states) };
  }

  /** Round 1 (or a parent re-run) runs as its own sitting with the career guide. */
  async startPlacementSitting(profileId: string, mode: 'round1' | 'rerun'): Promise<ShiftRow> {
    if (mode === 'round1') {
      const open = await this.activePlacementRun(profileId);
      if (open && open.placementMode === 'round1') return open;
    }
    await this.cancelStaleRerun(profileId);
    const p = await this.profile(profileId);
    const states = await this.states(profileId);
    const st = startPlacement(mode, this.placementCtx(states), p.placement);
    const snapshot = mode === 'rerun' ? await this.db.skillStates.where('profileId').equals(profileId).toArray() : undefined;
    await this.db.profiles.update(profileId, {
      placement: st,
      placementPhase: mode,
      beforeRerun: mode === 'rerun' ? { placement: p.placement, placementPhase: p.placementPhase, states: snapshot } : undefined,
    });
    const now = await this.now(profileId);
    const run: ShiftRow = { id: uid(), profileId, kind: 'placement', placementMode: mode, rankIndex: 0, items: [], position: 0, status: 'inProgress', startedAt: now, requeued: [] };
    await this.db.shifts.put(run);
    await this.fillPlacementItem(run, st, profileId);
    return (await this.db.shifts.get(run.id))!;
  }

  private async fillPlacementItem(run: ShiftRow, st: PlacementState, profileId: string): Promise<boolean> {
    const next = await this.nextPlacementItem(run, st, profileId);
    if (!next) return false;
    run.items.push(next);
    await this.saveRun(run);
    return true;
  }

  private async nextPlacementItem(run: ShiftRow, st: PlacementState, profileId: string): Promise<RunItem | null> {
    const states = await this.states(profileId);
    const next = nextPlacementSkill(st, this.placementCtx(states));
    if (!next) return null;
    return { slot: 'placement', item: this.makeItem(next, 2, states, profileId, run.id + run.items.length), isRetry: false };
  }

  isRerun(run: ShiftRow): boolean {
    return run.kind === 'placement' && run.placementMode === 'rerun';
  }

  /** Write a run only while it is still in progress (it may have been stopped or finished elsewhere). */
  private async saveRun(run: ShiftRow): Promise<void> {
    await this.db.transaction('rw', this.db.shifts, async () => {
      const cur = await this.db.shifts.get(run.id);
      if (cur && cur.status !== 'inProgress') throw new Error('Run is not in progress');
      await this.db.shifts.put(run);
    });
  }

  /** Load a run and fix a current slot that has no item yet (e.g. the app closed mid-answer). */
  async repairRun(runId: string): Promise<ShiftRow | undefined> {
    const run = await this.db.shifts.get(runId);
    if (!run || run.status !== 'inProgress') return run;
    const cur = run.items[run.position];
    if (!cur && run.kind === 'placement') {
      // The app closed after the answer was saved but before the next question was added.
      const p = await this.profile(run.profileId);
      if (p.placement && p.placementPhase === run.placementMode) await this.fillPlacementItem(run, p.placement, run.profileId);
    } else if (cur && !cur.item) {
      if (run.kind === 'placement') {
        run.items.splice(run.position);
        const p = await this.profile(run.profileId);
        if (!p.placement || !(await this.fillPlacementItem(run, p.placement, run.profileId))) await this.saveRun(run);
      } else {
        await this.ensureCurrentItem(run);
      }
    }
    return this.db.shifts.get(runId);
  }

  /** A placement sitting left unfinished is stopped; a parent re-run restores the old placement. */
  private async cancelStaleRerun(profileId: string) {
    const rows = await this.db.shifts.where('[profileId+status]').equals([profileId, 'inProgress']).toArray();
    for (const r of rows.filter((x) => x.kind === 'placement' && x.placementMode === 'rerun')) await this.abandonRun(r.id);
  }

  /** Create a run unless another shift or mission is already open (one transaction, so a double tap opens one). */
  private async createRun(run: ShiftRow, extra?: () => Promise<void>): Promise<ShiftRow> {
    return this.db.transaction('rw', [this.db.shifts, this.db.profiles, this.db.skillStates, this.db.transactions], async () => {
      const open = (await this.db.shifts.where('[profileId+status]').equals([run.profileId, 'inProgress']).toArray()).find((r) => r.kind !== 'placement');
      if (open) return open;
      await this.db.shifts.put(run);
      if (extra) await extra();
      return run;
    });
  }

  // ---------- items ----------

  private makeItem(skillId: SkillId, difficulty: number, states: States, profileId: string, salt: string): Item {
    const skill = this.graph.byId.get(skillId)!;
    const rng = makeRng(hashString(`${profileId}|${skillId}|${salt}|${this.clock()}`));
    const seed = freshSeed(states[skillId]?.seenSeeds ?? [], rng);
    return generateItem(skill, difficulty, seed);
  }

  /** Dress an item as a job task. Timed fact items stay bare so reading time is not timed. */
  dress(item: Item, career: Career | undefined, rankIndex: number, interests: string[]): Item {
    const skill = this.graph.byId.get(item.skillId)!;
    if (!career || skill.fluencyThresholdMs) return item;
    const ctx = { careerId: career.id, rankIndex, interests, rng: makeRng(item.seed) };
    const templates = (career.taskTemplates[item.skillId] ?? []).filter((t) => t.rank === undefined || t.rank === rankIndex);
    for (const t of templates) {
      const text = t.render(item, ctx);
      if (text) return { ...item, prompt: { ...item.prompt, text } };
    }
    const onPath = career.ranks.some((r) => r.requiredSkills.includes(item.skillId));
    if (onPath) return item;
    return { ...item, prompt: { ...item.prompt, text: `${this.pack.story.backOfficeFrame} ${item.prompt.text}` } };
  }

  // ---------- careers ----------

  private builtSkills(): Set<SkillId> {
    return new Set(this.pack.skills.map((s) => s.id));
  }

  /** Re-evaluate unlocks and ranks; apply the safety net. Returns promotions and new unlocks. */
  async refreshCareers(profileId: string): Promise<{ promotions: { careerId: string; rankName: string }[]; unlocked: string[] }> {
    const p = await this.profile(profileId);
    let states = await this.states(profileId);
    const progress = await this.progress(profileId);
    const promotions: { careerId: string; rankName: string }[] = [];
    const unlocked: string[] = [];
    const forced = p.placementPhase === 'round1' || p.placementPhase === 'none' ? [] : safetyNet(this.pack, states, progress, p.interests, this.builtSkills());
    for (const id of forced) {
      // A safety-net career starts at Junior with its Junior skill as its first frontier skill.
      const c = this.pack.careers.find((x) => x.id === id)!;
      for (const sid of c.ranks[0].requiredSkills) {
        if (states[sid].status === 'unseen') states[sid] = { ...states[sid], status: 'learning', placed: true };
      }
      progress[id] = { careerId: id, unlocked: true, rank: 0, missionsCompleted: progress[id]?.missionsCompleted ?? [], profileId } as never;
    }
    if (forced.length) await this.putStates(profileId, states);
    states = await this.states(profileId);
    for (const c of this.pack.careers) {
      const prev = progress[c.id];
      const rank = effectiveRank(c, states, prev);
      const wasUnlocked = !!prev?.unlocked;
      if (rank >= 0 && !wasUnlocked && !forced.includes(c.id)) unlocked.push(c.id);
      if (wasUnlocked && rank > (prev?.rank ?? -1)) promotions.push({ careerId: c.id, rankName: c.ranks[rank].name });
      if (forced.includes(c.id)) unlocked.push(c.id);
      await this.db.careerProgress.put({ profileId, careerId: c.id, unlocked: rank >= 0, rank, missionsCompleted: prev?.missionsCompleted ?? [] });
    }
    const now = await this.now(profileId);
    for (const pr of promotions) await this.award(profileId, `promo-${pr.careerId}-${pr.rankName}`, `Promoted: ${pr.rankName}`, now);
    return { promotions, unlocked };
  }

  async careerBoard(profileId: string): Promise<CareerView[]> {
    const p = await this.profile(profileId);
    const states = await this.states(profileId);
    const progress = await this.progress(profileId);
    const unlockedIds = this.pack.careers.filter((c) => progress[c.id]?.unlocked).map((c) => c.id);
    const suggested = suggestedCareers(this.pack, unlockedIds, p.interests);
    const settings = await this.settings();
    return this.pack.careers.map((c) => {
      const pr = progress[c.id];
      const rank = pr?.unlocked ? effectiveRank(c, states, pr) : -1;
      const name = (id: SkillId) => this.graph.byId.get(id)!.name;
      const next = c.ranks[rank + 1];
      return {
        career: c,
        unlocked: !!pr?.unlocked,
        rank,
        suggested: suggested.includes(c.id),
        reviewRate: rankPathMastered(c, states),
        checklist: c.ranks[0].requiredSkills.map((id) => ({
          skillId: id,
          name: name(id),
          met: isSatisfied(states[id]?.status),
          reason: c.unlockReasons[id] ?? `${c.name}s need ${name(id).toLowerCase()}`,
          assessed: states[id]?.status !== 'unseen',
        })),
        nextRank: next && rank >= 0 ? { name: next.name, skills: next.requiredSkills.map((id) => ({ skillId: id, name: name(id), met: isSatisfied(states[id]?.status) })) } : undefined,
        missions: c.missions.map((m) => ({
          id: m.id,
          name: m.name,
          emoji: m.emoji,
          available: missionAvailable(c, m.id, rank, states),
          completed: !!pr?.missionsCompleted.includes(m.id),
          payCents: m.payMultiplier * rankWage(c, Math.max(0, rank), settings.economy),
        })),
      };
    });
  }

  // ---------- shifts ----------

  /** The shift or mission to resume. Placement sittings are found with activePlacementRun. */
  async activeRun(profileId: string): Promise<ShiftRow | undefined> {
    const rows = await this.db.shifts.where('[profileId+status]').equals([profileId, 'inProgress']).toArray();
    return rows.filter((r) => r.kind !== 'placement').sort((a, b) => b.startedAt - a.startedAt)[0];
  }

  async activePlacementRun(profileId: string): Promise<ShiftRow | undefined> {
    const rows = await this.db.shifts.where('[profileId+status]').equals([profileId, 'inProgress']).toArray();
    return rows.filter((r) => r.kind === 'placement').sort((a, b) => b.startedAt - a.startedAt)[0];
  }

  async startShift(profileId: string, careerId: string): Promise<ShiftRow> {
    const existing = await this.activeRun(profileId);
    if (existing) return existing;
    await this.cancelStaleRerun(profileId);
    const p = await this.profile(profileId);
    const states = await this.states(profileId);
    const progress = await this.progress(profileId);
    const career = this.pack.careers.find((c) => c.id === careerId)!;
    const rank = Math.max(0, effectiveRank(career, states, progress[careerId]));
    const now = await this.now(profileId);
    const shiftNo = p.shiftCount + 1;
    // Probes: drop any still in cooldown.
    const probes = p.probes.filter((id) => {
      const s = states[id];
      return s && (s.lastProbedShift === undefined || shiftNo - s.lastProbedShift >= defaultMasteryConfig.probeCooldownShifts);
    });
    const placementActive = p.placementPhase === 'inShift';
    const rng = makeRng(hashString(`${profileId}|shift|${shiftNo}|${now}`));
    const plan = composeShift({ graph: this.graph, states, career, rankIndex: rank, placementActive, probes, rng, now });
    const id = uid();
    const items: RunItem[] = plan.map((pl, i) => ({
      slot: pl.slot,
      item: pl.skillId ? this.dress(this.makeItem(pl.skillId, pl.difficulty, states, profileId, `${id}${i}`), career, rank, p.interests) : null,
      isRetry: false,
    }));
    const run: ShiftRow = { id, profileId, kind: 'shift', careerId, rankIndex: rank, items, position: 0, status: 'inProgress', startedAt: now, requeued: [] };
    const probed = plan.filter((x) => x.slot === 'probe').map((x) => x.skillId!);
    for (const sid of probed) states[sid] = { ...states[sid], lastProbedShift: shiftNo };
    const created = await this.createRun(run, async () => {
      await this.db.profiles.update(profileId, { shiftCount: shiftNo, probes: p.probes.filter((x) => !probes.slice(0, 3).includes(x)) });
      await this.putStates(profileId, states, probed);
    });
    if (created.id !== id) return created;
    await this.ensureCurrentItem(run);
    return (await this.db.shifts.get(id))!;
  }

  /** Resolve a placement slot into a concrete item when the child reaches it. */
  private async ensureCurrentItem(run: ShiftRow): Promise<void> {
    const cur = run.items[run.position];
    if (!cur || cur.item) return;
    const p = await this.profile(run.profileId);
    const states = await this.states(run.profileId);
    let skillId: SkillId | null = null;
    if (p.placementPhase === 'inShift' && p.placement) skillId = nextPlacementSkill(p.placement, this.placementCtx(states));
    const career = this.pack.careers.find((c) => c.id === run.careerId);
    if (skillId) {
      cur.item = this.dress(this.makeItem(skillId, 2, states, run.profileId, `${run.id}p${run.position}`), career, run.rankIndex, p.interests);
    } else {
      // Placement is finished: serve review of this career instead.
      const pool = career ? career.ranks.flatMap((r) => r.requiredSkills).filter((id) => states[id]?.status !== 'unseen') : [];
      const pick = pool[run.position % Math.max(1, pool.length)] ?? this.pack.skills.find((s) => s.grade === 4)!.id;
      cur.slot = 'review';
      cur.item = this.dress(this.makeItem(pick, this.graph.byId.get(pick)!.difficultyLevels, states, run.profileId, `${run.id}r${run.position}`), career, run.rankIndex, p.interests);
    }
    await this.saveRun(run);
  }

  async run(id: string): Promise<ShiftRow> {
    const r = await this.db.shifts.get(id);
    if (!r) throw new Error(`No run ${id}`);
    return r;
  }

  private async touchSession(profileId: string, now: number): Promise<string> {
    const sessions = await this.db.sessions.where('profileId').equals(profileId).toArray();
    const last = sessions.sort((a, b) => b.lastActiveAt - a.lastActiveAt)[0];
    if (last && now - last.lastActiveAt <= SESSION_GAP_MS) {
      await this.db.sessions.update(last.id, { lastActiveAt: now });
      return last.id;
    }
    const s = { id: uid(), profileId, startedAt: now, lastActiveAt: now, promptedByParent: false };
    await this.db.sessions.put(s);
    return s.id;
  }

  /** Answer the current item of any run (shift, mission, placement sitting). */
  async answer(runId: string, response: Response, responseMs: number, readAloudUsed = false): Promise<AnswerResult> {
    const run = await this.run(runId);
    if (run.status !== 'inProgress') throw new Error('Run is not in progress');
    const cur = run.items[run.position];
    if (!cur?.item) throw new Error('No current item');
    if (cur.answered) throw new Error('Already answered');
    const profileId = run.profileId;
    const now = await this.now(profileId);
    const settings = await this.settings();
    const skill = this.graph.byId.get(cur.item.skillId)!;
    const correct = skill.check(cur.item, response);
    cur.answered = { response, correct, responseMs };
    // Claim the item: a second answer to the same item (another tab, a double submit) is refused.
    await this.db.transaction('rw', this.db.shifts, async () => {
      const fresh = await this.db.shifts.get(run.id);
      if (!fresh || fresh.status !== 'inProgress' || fresh.position !== run.position || fresh.items[run.position]?.answered) throw new Error('Already answered');
      fresh.items[run.position] = { ...fresh.items[run.position], answered: cur.answered };
      await this.db.shifts.put(fresh);
    });
    const sessionId = await this.touchSession(profileId, now);
    run.sessionId = run.sessionId ?? sessionId;
    const p = await this.profile(profileId);
    // A placement item only counts for placement while that placement is still running.
    const placementLive =
      !!p.placement && ((run.kind === 'placement' && p.placementPhase === run.placementMode) || (run.kind !== 'placement' && p.placementPhase === 'inShift'));
    if (cur.slot === 'placement' && !placementLive) {
      if (run.kind === 'placement') {
        run.position = run.items.length;
        await this.saveRun(run);
        return { correct, correctAnswer: cur.item.answer, explanation: skill.explain(cur.item).steps, finished: true, requeued: false };
      }
      cur.slot = 'review';
    }

    const context = run.kind === 'placement' || cur.slot === 'placement' ? 'placement' : run.kind === 'careerMission' ? 'mission' : run.kind === 'lifeMission' ? 'lifeMission' : 'shift';
    await this.db.attempts.add({
      profileId,
      sessionId,
      shiftId: run.id,
      skillId: skill.id,
      seed: cur.item.seed,
      difficulty: cur.item.difficulty,
      inputMode: cur.item.inputMode,
      slot: cur.slot,
      isRetry: cur.isRetry,
      response,
      correct,
      responseMs,
      readAloudUsed,
      context,
      ts: now,
    });

    let states = await this.states(profileId);
    const changed: SkillId[] = [skill.id];

    if (cur.slot === 'placement') {
      const ctx = this.placementCtx(states);
      let st = answerPlacement(p.placement!, ctx, { skillId: skill.id, correct, slow: !!skill.fluencyThresholdMs && responseMs > skill.fluencyThresholdMs, inputMode: cur.item.inputMode });
      const more = !!nextPlacementSkill(st, ctx);
      if (!more) st = closePlacement(st, ctx);
      states = applyPlacement(states, st, ctx);
      const s0 = states[skill.id];
      states[skill.id] = { ...s0, seenSeeds: [...s0.seenSeeds, cur.item.seed], lastSeenAt: now };
      await this.putStates(profileId, states);
      let phase = p.placementPhase;
      if (!more) {
        if (phase === 'round1') {
          st = startPlacement('inShift', this.placementCtx(states), st);
          phase = st.done ? 'done' : 'inShift';
        } else {
          phase = 'done';
        }
      }
      await this.db.profiles.update(profileId, { placement: st, placementPhase: phase });
      if (run.kind === 'placement') {
        if (more) {
          run.position++;
          const next = await this.nextPlacementItem(run, st, profileId);
          if (next) run.items.push(next);
          await this.saveRun(run);
        } else {
          run.position = run.items.length;
          await this.saveRun(run);
        }
        return { correct, correctAnswer: cur.item.answer, explanation: skill.explain(cur.item).steps, finished: !more, requeued: false };
      }
    } else if (cur.slot === 'probe') {
      const s0 = states[skill.id];
      states[skill.id] = { ...s0, status: correct ? s0.status : 'learning', placed: true, seenSeeds: [...s0.seenSeeds, cur.item.seed], lastSeenAt: now, foundationStreak: { count: 0, shifts: [] } };
    } else {
      const r = recordAttempt(states[skill.id], skill, { correct, responseMs, inputMode: cur.item.inputMode, difficulty: cur.item.difficulty, slot: cur.slot, isRetry: cur.isRetry, seed: cur.item.seed, now, shiftId: run.id }, settings.masteryConfig);
      states[skill.id] = r.state;
      for (const e of r.events) {
        if (e.type === 'gapTrigger') await this.queueProbes(profileId, skill.id, states);
      }
    }
    await this.putStates(profileId, states, changed);

    // Wrong answer: requeue a fresh item of the same skill 3–5 positions later (once per skill per run).
    // Missions instead retry the step straight away with a fresh item.
    let requeued = false;
    const career = this.pack.careers.find((c) => c.id === run.careerId);
    if (!correct) {
      if (run.kind === 'careerMission' || run.kind === 'lifeMission') {
        const fresh = this.dress(this.makeItem(skill.id, cur.item.difficulty, states, profileId, `${run.id}m${run.items.length}`), career, run.rankIndex, p.interests);
        run.items.splice(run.position + 1, 0, { slot: cur.slot, item: fresh, isRetry: true, intro: cur.intro });
        requeued = true;
      } else if (run.kind === 'shift' && cur.slot !== 'placement' && !run.requeued.includes(skill.id) && !cur.isRetry) {
        const rng = makeRng(hashString(run.id + run.position));
        const at = Math.min(run.items.length, run.position + rng.int(3, 5));
        const fresh = this.dress(this.makeItem(skill.id, cur.item.difficulty, states, profileId, `${run.id}q${run.position}`), career, run.rankIndex, p.interests);
        run.items.splice(at, 0, { slot: cur.slot === 'probe' ? 'frontier' : cur.slot, item: fresh, isRetry: true });
        run.requeued.push(skill.id);
        requeued = true;
      }
    }
    run.position++;
    await this.saveRun(run);
    await this.ensureCurrentItem(run);
    return { correct, correctAnswer: cur.item.answer, explanation: skill.explain(cur.item).steps, finished: run.position >= run.items.length, requeued };
  }

  /** Gap repair: queue a grade-4 skill's foundation prerequisites, direct ones first. */
  private async queueProbes(profileId: string, skillId: SkillId, states: States) {
    const p = await this.profile(profileId);
    const direct = this.graph.byId.get(skillId)!.prerequisites.filter((id) => this.graph.byId.get(id)!.grade < 4);
    const deeper = [...this.graph.ancestors(skillId)].filter((id) => this.graph.byId.get(id)!.grade < 4 && !direct.includes(id));
    const queue = [...p.probes];
    for (const id of [...direct, ...deeper]) {
      if (states[id]?.status === 'presumed' && !queue.includes(id)) queue.push(id);
    }
    await this.db.profiles.update(profileId, { probes: queue });
  }

  async abandonPlacementSitting(runId: string) {
    const run = await this.run(runId);
    if (run.kind !== 'placement') return;
    run.status = 'abandoned';
    await this.db.shifts.put(run);
  }

  private async earnedToday(profileId: string, now: number): Promise<number> {
    const today = dayKey(now);
    const tx = await this.db.transactions.where('profileId').equals(profileId).toArray();
    return tx.filter((t) => (t.kind === 'shift' || t.kind === 'mission') && dayKey(t.ts) === today).reduce((s, t) => s + t.amountCents, 0);
  }

  async capInfo(profileId: string): Promise<{ capCents: number; earnedTodayCents: number; bestWageCents: number }> {
    const now = await this.now(profileId);
    const settings = await this.settings();
    const progress = await this.progress(profileId);
    const ranks = this.pack.careers.filter((c) => progress[c.id]?.unlocked).map((c) => rankWage(c, Math.max(0, progress[c.id].rank), settings.economy));
    const best = Math.max(settings.economy.payTable[0], ...ranks);
    return { capCents: dailyCapCents(best, settings.economy), earnedTodayCents: await this.earnedToday(profileId, now), bestWageCents: best };
  }

  private async completedShiftTimes(profileId: string): Promise<number[]> {
    const rows = await this.db.shifts.where('profileId').equals(profileId).toArray();
    return rows.filter((r) => r.kind === 'shift' && r.status === 'completed' && r.completedAt).map((r) => r.completedAt!);
  }

  async isPunctual(profileId: string): Promise<boolean> {
    return isPunctualNow(await this.now(profileId), onTimeDays(await this.completedShiftTimes(profileId)));
  }

  private async award(profileId: string, badgeId: string, label: string, now: number): Promise<boolean> {
    const have = await this.db.badges.where('badgeId').equals(badgeId).filter((b) => b.profileId === profileId).count();
    if (have) return false;
    await this.db.badges.add({ profileId, badgeId, label, earnedAt: now });
    return true;
  }

  /** Finish a shift or mission: pay, promotions, unlocks, badges. */
  async complete(runId: string): Promise<CompletionResult> {
    const pre = await this.run(runId);
    if (pre.status === 'inProgress' && pre.position < pre.items.length && pre.kind !== 'placement') throw new Error('Run is not finished');
    const now = await this.now(pre.profileId);
    // Claim the run: only one caller may complete it, and never after it was stopped.
    const run = await this.db.transaction('rw', this.db.shifts, async () => {
      const cur = await this.db.shifts.get(runId);
      if (!cur || cur.status !== 'inProgress') return null;
      const claimed: ShiftRow = { ...cur, status: 'completed', completedAt: now };
      await this.db.shifts.put(claimed);
      return claimed;
    });
    if (!run) return { promotions: [], unlocked: [], badges: [] };
    const profileId = run.profileId;
    const settings = await this.settings();
    const states = await this.states(profileId);
    const result: CompletionResult = { promotions: [], unlocked: [], badges: [] };
    const career = this.pack.careers.find((c) => c.id === run.careerId);
    const firsts = run.items.filter((i) => !i.isRetry && i.slot !== 'placement' && i.answered);
    const firstCorrect = firsts.filter((i) => i.answered!.correct).length;

    if (run.kind === 'shift' && career) {
      const cap = await this.capInfo(profileId);
      const slip = computePayslip({
        career,
        rank: run.rankIndex,
        reviewRate: rankPathMastered(career, states),
        firstTryCorrect: firstCorrect,
        firstTryTotal: firsts.length,
        punctual: await this.isPunctual(profileId),
        earnedTodayCents: cap.earnedTodayCents,
        capCents: cap.capCents,
        cfg: settings.economy,
      });
      run.payslip = slip;
      if (slip.paidCents > 0) await this.db.transactions.add({ profileId, amountCents: slip.paidCents, kind: 'shift', ref: run.id, ts: now });
      result.payslip = slip;
    }

    if (run.kind === 'careerMission' && career) {
      const progress = await this.progress(profileId);
      const pr = progress[career.id];
      const m = career.missions.find((x) => x.id === run.missionId)!;
      const first = !pr.missionsCompleted.includes(m.id);
      const cap = await this.capInfo(profileId);
      const base = first ? m.payMultiplier * rankWage(career, run.rankIndex, settings.economy) : settings.economy.reviewRateCents;
      // A mission's first completion is paid in full; replays pay the review rate within the cap.
      const paid = first ? base : Math.min(base, Math.max(0, cap.capCents - cap.earnedTodayCents));
      run.payslip = { baseCents: base, reviewRate: !first, accuracyBonusCents: 0, punctualBonusCents: 0, grossCents: base, paidCents: paid, cappedCents: base - paid, firstTryCorrect: firstCorrect, firstTryTotal: firsts.length };
      if (paid > 0) await this.db.transactions.add({ profileId, amountCents: paid, kind: 'mission', ref: run.id, ts: now });
      if (first) {
        await this.db.careerProgress.put({ ...pr, profileId, missionsCompleted: [...pr.missionsCompleted, m.id] });
        if (await this.award(profileId, `mission-${m.id}`, `${m.emoji} ${m.name}`, now)) result.badges.push(m.name);
      }
      result.payslip = run.payslip;
    }

    if (run.kind === 'lifeMission') {
      const m = this.pack.lifeMissions.find((x) => x.id === run.missionId)!;
      if (run.tierKey) {
        const { itemId } = { itemId: run.tierKey.split('#')[0] };
        const item = this.pack.shopItems.find((i) => i.id === itemId)!;
        await this.db.inventory.add({ profileId, itemKey: run.tierKey, itemId, name: item.name, acquiredAt: now });
        // The reserved money becomes the purchase.
        await this.db.transactions.add({ profileId, amountCents: 0, kind: 'purchase', ref: run.tierKey, ts: now });
        const lock = await this.db.priceLocks.get(profileId);
        if (lock?.itemKey === run.tierKey) await this.db.priceLocks.delete(profileId);
        result.purchased = item.name;
      }
      if (m.unlocks) await this.db.profiles.update(profileId, { savingsTracker: true });
      if (await this.award(profileId, `life-${m.id}${run.tierKey ? '-' + run.tierKey : ''}`, `${m.emoji} ${m.name}`, now)) result.badges.push(m.name);
    }

    await this.db.shifts.put(run);

    if (run.kind === 'placement') {
      const p = await this.profile(profileId);
      if (p.placementPhase === 'round1') {
        const st = closePlacement(p.placement!, this.placementCtx(states));
        await this.db.profiles.update(profileId, { placement: startPlacement('inShift', this.placementCtx(states), st), placementPhase: 'inShift' });
      }
      if (p.placementPhase === 'rerun') await this.db.profiles.update(profileId, { placementPhase: 'done' });
      await this.db.profiles.update(profileId, { onboarded: true });
    }

    const r = await this.refreshCareers(profileId);
    result.promotions = r.promotions;
    result.unlocked = r.unlocked;
    result.badges.push(...r.promotions.map((x) => x.rankName));

    // Employee of the Month: one badge and one bonus per qualifying month.
    if (run.kind === 'shift') {
      const months = employeeOfMonthMonths(now, onTimeDays(await this.completedShiftTimes(profileId)));
      for (const m of months) {
        if (await this.award(profileId, `eotm-${m}`, `Employee of the Month (${m})`, now)) {
          await this.db.transactions.add({ profileId, amountCents: settings.economy.eotmBonusCents, kind: 'bonus', ref: `eotm-${m}`, ts: now });
          result.badges.push('Employee of the Month');
        }
      }
    }
    return result;
  }

  // ---------- missions ----------

  async startCareerMission(profileId: string, careerId: string, missionId: string): Promise<ShiftRow> {
    const existing = await this.activeRun(profileId);
    if (existing) return existing;
    await this.cancelStaleRerun(profileId);
    const p = await this.profile(profileId);
    const states = await this.states(profileId);
    const progress = await this.progress(profileId);
    const career = this.pack.careers.find((c) => c.id === careerId)!;
    const rank = effectiveRank(career, states, progress[careerId]);
    if (!missionAvailable(career, missionId, rank, states)) throw new Error('Mission not available');
    const m = career.missions.find((x) => x.id === missionId)!;
    const id = uid();
    const items: RunItem[] = m.steps.map((s, i) => ({ slot: 'mission', item: this.dress(this.makeItem(s.skillId, s.difficulty, states, profileId, `${id}${i}`), career, rank, p.interests), isRetry: false, intro: s.intro }));
    const run: ShiftRow = { id, profileId, kind: 'careerMission', careerId, missionId, rankIndex: rank, items, position: 0, status: 'inProgress', startedAt: await this.now(profileId), requeued: [] };
    return this.createRun(run);
  }

  // ---------- shop and life goals ----------

  async shop(profileId: string): Promise<{ listings: Listing[]; lock?: { itemKey: string; lockedPriceCents: number; expiresAt: number }; balance: number; owned: string[] }> {
    const now = await this.now(profileId);
    const p = await this.profile(profileId);
    const settings = await this.settings();
    const listings = this.pack.shopItems
      .filter((i) => i.kind !== 'lifeGoal')
      .flatMap((i) => listingsFor(i, now, settings.economy))
      .map((l) => ({ l, score: l.item.interestTags.filter((t) => p.interests.includes(t)).length }))
      .sort((a, b) => Number(a.l.item.kind === 'wishlist') - Number(b.l.item.kind === 'wishlist') || b.score - a.score || a.l.priceCents - b.l.priceCents)
      .map((x) => x.l);
    const lock = await this.db.priceLocks.get(profileId);
    const inv = await this.db.inventory.where('profileId').equals(profileId).toArray();
    return { listings, lock: lock && lock.expiresAt > now ? lock : undefined, balance: await this.balance(profileId), owned: inv.map((i) => i.itemKey) };
  }

  async priceFor(profileId: string, key: string): Promise<number | null> {
    const now = await this.now(profileId);
    const settings = await this.settings();
    const lock = await this.db.priceLocks.get(profileId);
    return purchasePrice(currentPriceForKey(this.pack.shopItems, key, now, settings.economy), lock, key, now);
  }

  async buy(profileId: string, key: string): Promise<{ ok: boolean; reason?: string }> {
    const item = this.pack.shopItems.find((i) => i.id === key.split('#')[0]);
    if (!item || item.kind === 'lifeGoal') return { ok: false, reason: 'Not for sale here' };
    const price = await this.priceFor(profileId, key);
    if (price === null || !Number.isFinite(price) || price < 0) return { ok: false, reason: 'No longer sold' };
    const now = await this.now(profileId);
    const listing = listingsFor(item, now, (await this.settings()).economy).find((l) => l.key === key);
    // Check the balance and pay in one transaction, so a double tap cannot pay twice.
    return this.db.transaction('rw', [this.db.transactions, this.db.inventory, this.db.priceLocks], async () => {
      if ((await this.balance(profileId)) < price) return { ok: false, reason: 'Not enough money yet' };
      await this.db.transactions.add({ profileId, amountCents: -price, kind: 'purchase', ref: key, ts: now });
      await this.db.inventory.add({ profileId, itemKey: key, itemId: item.id, name: listing?.name ?? item.name, acquiredAt: now });
      const lock = await this.db.priceLocks.get(profileId);
      if (lock?.itemKey === key) await this.db.priceLocks.delete(profileId);
      return { ok: true };
    });
  }

  /** One savings goal at a time; switching releases the old lock. */
  async setSavingsGoal(profileId: string, key: string) {
    const now = await this.now(profileId);
    const settings = await this.settings();
    const price = currentPriceForKey(this.pack.shopItems, key, now, settings.economy);
    if (price === null) throw new Error('Item not on sale');
    const { bestWageCents } = await this.capInfo(profileId);
    await this.db.priceLocks.put({ ...makeLock(key, price, bestWageCents, now, settings.economy), profileId });
  }

  async clearSavingsGoal(profileId: string) {
    await this.db.priceLocks.delete(profileId);
  }

  async lifeGoals(profileId: string) {
    const now = await this.now(profileId);
    const settings = await this.settings();
    const states = await this.states(profileId);
    const balance = await this.balance(profileId);
    const inv = await this.db.inventory.where('profileId').equals(profileId).toArray();
    const lock = await this.db.priceLocks.get(profileId);
    const { bestWageCents } = await this.capInfo(profileId);
    const p = await this.profile(profileId);
    return this.pack.lifeMissions.map((m) => ({
      mission: m,
      skills: m.requiredSkills.map((id) => ({ skillId: id, name: this.graph.byId.get(id)!.name, met: isSatisfied(states[id]?.status) })),
      done: m.tiers.length === 0 && !!p.savingsTracker,
      tiers: m.tiers.flatMap((t) => {
        const item = this.pack.shopItems.find((i) => i.id === t)!;
        return listingsFor(item, now, settings.economy).map((l) => {
          const price = purchasePrice(l.priceCents, lock && lock.expiresAt > now ? lock : undefined, l.key, now) ?? l.priceCents;
          return { listing: l, priceCents: price, owned: inv.some((x) => x.itemKey === l.key), shortCents: Math.max(0, price - balance), shifts: Math.ceil(Math.max(0, price - balance) / bestWageCents), locked: lock?.itemKey === l.key && lock.expiresAt > now };
        });
      }),
    }));
  }

  async startLifeMission(profileId: string, missionId: string, tierKey?: string): Promise<ShiftRow> {
    const existing = await this.activeRun(profileId);
    if (existing) return existing;
    await this.cancelStaleRerun(profileId);
    const m = this.pack.lifeMissions.find((x) => x.id === missionId)!;
    const states = await this.states(profileId);
    if (!m.requiredSkills.every((id) => isSatisfied(states[id]?.status))) throw new Error('Skills not ready');
    const now = await this.now(profileId);
    const price = tierKey ? await this.priceFor(profileId, tierKey) : 0;
    if (price === null || !Number.isFinite(price) || price < 0) throw new Error('Not on sale');
    const id = uid();
    const items: RunItem[] = m.steps.map((s, i) => ({ slot: 'mission', item: this.makeItem(s.skillId, s.difficulty, states, profileId, `${id}${i}`), isRetry: false, intro: s.intro }));
    const run: ShiftRow = { id, profileId, kind: 'lifeMission', missionId, tierKey, reservedCents: price, rankIndex: 0, items, position: 0, status: 'inProgress', startedAt: now, requeued: [] };
    // Set the price aside and create the run together, so a double tap cannot reserve twice.
    return this.db.transaction('rw', [this.db.transactions, this.db.shifts], async () => {
      const open = (await this.db.shifts.where('[profileId+status]').equals([profileId, 'inProgress']).toArray()).find((r) => r.kind !== 'placement');
      if (open) return open;
      if (price > 0) {
        if ((await this.balance(profileId)) < price) throw new Error('Not enough money');
        await this.db.transactions.add({ profileId, amountCents: -price, kind: 'reserve', ref: tierKey!, ts: now });
      }
      await this.db.shifts.put(run);
      return run;
    });
  }

  /** Abandoning a life mission returns the money set aside. */
  async abandonRun(runId: string) {
    const pre = await this.run(runId);
    if (pre.kind === 'shift') return; // shifts resume; they are never abandoned
    const now = await this.now(pre.profileId);
    const run = await this.db.transaction('rw', [this.db.shifts, this.db.transactions], async () => {
      const cur = await this.db.shifts.get(runId);
      if (!cur || cur.status !== 'inProgress') return null;
      await this.db.shifts.put({ ...cur, status: 'abandoned' });
      if (cur.kind === 'lifeMission' && cur.reservedCents) {
        await this.db.transactions.add({ profileId: cur.profileId, amountCents: cur.reservedCents, kind: 'release', ref: cur.tierKey ?? cur.id, ts: now });
      }
      return cur;
    });
    if (run?.kind === 'placement' && run.placementMode === 'rerun') {
      const p = await this.profile(run.profileId);
      if (p.placementPhase === 'rerun') {
        if (p.beforeRerun?.states) await this.db.skillStates.bulkPut(p.beforeRerun.states);
        await this.db.profiles.update(run.profileId, { placement: p.beforeRerun?.placement, placementPhase: p.beforeRerun?.placementPhase ?? 'done', beforeRerun: undefined });
      }
    }
  }

  // ---------- home and parent ----------

  async inventory(profileId: string) {
    return this.db.inventory.where('profileId').equals(profileId).toArray();
  }

  async badges(profileId: string) {
    return (await this.db.badges.where('profileId').equals(profileId).toArray()).sort((a, b) => b.earnedAt - a.earnedAt);
  }

  async sessionsReport(profileId: string) {
    const now = await this.now(profileId);
    const p = await this.profile(profileId);
    const sessions = (await this.db.sessions.where('profileId').equals(profileId).toArray()).sort((a, b) => b.startedAt - a.startedAt);
    const start = p.trialStartAt ?? p.createdAt;
    const weeks: { week: number; total: number; unprompted: number }[] = [];
    for (const s of sessions) {
      const w = Math.floor((s.startedAt - start) / (7 * 24 * 3600 * 1000)) + 1;
      if (w < 1) continue;
      let row = weeks.find((x) => x.week === w);
      if (!row) weeks.push((row = { week: w, total: 0, unprompted: 0 }));
      row.total++;
      if (!s.promptedByParent) row.unprompted++;
    }
    weeks.sort((a, b) => a.week - b.week);
    const recent = sessions.filter((s) => now - s.startedAt <= 7 * 24 * 3600 * 1000);
    return { weeks, recent, trialStartAt: p.trialStartAt };
  }

  async tagSession(sessionId: string, prompted: boolean) {
    await this.db.sessions.update(sessionId, { promptedByParent: prompted });
  }

  async recentAttempts(profileId: string, limit = 50) {
    return (await this.db.attempts.where('profileId').equals(profileId).toArray()).sort((a, b) => b.ts - a.ts).slice(0, limit);
  }

  /** Replay any past item from its seed. */
  replay(skillId: SkillId, difficulty: number, seed: number): Item {
    return generateItem(this.graph.byId.get(skillId)!, difficulty, seed);
  }

  async setPin(pin: string) {
    await this.saveSettings({ pinHash: await sha256(pin) });
  }

  async checkPin(pin: string): Promise<boolean> {
    const s = await this.settings();
    if (!s.pinHash) return true;
    return s.pinHash === (await sha256(pin));
  }

  async exportProfile(profileId: string): Promise<string> {
    const by = <T>(t: { where(k: string): { equals(v: string): { toArray(): Promise<T[]> } } }) => t.where('profileId').equals(profileId).toArray();
    const data = {
      schemaVersion: SCHEMA_VERSION,
      packId: this.pack.id,
      exportedAt: this.clock(),
      profile: await this.profile(profileId),
      skillStates: await by(this.db.skillStates),
      attempts: await by(this.db.attempts),
      sessions: await by(this.db.sessions),
      shifts: await by(this.db.shifts),
      careerProgress: await by(this.db.careerProgress),
      transactions: await by(this.db.transactions),
      priceLocks: await by(this.db.priceLocks),
      inventory: await by(this.db.inventory),
      badges: await by(this.db.badges),
    };
    return JSON.stringify(data);
  }

  /** Import replaces the profile with the same id (the UI confirms first). */
  async importProfile(json: string): Promise<string> {
    const data = JSON.parse(json);
    if (data.schemaVersion !== SCHEMA_VERSION) throw new Error(`Unsupported backup version ${data.schemaVersion}`);
    const id: string = data.profile.id;
    await this.deleteProfile(id);
    await this.db.transaction('rw', [this.db.profiles, this.db.skillStates, this.db.attempts, this.db.sessions, this.db.shifts, this.db.careerProgress, this.db.transactions, this.db.priceLocks, this.db.inventory, this.db.badges], async () => {
      await this.db.profiles.put(data.profile);
      await this.db.skillStates.bulkPut(data.skillStates);
      await this.db.attempts.bulkAdd(data.attempts.map(withoutId));
      await this.db.sessions.bulkPut(data.sessions);
      await this.db.shifts.bulkPut(data.shifts);
      await this.db.careerProgress.bulkPut(data.careerProgress);
      await this.db.transactions.bulkAdd(data.transactions.map(withoutId));
      await this.db.priceLocks.bulkPut(data.priceLocks);
      await this.db.inventory.bulkAdd(data.inventory.map(withoutId));
      await this.db.badges.bulkAdd(data.badges.map(withoutId));
    });
    return id;
  }

  async deleteProfile(profileId: string) {
    await this.db.profiles.delete(profileId);
    for (const t of [this.db.skillStates, this.db.attempts, this.db.sessions, this.db.shifts, this.db.careerProgress, this.db.transactions, this.db.inventory, this.db.badges] as const) {
      await (t as unknown as { where(k: string): { equals(v: string): { delete(): Promise<number> } } }).where('profileId').equals(profileId).delete();
    }
    await this.db.priceLocks.delete(profileId);
  }

  async resetProfile(profileId: string) {
    const p = await this.profile(profileId);
    await this.deleteProfile(profileId);
    await this.db.profiles.put({ ...p, placement: undefined, placementPhase: 'none', probes: [], shiftCount: 0, onboarded: false, savingsTracker: false, interests: p.interests });
    const states: States = {};
    for (const s of this.pack.skills) states[s.id] = newSkillState(s, s.grade < 4 ? 'presumed' : 'unseen');
    await this.putStates(profileId, states);
  }

  skillState(states: States, id: SkillId): SkillState | undefined {
    return states[id];
  }

  slotLabel(slot: Slot): string {
    return { frontier: 'Job task', review: 'Refresher', stretch: 'Challenge', placement: 'Agency check', probe: 'Quick check', mission: 'Mission step' }[slot];
  }
}

/** Auto-increment ids are local to a device; imported rows get new ones. */
function withoutId<T extends { id?: number }>(row: T): T {
  const { id: _id, ...rest } = row;
  return rest as T;
}

const finite = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

/** Settings typed by a parent are checked: anything not a finite number falls back to the default. */
export function sanitizeEconomy(e: Partial<EconomyConfig> | undefined): EconomyConfig {
  const d = defaultEconomyConfig;
  const x = { ...d, ...e };
  return {
    ...x,
    payTable: d.payTable.map((v, i) => Math.max(0, finite(x.payTable?.[i], v))),
    reviewRateCents: Math.max(0, finite(x.reviewRateCents, d.reviewRateCents)),
    accuracyBonusPct: finite(x.accuracyBonusPct, d.accuracyBonusPct),
    accuracyBonusShare: finite(x.accuracyBonusShare, d.accuracyBonusShare),
    punctualBonusPct: finite(x.punctualBonusPct, d.punctualBonusPct),
    dailyCapShifts: Math.max(0, finite(x.dailyCapShifts, d.dailyCapShifts)),
    inflationPctPer30Days: Math.min(50, Math.max(0, finite(x.inflationPctPer30Days, d.inflationPctPer30Days))),
    previousModelDiscountPct: finite(x.previousModelDiscountPct, d.previousModelDiscountPct),
    priceLockMultiplier: Math.max(1, finite(x.priceLockMultiplier, d.priceLockMultiplier)),
    eotmBonusCents: Math.max(0, finite(x.eotmBonusCents, d.eotmBonusCents)),
  };
}

async function sha256(s: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`maths-careers|${s}`));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export type { EconomyConfig };
