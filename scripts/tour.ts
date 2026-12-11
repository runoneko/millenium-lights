// The one place to keep the Backstreet Boys concert list used by the /concerts-and-events fan guide.
// When a new date or city is officially announced, add it here, update CHECKED, and redeploy:
// the page, its metadata and the sitemap entry are generated from this list at build time.
// Only add dates that appear on the official site (OFFICIAL) or in an official announcement.
export const OFFICIAL = 'https://backstreetboys.com/events/';
export const CHECKED = '2026-12-11';   // last time the list was compared with the official page

export type Stop = {
  id: string;                 // anchor on the page: /concerts-and-events#london
  city: string;               // English name
  local?: string;             // the name fans search for in their own language (Wien, München, Zürich…)
  lang?: string;              // language of `local` and `line`
  country: string;
  venue: string;
  show: string;               // official production name
  dates: string[];            // YYYY-MM-DD, as listed officially
  line?: string;              // one natural sentence in the local language (optional)
  cheer: string;              // a short line for fans going to this show; [[text]] becomes the link to Millennium Lights
  note?: string;              // short factual note, sourced from the official announcement
  // Official ticket timeline (local time of the show). Entries whose date has passed are left out at build time.
  sales?: { date: string; time: string; what: string[] }[];
  salesNote?: string;
  salesLine?: string;         // the same timeline in the local language (optional)
  packages?: { name: string; ticket: string }[];   // official VIP tiers, as announced
  packagesNote?: string;
};

export const SPHERE: Stop = {
  id: 'las-vegas-sphere', city: 'Las Vegas', country: 'United States', venue: 'Sphere',
  show: 'Into the Millennium',
  dates: ['2026-12-26', '2026-12-27', '2026-12-29', '2026-12-31', '2027-01-01', '2027-01-02'],
  note: 'Fun fact: when the residency opened on July 11, 2025, the Backstreet Boys became the first pop act ever to play Sphere. And yes, this run includes New Year’s Eve.',
  cheer: 'Vegas, we’re ready for you! [[Leave your light on Millennium Lights]].',
};

