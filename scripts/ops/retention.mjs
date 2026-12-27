/** Kept: the newest backup of each of the last 7 days, 5 weeks and 12 months that have one. */
const COUNT = { days: 7, weeks: 5, months: 12 };
/** The same numbers for the three folders of the second copy (offsite.mjs). */
export const KEEP = { daily: COUNT.days, weekly: COUNT.weeks, monthly: COUNT.months };
export const createdAt = (name) => new Date(name.replace(/^tradeaxis-(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/, "$1-$2-$3T$4:$5:$6Z"));
const monday = (d) => new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * 86_400_000).toISOString().slice(0, 10);

/** The names of backups the retention keeps. The newest one is always kept. */
export function kept(names) {
  const newestFirst = [...names].sort().reverse();
  const keep = new Set(newestFirst.slice(0, 1));
  for (const [count, period] of [[COUNT.days, (d) => d.toISOString().slice(0, 10)], [COUNT.weeks, monday], [COUNT.months, (d) => d.toISOString().slice(0, 7)]]) {
    const seen = new Set();
    for (const name of newestFirst) {
      const p = period(createdAt(name));
      if (seen.has(p) || seen.size >= count) continue;
      seen.add(p);
      keep.add(name);
    }
  }
  return keep;
}

/**
 * The folder of a new second copy: the first one of a month is the monthly one, the first of a week the weekly one, every other one daily. Each
 * backup is stored once. `known`: name -> folder of the copies that are there.
 */
export function placeOf(name, known) {
  const month = (n) => createdAt(n).toISOString().slice(0, 7);
  const week = (n) => monday(createdAt(n));
  const others = [...known].filter(([n]) => n !== name);
  if (!others.some(([n, folder]) => folder === "monthly" && month(n) === month(name))) return "monthly";
  return others.some(([n, folder]) => folder !== "daily" && week(n) === week(name)) ? "daily" : "weekly";
}
