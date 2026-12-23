import { Injectable, signal } from '@angular/core';
import { countryName, normalizeForSearch } from './locations';

/** A city picked from the European city list. Saved as-is on loads and road events. */
export interface Place {
  city: string;
  /** ISO 3166-1 alpha-2, e.g. "MK". */
  country: string;
  /** Region or province, when it helps tell same-named cities apart; may be empty. */
  region: string;
  lat: number;
  lng: number;
}

/** "Munich, Germany" */
export function placeLabel(place: Place | null | undefined): string {
  return place ? `${place.city}, ${countryName(place.country)}` : '';
}

/** "Munich, DE" */
export function placeShort(place: Place | null | undefined): string {
  return place ? `${place.city}, ${place.country}` : '';
}

/** The shape of public/data/europe-cities.json (built by scripts/build-europe-cities.ts). */
export interface CityFile {
  attribution: string;
  regions: string[];
  /** [name, other spellings (lower case, no accents, "|"-separated), country, region index (-1 = none), lat, lng], biggest first. */
  cities: [string, string, string, number, number, number][];
}

interface Entry {
  place: Place;
  /** Normalized name and ASCII name, for matching. */
  keys: string[];
  country: string;
  countryKey: string;
}

export function buildIndex(file: CityFile): Entry[] {
  return file.cities.map(([name, aliases, country, region, lat, lng]) => {
    const regionName = region >= 0 ? file.regions[region] : '';
    const keys = [normalizeForSearch(name), ...(aliases ? aliases.split('|') : [])];
    // Hide a region that only repeats the city's name (municipalities: "Štip" in "Shtip").
    const showRegion = regionName && !keys.includes(normalizeForSearch(regionName));
    return {
      place: { city: name, country, region: showRegion ? regionName : '', lat, lng },
      keys,
      country: country.toLowerCase(),
      countryKey: normalizeForSearch(countryName(country)),
    };
  });
}

/**
 * Finds cities for what was typed. "muni" finds Munich; "stip" finds Štip; "wien" finds Vienna; "frankfurt, de" or
 * "frankfurt germany" narrows by country. Names that start with the text come first, biggest city first.
 */
export function searchPlaces(index: readonly Entry[], query: string, limit = 8): Place[] {
  const parts = normalizeForSearch(query).split(',').map((p) => p.trim());
  let text = parts[0] ?? '';
  let country = parts[1] ?? '';
  if (!country) {
    // "frankfurt germany" / "skopje mk": a trailing word that names a country.
    const words = text.split(/\s+/);
    const last = words.at(-1) ?? '';
    if (words.length > 1 && index.some((e) => e.country === last || e.countryKey === last)) {
      country = last;
      text = words.slice(0, -1).join(' ');
    }
  }
  if (!text) return [];

  const inCountry = (e: Entry) => !country || e.country === country || e.countryKey.startsWith(country);
  // Exact names first ("nis" → Niš before Nizhny Novgorod), then names that start with the text,
  // then later words, then anywhere. Within each group, biggest city first (the file's order).
  const exact: Place[] = [];
  const starts: Place[] = [];
  const words: Place[] = [];
  const contains: Place[] = [];
  for (const e of index) {
    if (!inCountry(e)) continue;
    if (e.keys.includes(text)) exact.push(e.place);
    else if (starts.length < limit && e.keys.some((k) => k.startsWith(text))) starts.push(e.place);
    else if (words.length < limit && e.keys.some((k) => k.includes(` ${text}`) || k.includes(`-${text}`))) words.push(e.place);
    else if (contains.length < limit && text.length >= 3 && e.keys.some((k) => k.includes(text))) contains.push(e.place);
  }
  return [...exact, ...starts, ...words, ...contains].slice(0, limit);
}

/** Loads the city list once, on first use (it's about 375 kB compressed, so it isn't in the app bundle). */
@Injectable({ providedIn: 'root' })
export class PlacesService {
  private index: Entry[] = [];
  private loading?: Promise<void>;
  private readonly _ready = signal(false);
  private readonly _error = signal<string | null>(null);

  readonly ready = this._ready.asReadonly();
  readonly error = this._error.asReadonly();

  load(): Promise<void> {
    this.loading ??= fetch('data/europe-cities.json')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<CityFile>;
      })
      .then((file) => {
        this.index = buildIndex(file);
        this._ready.set(true);
      })
      .catch(() => {
        this.loading = undefined;
        this._error.set('The city list could not be loaded. Check your connection and try again.');
      });
    return this.loading;
  }

  search(query: string, limit = 8): Place[] {
    return searchPlaces(this.index, query, limit);
  }

  /** Test helper. */
  useData(file: CityFile): void {
    this.index = buildIndex(file);
    this._ready.set(true);
  }
}