// The Homecoming production, in date order.
export const HOMECOMING: Stop[] = [
  { id: 'toronto', city: 'Toronto', country: 'Canada', venue: 'Rogers Centre', show: 'Into the Millennium – Homecoming: Live in Canada',
    dates: ['2027-02-12', '2027-02-13', '2027-02-14', '2027-02-19', '2027-02-20', '2027-02-21', '2027-02-26', '2027-02-27', '2027-02-28', '2027-03-05', '2027-03-06', '2027-03-07'],
    note: 'Twelve stadium nights at Rogers Centre, and the band’s only North American stadium dates of 2027.',
    cheer: 'Toronto, let’s see you shine! [[Light your lightstick]] on Millennium Lights.' },
  { id: 'mexico-city', city: 'Mexico City', local: 'Ciudad de México', lang: 'es', country: 'Mexico', venue: 'Estadio GNP Seguros',
    show: 'Into the Millennium – Homecoming: Live in Mexico City', dates: ['2027-04-17', '2027-04-18', '2027-04-20', '2027-04-21', '2027-04-23', '2027-04-24', '2027-04-25'],
    line: '¡CDMX, nos vemos en el Estadio GNP Seguros el 17, 18, 20, 21, 23, 24 y 25 de abril!',
    note: 'Seven nights at Estadio GNP Seguros after new shows were added due to overwhelming demand, and the band’s only Latin American shows of 2027.',
    cheer: 'Mexico City, [[light up your city]] on Millennium Lights!',
    // From the band's official "Key dates" and fan club presale announcement (December 2026). Times are Mexico City time.
    sales: [
      { date: '2026-12-07', time: '9:00 a.m.', what: ['BSB Army fan club presale', 'VIP ticket and hotel packages go on sale', 'Banamex Beyond cards presale'] },
      { date: '2026-12-08', time: '9:00 a.m.', what: ['Banamex Elite cards presale'] },
      { date: '2026-12-09', time: '2:00 p.m.', what: ['Banamex presale for all cards'] },
      { date: '2026-12-10', time: '2:00 p.m.', what: ['General on sale'] },
    ],
    salesNote: 'Fans who aren’t members of the official BSB Army fan club can join before the fan presale closes on Monday, December 7 at 11:00 p.m. local time.',
    salesLine: '¿Boletos? Preventa BSB Army el lunes 7 de diciembre a las 9:00, preventas Banamex del 7 al 9 de diciembre y venta general el jueves 10 a las 14:00 (hora del centro de México).',
    packages: [
      { name: 'Ultimate VIP', ticket: 'BSB Air Millennium Lounge section, standing' },
      { name: 'Diamond VIP', ticket: 'Terminal 1999 floor, standing' },
      { name: 'Gold VIP', ticket: 'BSB Air Pit Right or Left floor, standing' },
      { name: 'Silver VIP', ticket: 'General B standing floor or a premium reserved seat' },
    ],
    packagesNote: 'Each tier comes as a concert package or as a travel package with a hotel stay. Depending on the tier, perks include early entry, a BSB Air boarding pass, the BSB fan pop-up and merchandise store, and the Homecoming welcome event; the Ultimate travel package adds a poster signed by one of the five members.' },
  { id: 'london', city: 'London', country: 'United Kingdom', venue: 'The O2', show: 'Into the Millennium – Homecoming: Live in London',
    dates: ['2027-06-08', '2027-06-09', '2027-06-11', '2027-06-12', '2027-06-13', '2027-06-15', '2027-06-16', '2027-06-18', '2027-06-19', '2027-06-20',
            '2027-08-04', '2027-08-06', '2027-08-07', '2027-08-08', '2027-08-10', '2027-08-11', '2027-08-13', '2027-08-14', '2027-08-15', '2027-08-17'],
    note: 'Twenty nights at The O2. London, you showed up!',
    cheer: 'Going to London? [[Light up your city]] on Millennium Lights.' },
  { id: 'vienna', city: 'Vienna', local: 'Wien', lang: 'de', country: 'Austria', venue: 'Ernst Happel Stadion', show: 'Into the Millennium – Homecoming',
    dates: ['2027-06-24', '2027-06-25'], line: 'Wien, zwei Abende im Ernst-Happel-Stadion – wir sehen uns!',
    cheer: 'Vienna, get those lightsticks ready! [[Light yours]] on Millennium Lights.' },
  { id: 'amsterdam', city: 'Amsterdam', country: 'Netherlands', venue: 'Johan Cruijff ArenA', show: 'Into the Millennium – Homecoming',
    dates: ['2027-07-02', '2027-07-03', '2027-07-04'],
    cheer: 'Heading to Amsterdam? [[Leave your light]] on Millennium Lights.' },
  { id: 'berlin', city: 'Berlin', country: 'Germany', venue: 'Olympiastadion', show: 'Into the Millennium – Homecoming',
    dates: ['2027-07-09', '2027-07-11'], lang: 'de', line: 'Berlin, das Olympiastadion wartet auf euch!',
    cheer: 'See you in Berlin? [[Light your lightstick]].' },
  { id: 'zurich', city: 'Zurich', local: 'Zürich', lang: 'de', country: 'Switzerland', venue: 'Letzigrund', show: 'Into the Millennium – Homecoming',
    dates: ['2027-07-16', '2027-07-17'], line: 'Zürich, zwei Nächte im Letzigrund – seid ihr dabei?',
    cheer: 'Zurich, two nights of Millennium! [[Add your light]] on Millennium Lights.' },
  { id: 'hamburg', city: 'Hamburg', country: 'Germany', venue: 'Volksparkstadion', show: 'Into the Millennium – Homecoming',
    dates: ['2027-07-23', '2027-07-24', '2027-07-25'], lang: 'de', line: 'Hamburg, ab in den Volkspark!',
    cheer: 'Hamburg, it’s your turn to glow. [[Light up your city]].' },
  { id: 'munich', city: 'Munich', local: 'München', lang: 'de', country: 'Germany', venue: 'Allianz Arena', show: 'Into the Millennium – Homecoming',
    dates: ['2027-07-30', '2027-07-31', '2027-08-01'], line: 'München, drei Abende in der Allianz Arena – das wird groß!',
    cheer: 'Munich gets the grand finale. [[Make it shine]] on Millennium Lights.' },
];
