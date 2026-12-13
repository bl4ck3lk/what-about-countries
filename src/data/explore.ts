import { ALL_COUNTRIES, getCountryByIso2 } from './countries';
import type { CountryDossier } from '../types/country';

export type FocusSection = 'story' | 'song' | 'movie' | 'phrases' | 'icebreaker' | 'fact';

function discovery(code: string, question: string, section: FocusSection = 'story') {
  return { country: getCountryByIso2(code)!, question, section };
}

const featured = [
  discovery('MA', 'Why pour mint tea from so high above the glass?'),
  discovery('JP', 'How do you thank someone for a long day’s work?', 'icebreaker'),
  discovery('GH', 'What does a name tell you about the day someone was born?'),
  discovery('CV', 'What does longing sound like in Cabo Verde?', 'song'),
  discovery('BT', 'What happens when chillies are the main ingredient?'),
  discovery('PE', 'How many colours can a potato be?', 'fact'),
];

export const discoveries = [
  ...featured,
  ...ALL_COUNTRIES
    .filter(country => !featured.some(note => note.country === country))
    .map(country => discovery(country.iso2, `“${country.phrases[0].native}”`, 'phrases')),
];

export function randomDiscoveryIndex() {
  return Math.floor(Math.random() * discoveries.length);
}

function journey(title: string, section: FocusSection, codes: string, description: string) {
  return { title, section, description, stops: codes.split(' ').map(code => getCountryByIso2(code)!) };
}

export const journeys = [
  journey('Around the world in 10 songs', 'song', 'CV GH ET IN JP NZ PE BR PT IS',
    'Start with Sodade and end with Hoppípolla.'),
  journey('How the world says hello', 'phrases', 'BR FR MA IN KR JP NZ',
    'Try a greeting in seven places, from Brazil to New Zealand.'),
  journey('Coffee cultures', 'story', 'IT TR VN',
    'Follow the cup from a morning cappuccino to a reading of the grounds and a whipped egg coffee.'),
  journey('Connected by Portuguese', 'story', 'PT CV BR AO TL',
    'Explore five places where Portuguese is an official language.'),
  journey('Islands of the Pacific', 'story', 'PW VU FJ TO WS KI',
    'Meet six island nations, from Palau to Kiribati.'),
  journey('A world of cinema', 'movie', 'MX FR IR IN KR JP',
    'Visit six countries through the eyes of their filmmakers.'),
];

export type Journey = typeof journeys[number];
export type Visit = { country: CountryDossier; date?: string };
export const passportKey = 'wac_passport';
export const legacyKey = 'wac_explored_iso2s';

// The original progress bar saved codes without dates. Keep those stamps undated.
export function readVisits(raw: string | null): Visit[] {
  const visits: Visit[] = [];
  const seen = new Set<string>();
  try {
    const entries: unknown = JSON.parse(raw ?? '[]');
    if (!Array.isArray(entries)) return [];
    for (const entry of entries) {
      const code = typeof entry === 'string' ? entry : entry?.code;
      const country = typeof code === 'string' ? getCountryByIso2(code) : undefined;
      if (!country || seen.has(country.iso2)) continue;
      seen.add(country.iso2);
      const date = typeof entry.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(entry.date)
        && Number.isFinite(Date.parse(entry.date)) ? entry.date : undefined;
      visits.push({ country, date });
    }
  } catch { /* Ignore malformed local data. */ }
  return visits;
}

export function loadVisits() {
  try {
    return readVisits(localStorage.getItem(passportKey) ?? localStorage.getItem(legacyKey));
  } catch {
    return [];
  }
}

export function stampDate(date?: string) {
  return date && new Date(date).toLocaleDateString('en-GB', {
    timeZone: 'UTC', day: '2-digit', month: 'short', year: 'numeric'
  }).toUpperCase();
}
