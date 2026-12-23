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
  /** Trucks only: CMR insurance is not taken out for trailers. */
  cmrExpiry: string | null;
  extinguisherExpiry: string | null;
  /** Trucks only: the truck's transport license, international or domestic. */
  licenseKind: LicenseKind | null;
  licenseExpiry: string | null;
  /** Trucks only: when the tachograph was last inspected, and when the next inspection is due. */
  tachographDate: string | null;
  tachographExpiry: string | null;
  createdAt: string;
}

export type VehicleInput = Omit<Vehicle, 'id' | 'createdAt'>;

export type LicenseKind = 'international' | 'domestic';

export const LICENSE_KIND_LABELS: Record<LicenseKind, string> = {
  international: 'International',
  domestic: 'Domestic',
};

export type DocumentKind = 'registration' | 'cmr' | 'license' | 'tachograph' | 'extinguisher';

export const DOCUMENT_LABELS: Record<DocumentKind, string> = {
  registration: 'Registration',
  cmr: 'CMR insurance',
  license: 'Transport license',
  tachograph: 'Tachograph',
  extinguisher: 'Fire extinguisher',
};

/** Documents only trucks (tractor units) have. */
export const TRUCK_ONLY_DOCUMENTS: readonly DocumentKind[] = ['cmr', 'license', 'tachograph'];

/** Which vehicle field holds each document's expiry date. */
export const EXPIRY_FIELDS: Record<
  DocumentKind,
  'registrationExpiry' | 'cmrExpiry' | 'licenseExpiry' | 'tachographExpiry' | 'extinguisherExpiry'
> = {
  registration: 'registrationExpiry',
  cmr: 'cmrExpiry',
  license: 'licenseExpiry',
  tachograph: 'tachographExpiry',
  extinguisher: 'extinguisherExpiry',
};

export interface VehicleDocument {
  kind: DocumentKind;
  label: string;
  date: string | null;
  status: ExpiryStatus;
  /** Days until expiry; null when there is no date. */
  days: number | null;
  /** Tachograph only: when the last inspection was done. */
  lastDone?: string | null;
}

/** "International license", or "Transport license" while the kind isn't set. */
export function licenseLabel(kind: LicenseKind | null): string {
  return kind ? `${LICENSE_KIND_LABELS[kind]} license` : DOCUMENT_LABELS.license;
}

/** A dated document with its status for today. */
export function datedDocument<K>(kind: K, label: string, date: string | null, now = new Date()) {
  return { kind, label, date, status: expiryStatus(date, now), days: date ? daysUntil(date, now) : null };
}

/** Documents (and their expiry dates) are only tracked for our own vehicles, not subcontractors'. */
export function tracksDocuments(v: Pick<Vehicle, 'ownership'>): boolean {
  return v.ownership === 'own';
}

/** No document dates: what a subcontractor vehicle stores. */
export const NO_DOCUMENTS = {
  registrationExpiry: null,
  cmrExpiry: null,
  extinguisherExpiry: null,
  licenseKind: null,
  licenseExpiry: null,
  tachographDate: null,
  tachographExpiry: null,
} as const;

/**
 * The dated documents of a vehicle, with their status for today. None for subcontractor vehicles.
 * Trucks: registration, CMR insurance, transport license, tachograph, fire extinguisher. Trailers: registration, fire extinguisher.
 */
export function vehicleDocuments(v: Vehicle, now = new Date()): VehicleDocument[] {
  if (!tracksDocuments(v)) return [];
  const truck = v.type === 'tractor';
  const docs: VehicleDocument[] = [datedDocument<DocumentKind>('registration', DOCUMENT_LABELS.registration, v.registrationExpiry, now)];
  if (truck) {
    docs.push(
      datedDocument<DocumentKind>('cmr', DOCUMENT_LABELS.cmr, v.cmrExpiry, now),
      datedDocument<DocumentKind>('license', licenseLabel(v.licenseKind), v.licenseExpiry, now),
      { ...datedDocument<DocumentKind>('tachograph', DOCUMENT_LABELS.tachograph, v.tachographExpiry, now), lastDone: v.tachographDate },
    );
  }
  docs.push(datedDocument<DocumentKind>('extinguisher', DOCUMENT_LABELS.extinguisher, v.extinguisherExpiry, now));
  return docs;
}

/** The most urgent document of a vehicle (expired before due before missing before ok); undefined when documents aren't tracked. */
export function worstDocument(v: Vehicle, now = new Date()): VehicleDocument | undefined {
  const docs = vehicleDocuments(v, now);
  if (!docs.length) return undefined;
  return docs.reduce((worst, doc) => {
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
