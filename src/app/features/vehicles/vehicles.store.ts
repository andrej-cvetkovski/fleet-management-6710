import { Injectable, computed, inject } from '@angular/core';
import { DataTable, newId } from '../../shared/data-table';
import { DocumentKind, EXPIRY_FIELDS, NO_DOCUMENTS, Repair, TRUCK_ONLY_DOCUMENTS, tracksDocuments, RepairInput, Vehicle, VehicleInput, normalizePlate, tracksRepairs } from './vehicle.model';
import { seedRepairs, seedVehicles } from './vehicles.seed';

@Injectable({ providedIn: 'root' })
export class VehiclesStore extends DataTable<Vehicle> {
  protected readonly table = 'vehicles';
  protected readonly label = 'vehicle list';
  protected seed(): Vehicle[] {
    return seedVehicles();
  }

  /** Tractors first, then trailers; each sorted by plate. */
  readonly vehicles = computed(() =>
    [...this.items()].sort((a, b) => (a.type === b.type ? a.plate.localeCompare(b.plate) : a.type === 'tractor' ? -1 : 1)),
  );
  readonly tractors = computed(() => this.vehicles().filter((v) => v.type === 'tractor'));

  /** The trailer currently coupled to a tractor, if any. */
  trailerOf(tractorId: string): Vehicle | undefined {
    return this.items().find((v) => v.type === 'trailer' && v.tractorId === tractorId);
  }

  findDuplicate(input: Pick<VehicleInput, 'plate' | 'vin'>, exceptId?: string): string | null {
    const plate = normalizePlate(input.plate);
    const vin = input.vin.trim().toUpperCase();
    for (const v of this.items()) {
      if (v.id === exceptId) continue;
      if (v.plate === plate) return `Plate ${plate} is already registered.`;
      if (vin && v.vin === vin) return `VIN ${vin} already belongs to ${v.plate}.`;
    }
    return null;
  }

  async create(input: VehicleInput): Promise<Vehicle> {
    const duplicate = this.findDuplicate(input);
    if (duplicate) throw new Error(duplicate);
    const vehicle: Vehicle = { ...normalize(input), id: newId(), createdAt: new Date().toISOString() };
    checkTachograph(vehicle);
    // The database allows one trailer per tractor, so free the tractor first.
    await this.uncoupleOthers(vehicle);
    return this.insert(vehicle);
  }

  async update(id: string, input: VehicleInput): Promise<Vehicle> {
    const existing = this.byId(id);
    if (!existing) throw new Error('This vehicle no longer exists.');
    const duplicate = this.findDuplicate(input, id);
    if (duplicate) throw new Error(duplicate);
    const vehicle: Vehicle = { ...existing, ...normalize(input) };
    checkTachograph(vehicle);
    await this.uncoupleOthers(vehicle);
    // A tractor that became a trailer can no longer pull one.
    if (vehicle.type === 'trailer') {
      await this.patchWhere((v) => v.tractorId === vehicle.id, (v) => ({ ...v, tractorId: null }));
    }
    return this.replace(vehicle);
  }

  /**
   * Sets one document's expiry date ("YYYY-MM-DD"), e.g. after it was renewed. Null clears it.
   * For the tachograph, `doneOn` is the date of the inspection that was just done.
   */
  async setExpiry(vehicleId: string, kind: DocumentKind, date: string | null, doneOn?: string): Promise<Vehicle> {
    const vehicle = this.byId(vehicleId);
    if (!vehicle) throw new Error('This vehicle no longer exists.');
    if (!tracksDocuments(vehicle)) throw new Error('Documents are not tracked for subcontractor vehicles.');
    if (vehicle.type === 'trailer' && TRUCK_ONLY_DOCUMENTS.includes(kind)) throw new Error('Trailers don\'t have this document.');
    if (date !== null && !isIsoDate(date)) throw new Error('Enter a valid date.');
    const changed: Vehicle = { ...vehicle, [EXPIRY_FIELDS[kind]]: date };
    if (kind === 'tachograph' && doneOn !== undefined) {
      if (!isIsoDate(doneOn)) throw new Error('Enter when the tachograph inspection was done.');
      changed.tachographDate = doneOn;
    }
    checkTachograph(changed);
    return this.replace(changed);
  }

