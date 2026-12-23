/**
 * Builds public/data/europe-cities.json, the city list behind the route and position pickers.
 *
 * Source: GeoNames "cities5000" (every place with 5,000+ inhabitants) and "admin1CodesASCII"
 * (region names), licensed CC BY 4.0 — https://www.geonames.org/. Download both from
 * https://download.geonames.org/export/dump/, unzip, then:
 *
 *   npx tsx scripts/build-europe-cities.ts <folder with cities5000.txt and admin1CodesASCII.txt>
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** European countries (ISO 3166-1 alpha-2), plus Turkey, a common destination. Russia only west of the Urals. */
const EUROPE = new Set(
  (
    'AD AL AT AX BA BE BG BY CH CY CZ DE DK EE ES FI FO FR GB GG GI GR HR HU IE IM IS IT JE LI LT LU LV ' +
    'MC MD ME MK MT NL NO PL PT RO RS RU SE SI SK SM TR UA VA XK'
  ).split(' '),
);
const URALS_LONGITUDE = 60;

/** Skip city districts (PPLX), historical (PPLH), abandoned (PPLQ) and destroyed (PPLW) places. */
const SKIP_FEATURES = new Set(['PPLX', 'PPLH', 'PPLQ', 'PPLW']);

const folder = process.argv[2];
if (!folder) {
  console.error('Usage: npx tsx scripts/build-europe-cities.ts <geonames folder>');
  process.exit(1);
}

const regionNames = new Map<string, string>();
for (const line of readFileSync(join(folder, 'admin1CodesASCII.txt'), 'utf8').split('\n')) {
  const [code, name] = line.split('\t');
  if (code && name) regionNames.set(code, name);
}

const regions: string[] = [];
const regionIndex = new Map<string, number>();
function region(name: string | undefined): number {
  if (!name) return -1;
  if (!regionIndex.has(name)) {
    regionIndex.set(name, regions.length);
    regions.push(name);
  }
  return regionIndex.get(name)!;
}

/** Lower case, no accents: what the app compares when searching. */
function fold(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

const LATIN = /^[\p{Script=Latin}\s\-'’.()]+$/u;
/** Has a letter outside plain ASCII, e.g. Štip, Kočani, Beč: a local spelling, not a transliteration. */
const ACCENTED = /[^\x00-\x7f]/;
/** Airport and other codes ("VIE", "SKG"). */
const CODE = /^[A-Z]{3,4}$/;
/** Big cities also get their common foreign names (Wien, Beč, Solun, München…). */
const BIG_CITY = 300_000;

/** "Shtip" → "stip", "Kochani" → "kocani", "Delchevo" → "delcevo": undo English-style digraphs. */
function unDigraph(folded: string): string {
  return folded.replace(/sh/g, 's').replace(/ch/g, 'c').replace(/zh/g, 'z').replace(/kh/g, 'h').replace(/dj/g, 'd');
}

/**
 * Extra spellings to search by. GeoNames' main name is sometimes an English-style transliteration
 * ("Shtip" for Štip, "Kochani" for Kočani), so the local spelling and a digraph-free form are added.
 * Big cities also get their foreign names, so "Wien" or "Solun" work.
 */
function aliases(name: string, ascii: string, alternates: string, population: number): string[] {
  const own = new Set([fold(name)]);
  const out = new Set<string>();
  const add = (text: string) => {
    const key = fold(text);
    if (key && !own.has(key)) out.add(key);
  };
  add(ascii);
  add(unDigraph(fold(name)));
  const latin = alternates
    .split(',')
    .map((a) => a.trim())
    .filter((a) => a && a.length <= 25 && LATIN.test(a) && !CODE.test(a));
  latin.filter((a) => ACCENTED.test(a)).slice(0, 3).forEach(add);
  if (population >= BIG_CITY) latin.forEach(add);
  return [...out].slice(0, population >= BIG_CITY ? 80 : 5);
}

/**
 * The name to show. A few GeoNames names are Cyrillic or Greek (use the ASCII form), and some are
 * English-style transliterations: "Shtip" is shown as Štip when that local spelling is listed.
 */
/** Countries whose GeoNames names are often English-style transliterations of Slavic spellings. */
const SLAVIC_TRANSLITERATED = new Set(['MK', 'RS', 'BG', 'ME', 'BA', 'XK', 'UA', 'BY', 'RU']);

function displayName(name: string, ascii: string, alternates: string, country: string): string {
  const base = LATIN.test(name) ? name : ascii;
  const target = unDigraph(fold(base));
  // Only English-style spellings (sh, ch, zh…) are replaced; "Skopje" or "Munich" stay as they are.
  if (!SLAVIC_TRANSLITERATED.has(country) || ACCENTED.test(base) || target === fold(base)) return base;
  const matches = alternates
    .split(',')
    .map((a) => a.trim())
    .filter((a) => ACCENTED.test(a) && LATIN.test(a) && fold(a) === target);
  // Only the South Slavic letters (Štip, Kočani), not e.g. the Turkish ones (Ştip, Koçani).
  return matches.find((a) => /[šžčćđ]/i.test(a)) ?? base;
}

type Row = [name: string, aliases: string, country: string, region: number, lat: number, lng: number, population: number];
const cities: Row[] = [];

for (const line of readFileSync(join(folder, 'cities5000.txt'), 'utf8').split('\n')) {
  const f = line.split('\t');
  if (f.length < 15) continue;
  const [, rawName, ascii, alternates, lat, lng, , feature, country, , admin1, , , , population] = f;
  const name = displayName(rawName, ascii, alternates, country);
  if (!EUROPE.has(country) || SKIP_FEATURES.has(feature)) continue;
  if (country === 'RU' && Number(lng) > URALS_LONGITUDE) continue;
  cities.push([
    name,
    aliases(name, ascii, alternates, Number(population)).join('|'),
    country,
    region(regionNames.get(`${country}.${admin1}`)),
    Math.round(Number(lat) * 1e4) / 1e4,
    Math.round(Number(lng) * 1e4) / 1e4,
    Number(population),
  ]);
}

// Biggest first, so the most likely match is at the top of the suggestions. Population isn't shipped.
cities.sort((a, b) => b[6] - a[6]);

const target = resolve(dirname(fileURLToPath(import.meta.url)), '../public/data/europe-cities.json');
mkdirSync(dirname(target), { recursive: true });
writeFileSync(
  target,
  JSON.stringify({
    attribution: 'City data © GeoNames (geonames.org), CC BY 4.0. Places with 5,000+ inhabitants.',
    fields: ['name', 'aliases (lower case, no accents, separated by |)', 'country', 'region', 'lat', 'lng'],
    regions,
    cities: cities.map((c) => c.slice(0, 6)),
  }),
);
console.log(`Wrote ${target}: ${cities.length} cities in ${new Set(cities.map((c) => c[2])).size} countries.`);
