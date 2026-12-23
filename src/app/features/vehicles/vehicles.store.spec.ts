import { TestBed } from '@angular/core/testing';
import { MemoryBackend, TABLE_BACKEND, provideMemoryBackend } from '../../shared/data-table';
import { VehicleInput, Vehicle, normalizePlate, vehicleDocuments, worstDocument } from './vehicle.model';
import { RepairsStore, VehiclesStore } from './vehicles.store';
import { seedVehicles } from './vehicles.seed';

const blankTrailer: VehicleInput = {
  type: 'trailer',
  ownership: 'own',
  subcontractor: 'should be dropped',
  plate: ' sk  9999 zz ',
  vin: 'wsm00000009999999',
  year: 2022,
  make: 'Krone',
  model: 'Profi Liner',
  color: '',
  odometerKm: 12_000,
  trailerKind: 'mega',
  tractorId: 'v-t01',
  registrationExpiry: '',
  cmrExpiry: '2030-01-01',
  extinguisherExpiry: '2030-01-01',
  // Truck-only documents: dropped for a trailer.
  licenseKind: 'international',
  licenseExpiry: '2030-01-01',
  tachographDate: '2026-01-01',
  tachographExpiry: '2028-01-01',
};

/** Like the database's unique index: a tractor pulls at most one trailer, checked on every write. */
class OneTrailerPerTractor extends MemoryBackend {
  override async insert<T extends { id: string }>(table: string, row: T): Promise<T> {
    this.check(table, row);
    return super.insert(table, row);
  }
  override async update<T extends { id: string }>(table: string, row: T): Promise<T> {
    this.check(table, row);
    return super.update(table, row);
  }
  private check(table: string, row: { id: string }): void {
    const tractorId = (row as Partial<Vehicle>).tractorId;
    const clash = tractorId && (this.rows(table) as Vehicle[]).some((v) => v.id !== row.id && v.tractorId === tractorId);
    if (clash) throw new Error('duplicate key value violates unique constraint "vehicles_one_trailer_per_tractor"');
  }
}

describe('VehiclesStore', () => {
  let store: VehiclesStore;

  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [provideMemoryBackend()] });
    store = TestBed.inject(VehiclesStore);
    await store.load();
  });

  it('seed data is consistent: unique plates and VINs, trailers coupled to real tractors, one trailer per tractor', () => {
    const vehicles = seedVehicles();
    expect(new Set(vehicles.map((v) => v.plate)).size).toBe(vehicles.length);
    expect(new Set(vehicles.map((v) => v.vin)).size).toBe(vehicles.length);
    const coupled = vehicles.filter((v) => v.tractorId);
    for (const t of coupled) {
      expect(vehicles.find((v) => v.id === t.tractorId)?.type, t.plate).toBe('tractor');
    }
    expect(new Set(coupled.map((v) => v.tractorId)).size).toBe(coupled.length);
  });

  it('lists tractors before trailers', () => {
    const types = store.vehicles().map((v) => v.type);
    expect(types.indexOf('trailer')).toBeGreaterThan(types.lastIndexOf('tractor'));
  });

  it('normalizes a new trailer and drops tractor-only fields', async () => {
    const v = await store.create(blankTrailer);
    expect(v.plate).toBe('SK 9999 ZZ');
    expect(v.vin).toBe('WSM00000009999999');
    expect(v.odometerKm).toBeNull();
    expect(v.subcontractor).toBe('');
    expect(v.registrationExpiry).toBeNull();
    expect(v.extinguisherExpiry).toBe('2030-01-01');
    expect([v.cmrExpiry, v.licenseKind, v.licenseExpiry, v.tachographDate, v.tachographExpiry]).toEqual([null, null, null, null, null]);
  });

  it('lists five documents for a truck and two for a trailer', () => {
    const truck = vehicleDocuments(store.byId('v-t01')!).map((d) => d.kind);
    const trailer = vehicleDocuments(store.byId('v-r01')!).map((d) => d.kind);
    expect(truck).toEqual(['registration', 'cmr', 'license', 'tachograph', 'extinguisher']);
    expect(trailer).toEqual(['registration', 'extinguisher']);
    expect(vehicleDocuments(store.byId('v-t01')!).find((d) => d.kind === 'license')?.label).toBe('International license');
  });

  it('renews the tachograph with the date it was done, and keeps the next one after it', async () => {
    const saved = await store.setExpiry('v-t01', 'tachograph', '2028-12-20', '2026-12-20');
    expect([saved.tachographDate, saved.tachographExpiry]).toEqual(['2026-12-20', '2028-12-20']);
    await expect(store.setExpiry('v-t01', 'tachograph', '2026-12-01', '2026-12-20')).rejects.toThrow('after the last one');
  });

  it('tracks no documents for subcontractor vehicles, and drops their dates on save', async () => {
    expect(vehicleDocuments(store.byId('v-t12')!)).toEqual([]);
    expect(worstDocument(store.byId('v-t12')!)).toBeUndefined();
    const v = await store.create({ ...blankTrailer, plate: 'SK 1 SUB', vin: '', tractorId: null, ownership: 'subcontractor', subcontractor: 'Hired DOO', registrationExpiry: '2030-01-01' });
    expect([v.registrationExpiry, v.extinguisherExpiry]).toEqual([null, null]);
    await expect(store.setExpiry(v.id, 'registration', '2030-01-01')).rejects.toThrow('subcontractor');
  });

  it("refuses truck-only documents on a trailer", async () => {
    await expect(store.setExpiry('v-r01', 'cmr', '2030-01-01')).rejects.toThrow("Trailers don't");
  });

  it('uncouples the previous trailer when another trailer is coupled to the same tractor', async () => {
    expect(store.trailerOf('v-t01')?.id).toBe('v-r01');
    const v = await store.create(blankTrailer);
    expect(store.trailerOf('v-t01')?.id).toBe(v.id);
    expect(store.byId('v-r01')?.tractorId).toBeNull();
  });

  it('frees the tractor before saving the new coupling, as the database requires', async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: TABLE_BACKEND, useValue: new OneTrailerPerTractor() }] });
    const strict = TestBed.inject(VehiclesStore);
    await strict.load();
    const created = await strict.create(blankTrailer);
    expect(strict.trailerOf('v-t01')?.id).toBe(created.id);
    // Moving the original trailer back must work the same way when editing.
    const r01 = strict.byId('v-r01')!;
    await strict.update(r01.id, { ...r01, tractorId: 'v-t01' });
    expect(strict.trailerOf('v-t01')?.id).toBe('v-r01');
    expect(strict.byId(created.id)?.tractorId).toBeNull();
  });

  it('renews one document without touching the others', async () => {
    const before = store.byId('v-t02')!;
    const saved = await store.setExpiry('v-t02', 'cmr', '2027-12-31');
    expect(saved.cmrExpiry).toBe('2027-12-31');
    expect(saved.registrationExpiry).toBe(before.registrationExpiry);
    expect(saved.extinguisherExpiry).toBe(before.extinguisherExpiry);
    expect(store.byId('v-t02')?.cmrExpiry).toBe('2027-12-31');
    await expect(store.setExpiry('v-t02', 'cmr', '31.12.2027')).rejects.toThrow('valid date');
  });

  it('deletes a tractor and uncouples its trailer', async () => {
    expect(store.trailerOf('v-t01')?.id).toBe('v-r01');
    await store.remove('v-t01');
    expect(store.byId('v-t01')).toBeUndefined();
    expect(store.byId('v-r01')?.tractorId).toBeNull();
  });

  it('refuses a plate that is already registered, however it is typed', async () => {
    await expect(store.create({ ...blankTrailer, plate: 'sk4821ab', vin: '' })).rejects.toThrow(
      'already registered',
    );
  });

  it('normalizes plates', () => {
    expect(normalizePlate('  sk   4821 ab ')).toBe('SK 4821 AB');
    expect(normalizePlate('sk4821ab')).toBe('SK 4821 AB');
    expect(normalizePlate('cb 4417kh')).toBe('CB 4417 KH');
  });

  it('picks the most urgent document', () => {
    const now = new Date(2026, 11, 17);
    const v = {
      type: 'tractor',
      ownership: 'own',
      registrationExpiry: '2027-06-01',
      cmrExpiry: '2026-12-20',
      extinguisherExpiry: '2026-12-10',
      licenseExpiry: '2028-01-01',
      tachographExpiry: '2028-01-01',
    } as Vehicle;
    expect(worstDocument(v, now)?.kind).toBe('extinguisher');
    expect(worstDocument({ ...v, extinguisherExpiry: null }, now)?.kind).toBe('cmr');
    expect(worstDocument({ ...v, extinguisherExpiry: null, cmrExpiry: '2027-03-01' }, now)?.status).toBe('missing');
  });
});

