/**
 * The one clean lookup list for countries and cities.
 *
 * Each country appears once, keyed by its ISO 3166-1 alpha-2 code, with one English name.
 * Each city appears once per country, so "Tetovo" can't also exist as "Тетово" or "TET",
 * and statistics never split one country into two slices.
 */

export interface Country {
  /** ISO 3166-1 alpha-2, e.g. "MK". Kosovo uses the user-assigned code "XK". */
  code: string;
  name: string;
}

export interface City {
  id: string;
  name: string;
  countryCode: string;
  lat: number;
  lng: number;
}

export const COUNTRIES: readonly Country[] = [
  { code: 'AL', name: 'Albania' },
  { code: 'AT', name: 'Austria' },
  { code: 'BE', name: 'Belgium' },
  { code: 'BG', name: 'Bulgaria' },
  { code: 'HR', name: 'Croatia' },
  { code: 'CZ', name: 'Czechia' },
  { code: 'FR', name: 'France' },
  { code: 'DE', name: 'Germany' },
  { code: 'GR', name: 'Greece' },
  { code: 'HU', name: 'Hungary' },
  { code: 'IT', name: 'Italy' },
  { code: 'XK', name: 'Kosovo' },
  { code: 'NL', name: 'Netherlands' },
  { code: 'MK', name: 'North Macedonia' },
  { code: 'PL', name: 'Poland' },
  { code: 'RO', name: 'Romania' },
  { code: 'RS', name: 'Serbia' },
  { code: 'SI', name: 'Slovenia' },
];

