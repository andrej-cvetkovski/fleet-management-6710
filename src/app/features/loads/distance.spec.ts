import { ROAD_FACTOR, remainingRoadKm, straightKm } from './distance';

const at = (lat: number, lng: number) => ({ city: '', country: '', region: '', lat, lng });
const skopje = at(41.9965, 21.4314);
const nis = at(43.3247, 21.9033);
const belgrade = at(44.804, 20.4651);
const budapest = at(47.4984, 19.0404);

describe('distance', () => {
  it('measures a straight line', () => {
    expect(straightKm(skopje, skopje)).toBe(0);
    // One degree of latitude is about 111 km everywhere.
    expect(straightKm(at(42, 21), at(43, 21))).toBeCloseTo(111.2, 1);
  });

  it('adds 30% for the road', () => {
    const km = remainingRoadKm(nis, [{ place: skopje }, { place: belgrade }]);
    expect(km).toBeCloseTo(straightKm(nis, belgrade) * ROAD_FACTOR);
  });

  it('goes through the stops still ahead, and skips the ones already passed', () => {
    const stops = [{ place: skopje }, { place: belgrade }, { place: budapest }];
    const legs = (straightKm(nis, belgrade) + straightKm(belgrade, budapest)) * ROAD_FACTOR;
    expect(remainingRoadKm(nis, stops)).toBeCloseTo(legs);

    const szeged = at(46.253, 20.1482);
    expect(remainingRoadKm(szeged, stops)).toBeCloseTo(straightKm(szeged, budapest) * ROAD_FACTOR);
  });
});
