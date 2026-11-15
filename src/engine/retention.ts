import { addDays, dayKey, parseDay, weekStart } from './time';

/** 7.1: a day is on time if at least one shift was completed that day. */
export function onTimeDays(completedShiftTimes: number[]): Set<string> {
  return new Set(completedShiftTimes.map(dayKey));
}

/** A Mon–Sun week earns Punctual status when it has 4 or more on-time days. */
export function weekEarnsPunctual(monday: string, days: Set<string>): boolean {
  let n = 0;
  for (let i = 0; i < 7; i++) if (days.has(addDays(monday, i))) n++;
  return n >= 4;
}

/** Punctual status this week = the previous week earned it. */
export function isPunctualNow(now: number, days: Set<string>): boolean {
  return weekEarnsPunctual(addDays(weekStart(now), -7), days);
}

/** Weeks (by Monday) that earned Punctual status, up to the last finished week. */
export function earningWeeks(now: number, days: Set<string>): string[] {
  if (days.size === 0) return [];
  const sorted = [...days].sort();
  let monday = weekStart(parseDay(sorted[0]).getTime());
  const thisWeek = weekStart(now);
  const out: string[] = [];
  while (monday < thisWeek) {
    if (weekEarnsPunctual(monday, days)) out.push(monday);
    monday = addDays(monday, 7);
  }
  return out;
}

/**
 * 7.2: Employee of the Month for every calendar month with 3+ earning weeks.
 * A week belongs to the month of its Monday. Returns month keys (YYYY-MM).
 */
export function employeeOfMonthMonths(now: number, days: Set<string>): string[] {
  const byMonth = new Map<string, number>();
  for (const w of earningWeeks(now, days)) {
    const m = w.slice(0, 7);
    byMonth.set(m, (byMonth.get(m) ?? 0) + 1);
  }
  return [...byMonth.entries()].filter(([, n]) => n >= 3).map(([m]) => m);
}
