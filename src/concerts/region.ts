// Display name of an ISO country code (kept apart so pure helpers and tests do not pull in the API client).
export function countryName(code: string) {
  try { return new Intl.DisplayNames(['en'], { type: 'region' }).of(code) || code; }
  catch { return code; }
}
