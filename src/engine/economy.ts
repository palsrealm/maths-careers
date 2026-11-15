import type { Career, ShopItem } from './types';
import { DAY_MS, dayKey } from './time';

export interface EconomyConfig {
  payTable: number[]; // cents per rank: Junior, Mid, Senior, Master
  reviewRateCents: number;
  accuracyBonusPct: number; // +10%
  accuracyBonusShare: number; // 0.8 of first tries
  punctualBonusPct: number; // +5%
  dailyCapShifts: number; // cap = this × the child's highest rank wage
  inflationPctPer30Days: number;
  inflationEpoch: string; // YYYY-MM-DD
  previousModelDiscountPct: number; // 20
  priceLockMultiplier: number; // 2× expected time
  eotmBonusCents: number;
}

export const defaultEconomyConfig: EconomyConfig = {
  payTable: [8000, 12000, 18000, 25000],
  reviewRateCents: 6000,
  accuracyBonusPct: 10,
  accuracyBonusShare: 0.8,
  punctualBonusPct: 5,
  dailyCapShifts: 3,
  inflationPctPer30Days: 2,
  inflationEpoch: '2026-11-01',
  previousModelDiscountPct: 20,
  priceLockMultiplier: 2,
  eotmBonusCents: 20000,
};

export interface Payslip {
  baseCents: number;
  reviewRate: boolean;
  accuracyBonusCents: number;
  punctualBonusCents: number;
  grossCents: number;
  paidCents: number; // after the daily cap
  cappedCents: number;
  firstTryCorrect: number;
  firstTryTotal: number;
}

export function rankWage(career: Career, rank: number, cfg: EconomyConfig): number {
  return cfg.payTable[rank] ?? career.ranks[rank]?.payPerShiftCents ?? cfg.payTable[0];
}

/** Cap = dailyCapShifts × the highest wage among the child's career ranks. */
export function dailyCapCents(highestRankWage: number, cfg: EconomyConfig): number {
  return cfg.dailyCapShifts * highestRankWage;
}

export function computePayslip(args: {
  career: Career;
  rank: number;
  reviewRate: boolean;
  firstTryCorrect: number;
  firstTryTotal: number;
  punctual: boolean;
  earnedTodayCents: number;
  capCents: number;
  cfg: EconomyConfig;
}): Payslip {
  const { cfg } = args;
  const base = args.reviewRate ? cfg.reviewRateCents : rankWage(args.career, args.rank, cfg);
  const accuracy = args.firstTryTotal > 0 && args.firstTryCorrect / args.firstTryTotal >= cfg.accuracyBonusShare;
  const accuracyBonusCents = accuracy ? Math.round((base * cfg.accuracyBonusPct) / 100) : 0;
  const punctualBonusCents = args.punctual ? Math.round((base * cfg.punctualBonusPct) / 100) : 0;
  const gross = base + accuracyBonusCents + punctualBonusCents;
  const room = Math.max(0, args.capCents - args.earnedTodayCents);
  const paid = Math.min(gross, room);
  return {
    baseCents: base,
    reviewRate: args.reviewRate,
    accuracyBonusCents,
    punctualBonusCents,
    grossCents: gross,
    paidCents: paid,
    cappedCents: gross - paid,
    firstTryCorrect: args.firstTryCorrect,
    firstTryTotal: args.firstTryTotal,
  };
}

// ---------- Prices over time (6.5): computed from pack data and the date, never stored ----------

export interface Listing {
  key: string; // itemId#generation
  item: ShopItem;
  generation: number;
  name: string;
  priceCents: number;
  previousModel: boolean;
  launchedOn?: string;
}

function roundPrice(cents: number): number {
  if (cents >= 1000) return Math.round(cents / 100) * 100;
  return Math.round(cents / 5) * 5;
}