export const CITIES: readonly City[] = [
  // North Macedonia
  { id: 'mk-skopje', name: 'Skopje', countryCode: 'MK', lat: 41.9981, lng: 21.4254 },
  { id: 'mk-bitola', name: 'Bitola', countryCode: 'MK', lat: 41.0314, lng: 21.3347 },
  { id: 'mk-kumanovo', name: 'Kumanovo', countryCode: 'MK', lat: 42.1322, lng: 21.7144 },
  { id: 'mk-tetovo', name: 'Tetovo', countryCode: 'MK', lat: 42.0069, lng: 20.9715 },
  { id: 'mk-veles', name: 'Veles', countryCode: 'MK', lat: 41.7156, lng: 21.7756 },
  { id: 'mk-stip', name: 'Štip', countryCode: 'MK', lat: 41.7458, lng: 22.1956 },
  { id: 'mk-strumica', name: 'Strumica', countryCode: 'MK', lat: 41.4375, lng: 22.6431 },
  { id: 'mk-kavadarci', name: 'Kavadarci', countryCode: 'MK', lat: 41.4331, lng: 22.0119 },
  { id: 'mk-ohrid', name: 'Ohrid', countryCode: 'MK', lat: 41.1172, lng: 20.8016 },
  { id: 'mk-prilep', name: 'Prilep', countryCode: 'MK', lat: 41.3464, lng: 21.5547 },
  { id: 'mk-gevgelija', name: 'Gevgelija', countryCode: 'MK', lat: 41.1392, lng: 22.5025 },
  // Germany
  { id: 'de-munich', name: 'Munich', countryCode: 'DE', lat: 48.1351, lng: 11.582 },
  { id: 'de-nuremberg', name: 'Nuremberg', countryCode: 'DE', lat: 49.4521, lng: 11.0767 },
  { id: 'de-stuttgart', name: 'Stuttgart', countryCode: 'DE', lat: 48.7758, lng: 9.1829 },
  { id: 'de-frankfurt', name: 'Frankfurt am Main', countryCode: 'DE', lat: 50.1109, lng: 8.6821 },
  { id: 'de-hamburg', name: 'Hamburg', countryCode: 'DE', lat: 53.5511, lng: 9.9937 },
  { id: 'de-cologne', name: 'Cologne', countryCode: 'DE', lat: 50.9375, lng: 6.9603 },
  { id: 'de-leipzig', name: 'Leipzig', countryCode: 'DE', lat: 51.3397, lng: 12.3731 },
  // Austria
  { id: 'at-vienna', name: 'Vienna', countryCode: 'AT', lat: 48.2082, lng: 16.3738 },
  { id: 'at-linz', name: 'Linz', countryCode: 'AT', lat: 48.3069, lng: 14.2858 },
  { id: 'at-graz', name: 'Graz', countryCode: 'AT', lat: 47.0707, lng: 15.4395 },
  { id: 'at-salzburg', name: 'Salzburg', countryCode: 'AT', lat: 47.8095, lng: 13.055 },
  // Benelux and France
  { id: 'nl-rotterdam', name: 'Rotterdam', countryCode: 'NL', lat: 51.9244, lng: 4.4777 },
  { id: 'nl-venlo', name: 'Venlo', countryCode: 'NL', lat: 51.3704, lng: 6.1724 },
  { id: 'be-antwerp', name: 'Antwerp', countryCode: 'BE', lat: 51.2194, lng: 4.4025 },
  { id: 'fr-lyon', name: 'Lyon', countryCode: 'FR', lat: 45.764, lng: 4.8357 },
  // Italy
  { id: 'it-verona', name: 'Verona', countryCode: 'IT', lat: 45.4384, lng: 10.9916 },
  { id: 'it-milan', name: 'Milan', countryCode: 'IT', lat: 45.4642, lng: 9.19 },
  { id: 'it-padua', name: 'Padua', countryCode: 'IT', lat: 45.4064, lng: 11.8768 },
  // Central Europe
  { id: 'pl-poznan', name: 'Poznań', countryCode: 'PL', lat: 52.4064, lng: 16.9252 },
  { id: 'cz-prague', name: 'Prague', countryCode: 'CZ', lat: 50.0755, lng: 14.4378 },
  { id: 'hu-budapest', name: 'Budapest', countryCode: 'HU', lat: 47.4979, lng: 19.0402 },
  // Balkans and Greece
  { id: 'hr-zagreb', name: 'Zagreb', countryCode: 'HR', lat: 45.815, lng: 15.9819 },
  { id: 'hr-rijeka', name: 'Rijeka', countryCode: 'HR', lat: 45.3271, lng: 14.4422 },
  { id: 'si-ljubljana', name: 'Ljubljana', countryCode: 'SI', lat: 46.0569, lng: 14.5058 },
  { id: 'si-koper', name: 'Koper', countryCode: 'SI', lat: 45.5481, lng: 13.7302 },
  { id: 'rs-belgrade', name: 'Belgrade', countryCode: 'RS', lat: 44.7866, lng: 20.4489 },
  { id: 'rs-nis', name: 'Niš', countryCode: 'RS', lat: 43.3209, lng: 21.8958 },
  { id: 'bg-sofia', name: 'Sofia', countryCode: 'BG', lat: 42.6977, lng: 23.3219 },
  { id: 'bg-plovdiv', name: 'Plovdiv', countryCode: 'BG', lat: 42.1354, lng: 24.7453 },
  { id: 'ro-timisoara', name: 'Timișoara', countryCode: 'RO', lat: 45.7489, lng: 21.2087 },
  { id: 'ro-bucharest', name: 'Bucharest', countryCode: 'RO', lat: 44.4268, lng: 26.1025 },
  { id: 'gr-thessaloniki', name: 'Thessaloniki', countryCode: 'GR', lat: 40.6401, lng: 22.9444 },
  { id: 'al-tirana', name: 'Tirana', countryCode: 'AL', lat: 41.3275, lng: 19.8187 },
  { id: 'xk-pristina', name: 'Pristina', countryCode: 'XK', lat: 42.6629, lng: 21.1655 },
];

const citiesById = new Map(CITIES.map((c) => [c.id, c]));
const countriesByCode = new Map(COUNTRIES.map((c) => [c.code, c]));

export function findCity(id: string | null | undefined): City | undefined {
  return id ? citiesById.get(id) : undefined;
}

let regionNames: Intl.DisplayNames | undefined;

/** English country name for an ISO code; works for every country, not only those in COUNTRIES. */
export function countryName(code: string | null | undefined): string {
  if (!code) return '';
  const known = countriesByCode.get(code)?.name;
  if (known) return known;
  try {
    regionNames ??= new Intl.DisplayNames(['en'], { type: 'region' });
    return regionNames.of(code) ?? code;
  } catch {
    return code;
  }
}

/** "Munich, Germany" */
export function cityLabel(city: City | null | undefined): string {
  return city ? `${city.name}, ${countryName(city.countryCode)}` : '';
}

/** Case- and accent-insensitive text for search ("Stip" finds "Štip"). */
export function normalizeForSearch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
}
