import { CityFile, buildIndex, placeLabel, searchPlaces } from './places';

// Biggest first, like the real file.
const file: CityFile = {
  attribution: '',
  regions: ['Bavaria', 'Hesse', 'Brandenburg', 'Grad Skopje', 'Shtip'],
  cities: [
    ['Munich', 'munchen|minhen', 'DE', 0, 48.14, 11.58],
    ['Frankfurt am Main', '', 'DE', 1, 50.11, 8.68],
    ['Skopje', '', 'MK', 3, 42.0, 21.43],
    ['Thessaloníki', 'solun|saloniki', 'GR', -1, 40.64, 22.94],
    ['Štip', 'shtip', 'MK', 4, 41.75, 22.2],
    ['Frankfurt (Oder)', '', 'DE', 2, 52.34, 14.55],
    ['Mühldorf', '', 'DE', 0, 48.24, 12.52],
    ['Nizhniy Novgorod', 'nizhny novgorod', 'RU', -1, 56.33, 44.0],
    ['Niš', 'nis', 'RS', -1, 43.32, 21.9],
  ],
};
const index = buildIndex(file);
const names = (query: string) => searchPlaces(index, query).map((p) => p.city);

describe('city search', () => {
  it('finds cities by the start of the name, biggest first', () => {
    expect(names('mu')).toEqual(['Munich', 'Mühldorf']);
    expect(names('frankfurt')).toEqual(['Frankfurt am Main', 'Frankfurt (Oder)']);
  });

  it('ignores accents and case', () => {
    expect(names('THESSALONIKI')).toEqual(['Thessaloníki']);
    expect(names('stip')).toEqual(['Štip']);
    expect(names('muhl')).toEqual(['Mühldorf']);
  });

  it('finds other spellings: local, transliterated and foreign names', () => {
    expect(names('solun')).toEqual(['Thessaloníki']);
    expect(names('shtip')).toEqual(['Štip']);
    expect(names('münchen')).toEqual(['Munich']);
  });

  it('puts an exact name first, even before bigger cities', () => {
    expect(names('nis')[0]).toBe('Niš');
    expect(names('ni')).toEqual(['Nizhniy Novgorod', 'Niš']);
  });

  it('matches later words in the name', () => {
    expect(names('oder')).toEqual(['Frankfurt (Oder)']);
  });

  it('narrows by country code or name', () => {
    expect(names('frankfurt, de').length).toBe(2);
    expect(names('skopje mk')).toEqual(['Skopje']);
    expect(names('stip, north mac')).toEqual(['Štip']);
    expect(names('munich, mk')).toEqual([]);
  });

  it('keeps the region only when it adds something', () => {
    const [skopje] = searchPlaces(index, 'skopje');
    expect(skopje.region).toBe('Grad Skopje');
    const [stip] = searchPlaces(index, 'stip');
    expect(stip.region).toBe('');
    const [munich] = searchPlaces(index, 'munich');
    expect(munich.region).toBe('Bavaria');
    expect(placeLabel(munich)).toBe('Munich, Germany');
  });

  it('returns nothing for an empty query', () => {
    expect(names('  ')).toEqual([]);
  });
});
