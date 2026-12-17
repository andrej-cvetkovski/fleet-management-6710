import { Repair, Vehicle } from './vehicle.model';

/** Company rule: engine oil is changed every 60,000 km. */
export const OIL_CHANGE_INTERVAL_KM = 60_000;
/** Warn this many km before the change is due. */
export const OIL_DUE_SOON_KM = 5_000;

export type OilStatus = 'ok' | 'due' | 'overdue' | 'unknown';

export const OIL_STATUS_LABELS: Record<OilStatus, string> = {
  ok: 'OK',
  due: 'Due soon',
  overdue: 'Overdue',
  unknown: 'No oil change logged',
};

export interface OilInfo {
  vehicle: Vehicle;
  /** The latest oil change with an odometer reading. */
  last: Repair | undefined;
  currentKm: number | null;
  kmSince: number | null;
  nextDueKm: number | null;
  /** Negative when overdue. */
  remainingKm: number | null;
  status: OilStatus;
}

/**
 * Oil-change status of one vehicle, from its repair log and current odometer.
 * Pure function, so the rule is unit-tested without Angular.
 */
export function oilInfo(vehicle: Vehicle, repairs: readonly Repair[]): OilInfo {
  const last = repairs
    .filter((r) => r.vehicleId === vehicle.id && r.kind === 'oil' && r.odometerKm !== null)
    .reduce<Repair | undefined>((latest, r) => (!latest || r.odometerKm! > latest.odometerKm! ? r : latest), undefined);

  const currentKm = vehicle.odometerKm;
  if (!last || currentKm === null) {
    return { vehicle, last, currentKm, kmSince: null, nextDueKm: null, remainingKm: null, status: 'unknown' };
  }

  const kmSince = Math.max(0, currentKm - last.odometerKm!);
  const nextDueKm = last.odometerKm! + OIL_CHANGE_INTERVAL_KM;
  const remainingKm = nextDueKm - Math.max(currentKm, last.odometerKm!);
  const status: OilStatus = remainingKm < 0 ? 'overdue' : remainingKm <= OIL_DUE_SOON_KM ? 'due' : 'ok';
  return { vehicle, last, currentKm, kmSince, nextDueKm, remainingKm, status };
}

/** Most urgent first: overdue, due, ok (fewest km left first), then unknown. */
export function byUrgency(a: OilInfo, b: OilInfo): number {
  if (a.remainingKm === null || b.remainingKm === null) {
    return a.remainingKm === null ? (b.remainingKm === null ? a.vehicle.plate.localeCompare(b.vehicle.plate) : 1) : -1;
  }
  return a.remainingKm - b.remainingKm;
}
