import type { CSSProperties } from 'react';
// Visual identity per tour. Only a colour and a glyph are derived from the tour NAME already in the catalog;
// no dates, venues or facts are invented here. Unknown tours get a stable colour from a hash of their name.
const KNOWN: [RegExp, number][] = [
  [/into the millennium/i, 205], [/black\s*&?\s*blue/i, 232], [/never gone/i, 168], [/unbreakable/i, 188],
  [/this is us/i, 262], [/world like this/i, 150], [/larger than life/i, 285], [/dna/i, 196], [/sphere/i, 215],
  [/backstreet'?s back/i, 22], [/world tour/i, 40],
];
export function tourHue(name: string | null | undefined): number {
  const n = (name || 'Backstreet Boys').trim();
  for (const [re, hue] of KNOWN) if (re.test(n)) return hue;
  let h = 0; for (const ch of n) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return 170 + (h % 130); // stays in the blue-violet family of Millennium Lights
}
export const tourStyle = (name: string | null | undefined) => ({ '--tour': `hsl(${tourHue(name)} 85% 72%)`, '--tour-soft': `hsl(${tourHue(name)} 85% 62% / .16)` }) as CSSProperties;
// "In 42 days" / "Tomorrow" / "12 years ago" computed from the listed calendar date (UTC day).
export function whenText(date: string, now = new Date()): string {
  const day = 86400000, d = Math.round((Date.parse(date + 'T12:00:00Z') - Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 12)) / day);
  if (d === 0) return 'Today'; if (d === 1) return 'Tomorrow'; if (d === -1) return 'Yesterday';
  if (d > 0) return d < 60 ? `In ${d} days` : d < 700 ? `In ${Math.round(d / 30)} months` : `In ${(d / 365).toFixed(1).replace('.0', '')} years`;
  const a = -d; return a < 60 ? `${a} days ago` : a < 700 ? `${Math.round(a / 30)} months ago` : `${Math.floor(a / 365)} years ago`;
}
