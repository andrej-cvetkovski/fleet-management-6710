import { Injectable, computed, inject } from '@angular/core';
import { LocalTable, newId } from '../../shared/local-table';
import { Repair, RepairInput, Vehicle, VehicleInput, normalizePlate, tracksRepairs } from './vehicle.model';
import { seedRepairs, seedVehicles } from './vehicles.seed';

@Injectable({ providedIn: 'root' })
export class VehiclesStore extends LocalTable<Vehicle> {
  // Bump the version when the seed changes, so browsers pick up the new sample data.
  protected readonly storageKey = 'fm.vehicles.v2';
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
    const vehicle = await this.insert({ ...normalize(input), id: newId(), createdAt: new Date().toISOString() });
    this.uncoupleOthers(vehicle);
    return vehicle;
  }

  async update(id: string, input: VehicleInput): Promise<Vehicle> {
    const existing = this.byId(id);
    if (!existing) throw new Error('This vehicle no longer exists.');
    const duplicate = this.findDuplicate(input, id);
    if (duplicate) throw new Error(duplicate);
    const vehicle = await this.replace({ ...existing, ...normalize(input) });
    this.uncoupleOthers(vehicle);
    // A tractor that became a trailer can no longer pull one.
    if (vehicle.type === 'trailer') {
      this.patchWhere((v) => v.tractorId === vehicle.id, (v) => ({ ...v, tractorId: null }));
    }
    return vehicle;
  }

  /** Moves the odometer up when a newer, higher reading is logged (never down). */
  recordOdometer(vehicleId: string, km: number | null): void {
    if (km === null) return;
    this.patchWhere(
      (v) => v.id === vehicleId && v.type === 'tractor' && (v.odometerKm ?? -1) < km,
      (v) => ({ ...v, odometerKm: km }),
    );
  }

  /** A tractor pulls one trailer: coupling a trailer uncouples whatever trailer it had before. */
  private uncoupleOthers(vehicle: Vehicle): void {
    if (vehicle.type !== 'trailer' || !vehicle.tractorId) return;
    this.patchWhere(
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
    cmrExpiry: input.cmrExpiry || null,
    extinguisherExpiry: input.extinguisherExpiry || null,
  };
}

@Injectable({ providedIn: 'root' })
export class RepairsStore extends LocalTable<Repair> {
  // Bump the version when the seed changes, so browsers pick up the new sample data.
  protected readonly storageKey = 'fm.repairs.v3';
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
    this.vehicles.recordOdometer(repair.vehicleId, repair.odometerKm);
    return repair;
  }

  async update(id: string, input: RepairInput): Promise<Repair> {
    this.check(input);
    const repair = await this.replace({ ...normalizeRepair(input), id });
    this.vehicles.recordOdometer(repair.vehicleId, repair.odometerKm);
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