export function inflationFactor(now: number, cfg: EconomyConfig): number {
  const [y, m, d] = cfg.inflationEpoch.split('-').map(Number);
  const epoch = new Date(y, m - 1, d).getTime();
  const days = Math.max(0, (now - epoch) / DAY_MS);
  return Math.pow(1 + cfg.inflationPctPer30Days / 100, days / 30);
}

export function generationAt(item: ShopItem, now: number): number {
  if (!item.launch) return 0;
  const [y, m, d] = item.launch.firstAt.split('-').map(Number);
  const first = new Date(y, m - 1, d).getTime();
  if (now < first) return 0;
  return Math.floor((now - first) / (item.launch.everyDays * DAY_MS)) + 1;
}

export function modelName(item: ShopItem, gen: number): string {
  if (!item.launch || gen === 0) return item.name;
  const names = item.launch.modelNames;
  if (names && names.length) return `${item.name} (${names[(gen - 1) % names.length]})`;
  return `${item.name} ${gen + 1}`;
}

export function priceOf(item: ShopItem, gen: number, now: number, cfg: EconomyConfig, previous: boolean): number {
  const step = item.launch ? Math.pow(1 + item.launch.priceStepPct / 100, gen) : 1;
  let p = item.basePriceCents * step * inflationFactor(now, cfg);
  if (previous) p = p * (1 - cfg.previousModelDiscountPct / 100);
  return roundPrice(p);
}

/** What the shop shows for an item today: the current model, plus the previous model at 20% off. */
export function listingsFor(item: ShopItem, now: number, cfg: EconomyConfig): Listing[] {
  const gen = generationAt(item, now);
  const out: Listing[] = [
    { key: `${item.id}#${gen}`, item, generation: gen, name: modelName(item, gen), priceCents: priceOf(item, gen, now, cfg, false), previousModel: false },
  ];
  if (gen > 0) {
    out.push({ key: `${item.id}#${gen - 1}`, item, generation: gen - 1, name: modelName(item, gen - 1), priceCents: priceOf(item, gen - 1, now, cfg, true), previousModel: true });
  }
  return out;
}

export function parseKey(key: string): { itemId: string; generation: number } {
  const [itemId, g] = key.split('#');
  return { itemId, generation: Number(g ?? 0) };
}

/** Current price for a listing key; a model two or more generations old is no longer sold. */
export function currentPriceForKey(items: ShopItem[], key: string, now: number, cfg: EconomyConfig): number | null {
  const { itemId, generation } = parseKey(key);
  const item = items.find((i) => i.id === itemId);
  if (!item) return null;
  const cur = generationAt(item, now);
  if (generation === cur) return priceOf(item, generation, now, cfg, false);
  if (generation === cur - 1) return priceOf(item, generation, now, cfg, true);
  return null;
}

export interface PriceLock {
  itemKey: string;
  lockedPriceCents: number;
  lockedAt: number;
  expiresAt: number;
}

/** Expected days to afford at 1 shift a day at the child's best current wage. */
export function expectedDays(priceCents: number, dailyEarningCents: number): number {
  return Math.max(1, Math.ceil(priceCents / Math.max(1, dailyEarningCents)));
}

export function makeLock(itemKey: string, priceCents: number, dailyEarningCents: number, now: number, cfg: EconomyConfig): PriceLock {
  const days = expectedDays(priceCents, dailyEarningCents) * cfg.priceLockMultiplier;
  return { itemKey, lockedPriceCents: priceCents, lockedAt: now, expiresAt: now + days * DAY_MS };
}

/** The child pays the lower of the locked and current price while the lock lasts. */
export function purchasePrice(currentCents: number | null, lock: PriceLock | undefined, key: string, now: number): number | null {
  const locked = lock && lock.itemKey === key && now < lock.expiresAt ? lock.lockedPriceCents : null;
  if (currentCents === null) return locked;
  if (locked === null) return currentCents;
  return Math.min(currentCents, locked);
}

export function shiftsToAfford(shortCents: number, wageCents: number): number {
  return Math.ceil(shortCents / Math.max(1, wageCents));
}

export const today = (now: number) => dayKey(now);
