import type { FanProfile } from './identity';
// "My Backstreet Boys Journey": the share is only text (name + concert stats) and the profile link.
// No image is generated or uploaded: the preview image is the site's own static one, so sharing costs the server nothing.
const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
export function journeyText(p: FanProfile): string {
  const stats = [p.total > 0 && n(p.total, 'show', 'shows'), p.countries > 0 && n(p.countries, 'country', 'countries'), p.tours > 0 && n(p.tours, 'tour', 'tours')].filter(Boolean).join(' · ');
  return `${p.name}'s Backstreet Boys journey 💙` + (stats ? `\n${stats}` : '') + '\nMy concert diary on Millennium Lights:';
}
// Own profile: the site's static share picture goes along with the text (a cached file, nothing is drawn or uploaded).
// Someone else's profile: text and link only, never an image.
export async function shareJourney(p: FanProfile, url: string, withImage: boolean): Promise<string> {
  const text = journeyText(p), title = 'My BSB Journey';
  if (withImage) {
    try {
      const blob = await (await fetch('/og-image.jpg')).blob();
      const file = new File([blob], 'my-bsb-journey.jpg', { type: blob.type || 'image/jpeg' });
      if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title, text: `${text} ${url}` }); return ''; }
    } catch (e) { if ((e as Error)?.name === 'AbortError') throw e; /* no image: fall back to text */ }
  }
  if (navigator.share) { await navigator.share({ title, text, url }); return ''; }
  await navigator.clipboard.writeText(`${text} ${url}`);
  return 'Journey text copied.';
}
