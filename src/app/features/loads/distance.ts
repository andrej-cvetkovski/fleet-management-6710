import { Place } from '../../core/data/places';
import { Stop } from './load.model';

type Point = Pick<Place, 'lat' | 'lng'>;

const EARTH_RADIUS_KM = 6371;
/** Roads are longer than a straight line; about 30% is a common rule of thumb. */
export const ROAD_FACTOR = 1.3;

/** Straight-line distance between two points on the globe (haversine formula). */
export function straightKm(a: Point, b: Point): number {
  const rad = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

/**
 * Estimated road km from the truck to the last stop, through the stops still ahead.
 *
 * Updates don't say which stops are done, so we look for the leg the truck is on: the one where
 * passing through the truck's position adds the least distance.
 */
export function remainingRoadKm(position: Point, stops: readonly Pick<Stop, 'place'>[]): number {
  const places = stops.map((s) => s.place);
  let next = 1;
  let smallestDetour = Infinity;
  for (let i = 1; i < places.length; i++) {
    const [from, to] = [places[i - 1], places[i]];
    const detour = straightKm(from, position) + straightKm(position, to) - straightKm(from, to);
    if (detour < smallestDetour) {
      smallestDetour = detour;
      next = i;
    }
  }
  let km = 0;
  let here = position;
  for (const place of places.slice(next)) {
    km += straightKm(here, place);
    here = place;
  }
  return km * ROAD_FACTOR;
}
