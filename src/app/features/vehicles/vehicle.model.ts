import { ExpiryStatus, STATUS_SEVERITY, daysUntil, expiryStatus } from '../../shared/expiry';

export type VehicleType = 'tractor' | 'trailer';
export type Ownership = 'own' | 'subcontractor';
export type TrailerKind = 'standard' | 'mega' | 'reefer' | 'box';

export const VEHICLE_TYPE_LABELS: Record<VehicleType, string> = { tractor: 'Tractor unit', trailer: 'Trailer' };
export const OWNERSHIP_LABELS: Record<Ownership, string> = { own: 'Own', subcontractor: 'Subcontractor' };
export const TRAILER_KIND_LABELS: Record<TrailerKind, string> = {
  standard: 'Standard curtainsider',
  mega: 'Mega',
  reefer: 'Reefer',
  box: 'Box',
};

export interface Vehicle {
  id: string;
  type: VehicleType;
  ownership: Ownership;
  /** Company that owns the vehicle when `ownership` is "subcontractor". */
  subcontractor: string;
  /** Normalized: uppercase, single spaces, e.g. "SK 4821 AB". */
  plate: string;
  vin: string;
  year: number | null;
  make: string;
  model: string;
  color: string;
  /** Tractors: latest known odometer reading. Logging a repair with a higher reading moves it up. */
  odometerKm: number | null;
  /** Trailers only. */
  trailerKind: TrailerKind | null;
  /** Trailers only: the tractor it is coupled to. A tractor pulls at most one trailer. */
  tractorId: string | null;
  /** Document expiry dates as "YYYY-MM-DD", or null when not entered. */
  registrationExpiry: string | null;
  cmrExpiry: string | null;
  extinguisherExpiry: string | null;
  createdAt: string;
}

export type VehicleInput = Omit<Vehicle, 'id' | 'createdAt'>;

export type DocumentKind = 'registration' | 'cmr' | 'extinguisher';

export const DOCUMENT_LABELS: Record<DocumentKind, string> = {
  registration: 'Registration',
  cmr: 'CMR insurance',
  extinguisher: 'Fire extinguisher',
};

export interface VehicleDocument {
  kind: DocumentKind;
  label: string;
  date: string | null;
  status: ExpiryStatus;
  /** Days until expiry; null when there is no date. */
  days: number | null;
}

/** The three dated documents of a vehicle, with their status for today. */
export function vehicleDocuments(v: Vehicle, now = new Date()): VehicleDocument[] {
  const docs: [DocumentKind, string | null][] = [
    ['registration', v.registrationExpiry],
    ['cmr', v.cmrExpiry],
    ['extinguisher', v.extinguisherExpiry],
  ];
  return docs.map(([kind, date]) => ({
    kind,
    label: DOCUMENT_LABELS[kind],
    date,
    status: expiryStatus(date, now),
    days: date ? daysUntil(date, now) : null,
  }));
}

/** The most urgent document of a vehicle (expired before due before missing before ok). */
export function worstDocument(v: Vehicle, now = new Date()): VehicleDocument {
  return vehicleDocuments(v, now).reduce((worst, doc) => {
    const a = STATUS_SEVERITY[doc.status];
    const b = STATUS_SEVERITY[worst.status];
    if (a !== b) return a > b ? doc : worst;
    return (doc.days ?? Infinity) < (worst.days ?? Infinity) ? doc : worst;
  });
}

/** "sk4821ab" or "SK  4821 ab" -> "SK 4821 AB": uppercase, a space between letters and digits, single spaces. */
export function normalizePlate(plate: string): string {
  return plate
    .toUpperCase()
    .replace(/([A-Z])(?=\d)|(\d)(?=[A-Z])/g, '$1$2 ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function vehicleTitle(v: Vehicle): string {
  return [v.make, v.model].filter(Boolean).join(' ');
}

export type RepairKind = 'oil' | 'tyres' | 'repair' | 'other';

export const REPAIR_KIND_LABELS: Record<RepairKind, string> = {
  oil: 'Oil change',
  tyres: 'Tyres',
  repair: 'Repair',
  other: 'Other',
};

/** Repairs and services are only tracked for our own vehicles, not subcontractors'. */
export function tracksRepairs(v: Pick<Vehicle, 'ownership'>): boolean {
  return v.ownership === 'own';
}

export interface Repair {
  id: string;
  vehicleId: string;
  kind: RepairKind;
  /** "YYYY-MM-DD" */
  date: string;
  description: string;
  /** Required for oil changes: the next one is due 60,000 km later. */
  odometerKm: number | null;
  workshop: string;
}

export type RepairInput = Omit<Repair, 'id'>;
