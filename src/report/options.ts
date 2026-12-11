// Report categories and which ones each place offers. Shared by the trigger and the form.
export type Entity = 'concert' | 'venue' | 'catalogue';
export type Preset = { entity?: Entity; id?: string; name?: string; category?: string };
export const LABEL: Record<string, string> = {
  broken: "Something isn't working", visual: 'Visual or display issue', concert_info: 'Incorrect concert information', missing_concert: 'Missing concert',
  venue_info: 'Incorrect venue information', performance: 'Performance issue', suggestion: 'Feature suggestion', other: 'Other',
  correction: 'Suggest a correction', wrong_date: 'Incorrect date', wrong_venue: 'Incorrect venue', duplicate_concert: 'Duplicate concert',
  wrong_status: 'Incorrect concert status', wrong_location: 'Incorrect location', duplicate_venue: 'Duplicate venue',
};
export const FOR: Record<Entity | 'global', string[]> = {
  global: ['broken', 'visual', 'concert_info', 'missing_concert', 'venue_info', 'performance', 'suggestion', 'other'],
  concert: ['correction', 'wrong_date', 'wrong_venue', 'duplicate_concert', 'wrong_status'],
  venue: ['correction', 'wrong_location', 'venue_info', 'duplicate_venue'],
  catalogue: ['missing_concert'],
};
// Catalogue categories ask for the correction and a source.
export const CATALOGUE = new Set(['concert_info', 'missing_concert', 'venue_info', ...FOR.concert, ...FOR.venue]);
