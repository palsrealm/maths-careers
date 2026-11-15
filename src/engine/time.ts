export const DAY_MS = 24 * 60 * 60 * 1000;

/** Local calendar day key, YYYY-MM-DD (device local time). */
export function dayKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function parseDay(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** Monday (local) of the week containing ts, as a day key. */
export function weekStart(ts: number): string {
  const d = new Date(ts);
  const dow = (d.getDay() + 6) % 7; // Mon = 0
  const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - dow);
  return dayKey(monday.getTime());
}

export function addDays(key: string, n: number): string {
  const d = parseDay(key);
  return dayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n).getTime());
}

export function daysBetween(a: number, b: number): number {
  return (b - a) / DAY_MS;
}

/**
 * The effective clock never goes backwards: the app keeps the largest time it has seen,
 * so setting the device clock back does not undo inflation or replay days.
 */
export function effectiveNow(deviceNow: number, maxSeen: number | undefined): number {
  return Math.max(deviceNow, maxSeen ?? 0);
}
