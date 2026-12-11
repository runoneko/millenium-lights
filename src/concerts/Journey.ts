import type { FanProfile } from './identity';
// "My Backstreet Boys Journey": the share is only text (name + concert stats) and the profile link.
// No image is generated or uploaded: the preview image is the site's own static one, so sharing costs the server nothing.
const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
export function journeyText(p: FanProfile): string {
  const stats = [p.total > 0 && n(p.total, 'show', 'shows'), p.countries > 0 && n(p.countries, 'country', 'countries'), p.tours > 0 && n(p.tours, 'tour', 'tours')].filter(Boolean).join(' · ');
  return `${p.name}'s Backstreet Boys journey 💙` + (stats ? `\n${stats}` : '') + '\nMy concert diary on Millennium Lights:';
}
export async function shareJourney(p: FanProfile, url: string): Promise<string> {
  const text = journeyText(p);
  if (navigator.share) { await navigator.share({ title: 'My Backstreet Boys Journey', text, url }); return ''; }
  await navigator.clipboard.writeText(`${text} ${url}`);
  return 'Journey text copied.';
}
