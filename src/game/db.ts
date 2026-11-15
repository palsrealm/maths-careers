import Dexie, { type Table } from 'dexie';
import type { Item, Response, SkillId } from '../engine/types';
import type { SkillState, Slot } from '../engine/mastery';
import type { PlacementState } from '../engine/placement';
import type { MasteryConfig } from '../engine/mastery';
import type { EconomyConfig, Payslip, PriceLock } from '../engine/economy';
import type { CareerProgressLite } from '../engine/careers';

export const SCHEMA_VERSION = 1;

export interface Profile {
  id: string;
  name: string;
  avatar: string;
  interests: string[]; // tags
  interestAnswers: Record<string, string[]>; // question id -> option ids
  createdAt: number;
  trialStartAt?: number;
  packId: string;
  packVersion: string;
  placement?: PlacementState;
  placementPhase: 'none' | 'round1' | 'inShift' | 'rerun' | 'done';
  /** Saved before a parent re-run so stopping the re-run restores the old placement. */
  beforeRerun?: { placement?: PlacementState; placementPhase: Profile['placementPhase']; states?: SkillStateRow[] };
  probes: SkillId[];
  shiftCount: number;
  maxSeenTime: number;
  savingsTracker?: boolean;
  onboarded: boolean;
}

export interface SkillStateRow extends SkillState {
  profileId: string;
}

export interface AttemptRow {
  id?: number;
  profileId: string;
  sessionId: string;
  shiftId?: string;
  skillId: SkillId;
  seed: number;
  difficulty: number;
  inputMode: Item['inputMode'];
  slot: Slot;
  isRetry: boolean;
  response: Response | null;
  correct: boolean;
  responseMs: number;
  readAloudUsed: boolean;
  context: 'placement' | 'shift' | 'mission' | 'lifeMission' | 'teacher';
  ts: number;
}

export interface SessionRow {
  id: string;
  profileId: string;
  startedAt: number;
  lastActiveAt: number;
  promptedByParent: boolean;
}

export interface RunItem {
  slot: Slot;
  item: Item | null; // null until a placement item is chosen
  isRetry: boolean;
  intro?: string; // mission step story
  answered?: { response: Response; correct: boolean; responseMs: number };
}

export type RunKind = 'shift' | 'careerMission' | 'lifeMission' | 'placement';

export interface ShiftRow {
  id: string;
  profileId: string;
  sessionId?: string;
  kind: RunKind;
  placementMode?: 'round1' | 'rerun';
  careerId?: string;
  missionId?: string; // career or life mission id
  tierKey?: string; // life mission: listing key being bought
  reservedCents?: number;
  rankIndex: number;
  items: RunItem[];
  position: number;
  status: 'inProgress' | 'completed' | 'abandoned';
  startedAt: number;
  completedAt?: number;
  payslip?: Payslip;
  requeued: SkillId[];
}

export interface CareerProgressRow extends CareerProgressLite {
  profileId: string;
}

export type TxKind = 'shift' | 'mission' | 'bonus' | 'purchase' | 'reserve' | 'release';

export interface TransactionRow {
  id?: number;
  profileId: string;
  amountCents: number;
  kind: TxKind;
  ref: string;
  ts: number;
}

export interface PriceLockRow extends PriceLock {
  profileId: string;
}

export interface InventoryRow {
  id?: number;
  profileId: string;
  itemKey: string;
  itemId: string;
  name: string;
  acquiredAt: number;
}

export interface BadgeRow {
  id?: number;
  profileId: string;
  badgeId: string;
  label: string;
  earnedAt: number;
}

export interface SettingsRow {
  key: 'global';
  pinHash?: string;
  masteryConfig: MasteryConfig;
  economy: EconomyConfig;
}

export class GameDB extends Dexie {
  profiles!: Table<Profile, string>;
  skillStates!: Table<SkillStateRow, [string, string]>;
  attempts!: Table<AttemptRow, number>;
  sessions!: Table<SessionRow, string>;
  shifts!: Table<ShiftRow, string>;
  careerProgress!: Table<CareerProgressRow, [string, string]>;
  transactions!: Table<TransactionRow, number>;
  priceLocks!: Table<PriceLockRow, string>;
  inventory!: Table<InventoryRow, number>;
  badges!: Table<BadgeRow, number>;
  settings!: Table<SettingsRow, string>;

  constructor(name = 'maths-careers') {
    super(name);
    this.version(1).stores({
      profiles: 'id',
      skillStates: '[profileId+skillId], profileId',
      attempts: '++id, profileId, sessionId, shiftId, skillId, ts',
      sessions: 'id, profileId, startedAt',
      shifts: 'id, profileId, status, [profileId+status]',
      careerProgress: '[profileId+careerId], profileId',
      transactions: '++id, profileId, ts',
      priceLocks: 'profileId',
      inventory: '++id, profileId',
      badges: '++id, profileId, badgeId',
      settings: 'key',
    });
  }
}