  /**
   * Deletes a vehicle. The database also deletes its repairs, uncouples its trailer, and clears it
   * from drivers, loads and invoices (invoices keep the plate); here only the trailer coupling is mirrored.
   */
  async remove(id: string): Promise<void> {
    await this.delete(id);
    this._items.update((list) => list.map((v) => (v.tractorId === id ? { ...v, tractorId: null } : v)));
  }

  /** Moves the odometer up when a newer, higher reading is logged (never down). */
  async recordOdometer(vehicleId: string, km: number | null): Promise<void> {
    if (km === null) return;
    await this.patchWhere(
      (v) => v.id === vehicleId && v.type === 'tractor' && (v.odometerKm ?? -1) < km,
      (v) => ({ ...v, odometerKm: km }),
    );
  }

  /** A tractor pulls one trailer: coupling a trailer uncouples whatever trailer it had before. */
  private async uncoupleOthers(vehicle: Vehicle): Promise<void> {
    if (vehicle.type !== 'trailer' || !vehicle.tractorId) return;
    await this.patchWhere(
      (v) => v.id !== vehicle.id && v.type === 'trailer' && v.tractorId === vehicle.tractorId,
      (v) => ({ ...v, tractorId: null }),
    );
  }
}

function normalize(input: VehicleInput): VehicleInput {
  const isTrailer = input.type === 'trailer';
  return {
    ...input,
    plate: normalizePlate(input.plate),
    vin: input.vin.trim().toUpperCase(),
    make: input.make.trim(),
    model: input.model.trim(),
    color: input.color.trim(),
    subcontractor: input.ownership === 'subcontractor' ? input.subcontractor.trim() : '',
    odometerKm: isTrailer ? null : input.odometerKm,
    trailerKind: isTrailer ? input.trailerKind : null,
    tractorId: isTrailer ? input.tractorId : null,
    registrationExpiry: input.registrationExpiry || null,
    extinguisherExpiry: input.extinguisherExpiry || null,
    // Trucks only: trailers have no CMR insurance, transport license or tachograph.
    cmrExpiry: isTrailer ? null : input.cmrExpiry || null,
    licenseKind: isTrailer ? null : input.licenseKind || null,
    licenseExpiry: isTrailer ? null : input.licenseExpiry || null,
    tachographDate: isTrailer ? null : input.tachographDate || null,
    tachographExpiry: isTrailer ? null : input.tachographExpiry || null,
    // Documents are only tracked for our own vehicles.
    ...(input.ownership === 'subcontractor' ? NO_DOCUMENTS : {}),
  };
}

function isIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

/** The next tachograph inspection comes after the last one (the database checks this too). */
function checkTachograph(v: Pick<Vehicle, 'tachographDate' | 'tachographExpiry'>): void {
  if (v.tachographDate && v.tachographExpiry && v.tachographExpiry <= v.tachographDate) {
    throw new Error('The next tachograph inspection must be after the last one.');
  }
}

@Injectable({ providedIn: 'root' })
export class RepairsStore extends DataTable<Repair> {
  protected readonly table = 'repairs';
  private readonly vehicles = inject(VehiclesStore);
  protected readonly label = 'repair log';
  protected seed(): Repair[] {
    return seedRepairs();
  }

  /** Newest first. */
  forVehicle(vehicleId: string): Repair[] {
    return this.items()
      .filter((r) => r.vehicleId === vehicleId)
      .sort((a, b) => b.date.localeCompare(a.date));
  }

  async create(input: RepairInput): Promise<Repair> {
    this.check(input);
    const repair = await this.insert({ ...normalizeRepair(input), id: newId() });
    await this.vehicles.recordOdometer(repair.vehicleId, repair.odometerKm);
    return repair;
  }

  async update(id: string, input: RepairInput): Promise<Repair> {
    this.check(input);
    const repair = await this.replace({ ...normalizeRepair(input), id });
    await this.vehicles.recordOdometer(repair.vehicleId, repair.odometerKm);
    return repair;
  }

  private check(input: RepairInput): void {
    const vehicle = this.vehicles.byId(input.vehicleId);
    if (vehicle && !tracksRepairs(vehicle)) {
      throw new Error('Repairs are not tracked for subcontractor vehicles.');
    }
    if (input.kind === 'oil' && input.odometerKm === null) {
      throw new Error('An oil change needs the odometer reading.');
    }
  }

  remove(id: string): Promise<void> {
    return this.delete(id);
  }
}

function normalizeRepair(input: RepairInput): RepairInput {
  return { ...input, description: input.description.trim(), workshop: input.workshop.trim() };
}
