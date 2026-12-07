// Local comparison of published map totals. No network requests or personal data.
export type NewsCounts = { n: number; c: number };
export type NewsBaseline = { counts: NewsCounts; since: 'visit' | 'arrival' | 'check' };
export type NewsGrowth = { lights: number; countries: number; since: NewsBaseline['since'] };

export function validNewsCounts(value: unknown): value is NewsCounts {
  if (!value || typeof value !== 'object') return false;
  const { n, c } = value as NewsCounts;
  return Number.isSafeInteger(n) && Number.isSafeInteger(c) && n >= 0 && c >= 0 && c <= n;
}

export function newsGrowth(base: NewsBaseline, current: NewsCounts): NewsGrowth {
  // These are NET changes, not a count of individual additions: moderation can remove lights.
  return { lights: Math.max(0, current.n - base.counts.n), countries: Math.max(0, current.c - base.counts.c), since: base.since };
}