describe('RepairsStore', () => {
  let store: RepairsStore;
  let vehicles: VehiclesStore;

  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [provideMemoryBackend()] });
    store = TestBed.inject(RepairsStore);
    vehicles = TestBed.inject(VehiclesStore);
    await Promise.all([store.load(), vehicles.load()]);
  });

  it('lists a vehicle’s repairs newest first', () => {
    const dates = store.forVehicle('v-r01').map((r) => r.date);
    expect(dates.length).toBeGreaterThan(1);
    expect(dates).toEqual([...dates].sort().reverse());
  });

  it('seed data has no repairs on subcontractor vehicles', () => {
    for (const r of store.items()) {
      expect(vehicles.byId(r.vehicleId)?.ownership, r.id).toBe('own');
    }
  });

  it('adds, edits and deletes a repair', async () => {
    const before = store.forVehicle('v-t03').length;
    const r = await store.create({ vehicleId: 'v-t03', kind: 'repair', date: '2026-12-01', description: '  New wipers ', odometerKm: null, workshop: ' Shop ' });
    expect(r.description).toBe('New wipers');
    expect(store.forVehicle('v-t03').length).toBe(before + 1);

    await store.update(r.id, { ...r, description: 'New wipers and washer pump' });
    expect(store.byId(r.id)?.description).toBe('New wipers and washer pump');

    await store.remove(r.id);
    expect(store.forVehicle('v-t03').length).toBe(before);
  });

  it('refuses repairs on subcontractor vehicles', async () => {
    await expect(
      store.create({ vehicleId: 'v-t12', kind: 'oil', date: '2026-12-01', description: 'Oil change', odometerKm: 420_000, workshop: '' }),
    ).rejects.toThrow('subcontractor');
  });

  it('refuses an oil change without an odometer reading', async () => {
    await expect(
      store.create({ vehicleId: 'v-t03', kind: 'oil', date: '2026-12-01', description: 'Oil change', odometerKm: null, workshop: '' }),
    ).rejects.toThrow('odometer');
  });

  it('moves the tractor odometer up to a newer reading, never down', async () => {
    const start = vehicles.byId('v-t03')!.odometerKm!;
    await store.create({ vehicleId: 'v-t03', kind: 'oil', date: '2026-12-15', description: 'Oil change', odometerKm: start + 1_000, workshop: '' });
    expect(vehicles.byId('v-t03')!.odometerKm).toBe(start + 1_000);
    await store.create({ vehicleId: 'v-t03', kind: 'repair', date: '2024-01-01', description: 'Old entry', odometerKm: 10_000, workshop: '' });
    expect(vehicles.byId('v-t03')!.odometerKm).toBe(start + 1_000);
  });
});
