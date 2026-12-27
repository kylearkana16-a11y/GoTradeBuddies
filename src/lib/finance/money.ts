export const roundCents = (value: number) => Math.round(value * 100) / 100;

/** Sums USD values and rounds to whole cents so float drift never turns a flat day into a gain. */
export function sumBy<T>(items: readonly T[], pick: (item: T) => number): number {
  return roundCents(items.reduce((total, item) => total + pick(item), 0));
}

/** Records by date, each day in the order given. One pass: a day never searches the whole history again (P2K.10). */
export function byDate<T extends { date: string }>(records: readonly T[]): Map<string, T[]> {
  const days = new Map<string, T[]>();
  for (const record of records) {
    const day = days.get(record.date);
    if (day) day.push(record);
    else days.set(record.date, [record]);
  }
  return days;
}

/** Parses a non-negative USD amount with at most two decimals into cents; null when invalid. */
export function parseCents(value: string, optional = false): number | null {
  const text = value.trim();
  if (optional && !text) return 0;
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null;
  const cents = Math.round(Number(text) * 100);
  return Number.isSafeInteger(cents) ? cents : null;
}
