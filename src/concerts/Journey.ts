import type { FanProfile } from './identity';
import { renderJourney } from './JourneyCard';
// "My Backstreet Boys Journey": the share is only text (name + concert stats) and the profile link.
// The picture (name + stats) is drawn in the browser when sharing; nothing is generated or uploaded server-side.
const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
export function journeyText(p: FanProfile): string {
  const stats = [p.total > 0 && n(p.total, 'show', 'shows'), p.countries > 0 && n(p.countries, 'country', 'countries'), p.tours > 0 && n(p.tours, 'tour', 'tours')].filter(Boolean).join(' · ');
  return `${p.name}'s Backstreet Boys journey 💙` + (stats ? `\n${stats}` : '') + '\nMy concert diary on Millennium Lights:';
}
// Own profile: a picture with the name and stats goes along with the text and link (drawn on the device, nothing uploaded).
// Someone else's profile: text and link only, never an image.
export async function shareJourney(p: FanProfile, url: string, withImage: boolean): Promise<string> {
  const text = journeyText(p), title = 'My BSB Journey';
  if (withImage) {
    try {
      const blob = await renderJourney(p);
      const file = new File([blob], 'my-bsb-journey.png', { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title, text: `${text} ${url}` }); return ''; }
    } catch (e) { if ((e as Error)?.name === 'AbortError') throw e; /* no image: fall back to text */ }
  }
  if (navigator.share) { await navigator.share({ title, text, url }); return ''; }
  await navigator.clipboard.writeText(`${text} ${url}`);
  return 'Journey text copied.';
}
