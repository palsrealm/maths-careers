// Topic-pack framework contract (PRD section 3). The engine depends only on these types;
// it knows nothing about maths. All content lives in packs.

export type SkillId = string;
export type CareerId = string;
export type Grade = number;

export interface Rng {
  next(): number; // [0, 1)
  int(min: number, max: number): number; // inclusive
  pick<T>(arr: readonly T[]): T;
  shuffle<T>(arr: readonly T[]): T[];
  chance(p: number): boolean;
}

export type InputMode = 'numpad' | 'choice' | 'quotientRemainder';
export type PadMode = 'whole' | 'decimal' | 'fraction' | 'money';

export type AnswerSpec =
  | { kind: 'int'; value: number }
  | { kind: 'decimal'; hundredths: number }
  | { kind: 'fraction'; num: number; den: number }
  | { kind: 'money'; cents: number }
  | { kind: 'choice'; index: number }
  | { kind: 'quotientRemainder'; q: number; r: number };

export type Response = AnswerSpec;

export type Visual =
  | { kind: 'bars'; title?: string; labels: string[]; series: { name: string; values: number[] }[]; unit?: string }
  | { kind: 'fractionStrip'; num: number; den: number }
  | { kind: 'rect'; w: number; h: number; unit: string }
  | { kind: 'composite'; rects: { x: number; y: number; w: number; h: number }[]; unit: string; labels: string[] }
  | { kind: 'angle'; degrees: number }
  | { kind: 'clock'; hours: number; minutes: number }
  | { kind: 'table'; header: string[]; rows: string[][] };

export interface PromptContent {
  text: string;
  visual?: Visual;
}

export interface Item {
  skillId: SkillId;
  seed: number;
  difficulty: number;
  prompt: PromptContent;
  answer: AnswerSpec;
  inputMode: InputMode;
  padMode?: PadMode;
  choices?: string[];
  simplestForm?: boolean;
  /** Story slots a TaskTemplate may use to dress the item as a job task. */
  vars: Record<string, number | string | undefined>;
  /** True when the item is a cash transaction: amounts are multiples of 5 cents. */
  cash?: boolean;
}

export interface Explanation {
  steps: string[];
}

export interface Mistake {
  item: Item;
  shownAnswer: string;
  misconceptionId: string;
  misconceptionLabel: string;
}

export interface Skill {
  id: SkillId;
  name: string;
  grade: Grade;
  strand: string;
  prerequisites: SkillId[];
  difficultyLevels: number;
  fluencyThresholdMs?: number;
  /** Input modes this skill's items can use; drives the mastery threshold. */
  inputModes: InputMode[];
  generate(difficulty: number, rng: Rng): Omit<Item, 'seed' | 'skillId' | 'difficulty'>;
  check(item: Item, response: Response): boolean;
  explain(item: Item): Explanation;
  generateMistake?(item: Item, rng: Rng): Mistake;
}

export interface TaskContext {
  careerId: CareerId;
  rankIndex: number;
  interests: string[];
  rng: Rng;
}

export interface TaskTemplate {
  rank?: number; // rank index this flavour is for; any rank if absent
  render(item: Item, ctx: TaskContext): string | null; // null = template does not fit this item
}

export interface MissionStep {
  skillId: SkillId;
  difficulty: number;
  /** Story text shown above the item for this step. */
  intro: string;
}

export interface Rank {
  name: string;
  requiredSkills: SkillId[];
  payPerShiftCents: number;
  flavour: string;
}

export interface CareerMission {
  id: string;
  name: string;
  emoji: string;
  intro: string;
  payMultiplier: number;
  steps: MissionStep[];
}

export interface Career {
  id: CareerId;
  name: string;
  emoji: string;
  grade: Grade;
  blurb: string;
  interestTags: string[];
  unlockReasons: Record<SkillId, string>;
  ranks: Rank[]; // Junior, Mid, Senior, Master. Junior's skills are the unlock gate.
  taskTemplates: Record<SkillId, TaskTemplate[]>;
  missions: CareerMission[];
}

export type ShopKind = 'treat' | 'wishlist' | 'lifeGoal';

export interface ShopItem {
  id: string;
  name: string;
  emoji: string;
  kind: ShopKind;
  category: string; // clothes, furniture, pet, gadget, car, apartment, ...
  basePriceCents: number;
  interestTags: string[];
  /** New models launch on a fixed schedule; the previous model drops 20%. */
  launch?: { everyDays: number; firstAt: string; priceStepPct: number; modelNames?: string[] };
}

export interface LifeMission {
  id: string;
  name: string;
  emoji: string;
  intro: string;
  /** Tiers: each tier is a shop item of kind lifeGoal that the mission buys. */
  tiers: string[];
  requiredSkills: SkillId[];
  steps: MissionStep[];
  /** Missions with no tiers cost nothing, e.g. the monthly budget. */
  unlocks?: string;
}

export interface Capstone {
  id: string;
  name: string;
  emoji: string;
  blurb: string;
}

export interface StoryPanel {
  emoji: string;
  title: string;
  text: string;
}

export interface InterestQuestion {
  id: string;
  question: string;
  multi: boolean;
  options: { id: string; label: string; emoji: string; tags: string[] }[];
}

export interface StoryConfig {
  setting: string;
  panels: StoryPanel[];
  guideName: string;
  guideEmoji: string;
  interestQuestions: InterestQuestion[];
  backOfficeFrame: string; // e.g. "Back office task:"
}

export interface TopicPack {
  id: string;
  name: string;
  version: string;
  skills: Skill[];
  careers: Career[];
  lifeMissions: LifeMission[];
  shopItems: ShopItem[];
  capstones: Capstone[];
  story: StoryConfig;
  /** Strands placed in placement round 1 (during onboarding). */
  roundOneStrands: string[];
}
