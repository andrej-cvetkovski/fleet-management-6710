import { TestBed } from '@angular/core/testing';
import { provideMemoryBackend } from '../../shared/data-table';
import { SEED_CLIENTS } from '../clients/clients.seed';
import { seedDrivers } from '../drivers/drivers.seed';
import { seedVehicles } from '../vehicles/vehicles.seed';
import { LoadInput, UPDATE_DUE_MIN, applyEvent, updateState } from './load.model';
import { LoadsStore } from './loads.store';
import { seedLoads, seedRoadEvents } from './loads.seed';

const place = (city: string, country: string) => ({ city, country, region: '', lat: 42, lng: 21 });

const input = (over: Partial<LoadInput> = {}): LoadInput => ({
  reference: ' l-26-0999 ',
  clientId: 'c-01',
  tractorId: 'v-t09',
  trailerId: 'v-r09',
  driverId: 'd-12',
  cargo: ' Pallets ',
  weightKg: 10_000,
  priceEur: 1_000,
  stops: [
    { kind: 'loading', place: place('Skopje', 'MK'), address: '', plannedAt: null },
    { kind: 'unloading', place: place('Graz', 'AT'), address: ' Gate 4 ', plannedAt: '' },
  ],
  notes: '',
  ...over,
});

describe('loads seed data', () => {
  const now = Date.now();
  const loads = seedLoads(now);
  const events = seedRoadEvents(now);

  it('points at real clients, drivers and vehicles, with unique references', () => {
    const clients = new Set(SEED_CLIENTS.map((c) => c.id));
    const drivers = new Set(seedDrivers().map((d) => d.id));
    const vehicles = new Set(seedVehicles().map((v) => v.id));
    expect(new Set(loads.map((l) => l.reference)).size).toBe(loads.length);
    for (const l of loads) {
      expect(clients.has(l.clientId), l.reference).toBe(true);
      if (l.driverId) expect(drivers.has(l.driverId), l.reference).toBe(true);
      expect(vehicles.has(l.tractorId!) && vehicles.has(l.trailerId!), l.reference).toBe(true);
    }
  });

  it("each load's phase follows from its updates, which are in time order and not in the future", () => {
    for (const l of loads) {
      const own = events.filter((e) => e.loadId === l.id);
      expect([...own].sort((a, b) => a.at.localeCompare(b.at))).toEqual(own);
      expect(own.every((e) => Date.parse(e.at) <= now)).toBe(true);
      expect(own.reduce((phase, e) => applyEvent(phase, e.kind), 'planned' as typeof l.phase), l.reference).toBe(l.phase);
    }
  });

  it('no driver is on two active loads', () => {
    const active = loads.filter((l) => ['driving', 'resting', 'at_border'].includes(l.phase) && l.driverId);
    expect(new Set(active.map((l) => l.driverId)).size).toBe(active.length);
  });

  it('gives the demo a mix of reminders', () => {
    const states = loads.map((l) => updateState(l, now));
    expect(states).toContain('fresh');
    expect(states).toContain('due');
    expect(states).toContain('overdue');
  });
});

describe('LoadsStore', () => {
  let store: LoadsStore;

  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [provideMemoryBackend()] });
    store = TestBed.inject(LoadsStore);
    await store.load();
  });

  it('loads the loads and their updates, active ones first', () => {
    expect(store.items().length).toBeGreaterThan(10);
    expect(store.events.items().length).toBeGreaterThan(50);
    const phases = store.loads().map((l) => l.phase);
    expect(['driving', 'resting', 'at_border']).toContain(phases[0]);
    expect(phases.at(-1)).not.toBe('planned');
  });

  it('works out the driving time of the sample drivers', () => {
    const now = Date.now();
    const marko = store.drivingTime('d-01', now);
    expect(marko.driving).toBe(true);
    expect(marko.next.kind).toBe('break');
    expect(Math.round(marko.next.inMin)).toBe(30);

    const igor = store.drivingTime('d-04', now);
    expect(igor.driving).toBe(false);
    expect(Math.round(igor.breakStillNeededMin)).toBe(25);

    const aleksandar = store.drivingTime('d-06', now);
    expect(aleksandar.next.kind).toBe('daily_rest');
    expect(Math.round(aleksandar.next.inMin)).toBe(15);
  });

  it('estimates the arrival of loads on the road, for our own drivers only', () => {
    const now = Date.now();
    // Budapest to Munich: more driving than the 30 minutes left before the break, so it stops on the way.
    const munich = store.arrival(store.byId('l-0412')!, now)!;
    expect(munich.drivingMin).toBeGreaterThan(9 * 60);
    expect(munich.drivingMin).toBeLessThan(11 * 60);
    expect(munich.breaks).toBeGreaterThan(0);
    expect(munich.dailyRests).toBe(1);
    // Driving on without a new position keeps the arrival where it was.
    const later = store.arrival(store.byId('l-0412')!, now + 10 * 60_000)!;
    expect(Math.abs(later.arrival - munich.arrival)).toBeLessThan(60_000);

    expect(store.arrival(store.byId('l-0412')!, now + 5 * 60 * 60_000)).toBeNull(); // no update for 5 hours
    expect(store.arrival(store.byId('l-0420')!, now)).toBeNull(); // subcontractor's driver
    expect(store.arrival(store.byId('l-0416')!, now)).toBeNull(); // planned
    expect(store.arrival(store.byId('l-0401')!, now)).toBeNull(); // unloaded
  });

  it('creates a planned load and tidies the input', async () => {
    const load = await store.create(input());
    expect(load.reference).toBe('L-26-0999');
    expect(load.cargo).toBe('Pallets');
    expect(load.phase).toBe('planned');
    expect(load.stops[1]).toMatchObject({ address: 'Gate 4', plannedAt: null });
  });

  it('refuses a reference that already exists, and a route without an unloading place', async () => {
    await expect(store.create(input({ reference: 'l-26-0412' }))).rejects.toThrow('already exists');
    await expect(store.create(input({ stops: [input().stops[0]] }))).rejects.toThrow('loading and one unloading');
  });

  it('editing a load never changes its phase', async () => {
    const before = store.byId('l-0412')!;
    const after = await store.update('l-0412', { ...before, cargo: 'Sofas' });
    expect(after.cargo).toBe('Sofas');
    expect(after.phase).toBe(before.phase);
  });

  it('records updates and moves the load through its phases', async () => {
    const load = await store.create(input());
    const now = Date.now();
    await store.recordEvent(load.id, { kind: 'departed', at: new Date(now - 60_000).toISOString(), place: place('Skopje', 'MK'), note: '' }, now);
    expect(store.byId(load.id)?.phase).toBe('driving');
    await store.recordEvent(load.id, { kind: 'break', at: new Date(now).toISOString(), place: null, note: ' coffee ' }, now);
    expect(store.byId(load.id)?.phase).toBe('resting');
    expect(store.events.forLoad(load.id).map((e) => e.note)).toEqual(['', 'coffee']);
    expect(updateState(store.byId(load.id)!, now + UPDATE_DUE_MIN * 60_000)).toBe('due');
  });

  it('refuses updates that are impossible, out of order, in the future or missing the place', async () => {
    const load = await store.create(input());
    const now = Date.now();
    const iso = (offsetMin: number) => new Date(now + offsetMin * 60_000).toISOString();
    await expect(store.recordEvent(load.id, { kind: 'unloaded', at: iso(0), place: null, note: '' }, now)).rejects.toThrow('not possible');
    await expect(store.recordEvent(load.id, { kind: 'departed', at: iso(30), place: null, note: '' }, now)).rejects.toThrow('future');

    await store.recordEvent(load.id, { kind: 'departed', at: iso(-10), place: null, note: '' }, now);
    await expect(store.recordEvent(load.id, { kind: 'break', at: iso(-20), place: null, note: '' }, now)).rejects.toThrow('before the previous');
    await expect(store.recordEvent(load.id, { kind: 'position', at: iso(0), place: null, note: '' }, now)).rejects.toThrow('needs the place');
  });

  describe('correcting updates', () => {
    const now = Date.now();
    const iso = (offsetMin: number) => new Date(now + offsetMin * 60_000).toISOString();
    let id: string;

    beforeEach(async () => {
      id = (await store.create(input())).id;
      await store.recordEvent(id, { kind: 'departed', at: iso(-120), place: place('Skopje', 'MK'), note: '' }, now);
      await store.recordEvent(id, { kind: 'position', at: iso(-60), place: place('Nis', 'RS'), note: '' }, now);
      await store.recordEvent(id, { kind: 'break', at: iso(-30), place: null, note: '' }, now);
    });

    it('changes the time, place and note, and the driving time follows', async () => {
      const [, position, pause] = store.events.forLoad(id);
      await store.correctEvent(position.id, { at: iso(-50), place: place('Leskovac', 'RS'), note: ' wrong city ' }, now);
      expect(store.events.byId(position.id)).toMatchObject({ kind: 'position', at: iso(-50), note: 'wrong city', place: { city: 'Leskovac' } });
      expect(store.byId(id)?.lastEventAt).toBe(iso(-30)); // not the latest update

      expect(store.drivingTime('d-12', now).continuousMin).toBeCloseTo(90);
      await store.correctEvent(pause.id, { at: iso(-20), place: null, note: '' }, now);
      expect(store.byId(id)).toMatchObject({ phase: 'resting', lastEventAt: iso(-20) });
      expect(store.drivingTime('d-12', now).continuousMin).toBeCloseTo(100);
    });

    it('keeps the updates in order, not in the future and with the place they need', async () => {
      const [, position, pause] = store.events.forLoad(id);
      const at = place('Nis', 'RS');
      await expect(store.correctEvent(position.id, { at: iso(-121), place: at, note: '' }, now)).rejects.toThrow('before the previous');
      await expect(store.correctEvent(position.id, { at: iso(-29), place: at, note: '' }, now)).rejects.toThrow('after the next');
      await expect(store.correctEvent(pause.id, { at: iso(30), place: null, note: '' }, now)).rejects.toThrow('future');
      await expect(store.correctEvent(position.id, { at: iso(-60), place: null, note: '' }, now)).rejects.toThrow('needs the place');
    });

    it('undoes the latest update only, back to a planned load that can be deleted', async () => {
      const [departed, position, pause] = store.events.forLoad(id);
      await expect(store.undoLastEvent(id, position.id)).rejects.toThrow('Only the latest');
      await store.undoLastEvent(id, pause.id);
      expect(store.byId(id)).toMatchObject({ phase: 'driving', lastEventAt: iso(-60) });
      await store.undoLastEvent(id, position.id);
      await store.undoLastEvent(id, departed.id);
      expect(store.byId(id)).toMatchObject({ phase: 'planned', lastEventAt: null });
      await store.remove(id);
      expect(store.byId(id)).toBeUndefined();
    });
  });

  it('deletes planned and cancelled loads, with their updates', async () => {
    const planned = await store.create(input());
    await store.remove(planned.id);
    expect(store.byId(planned.id)).toBeUndefined();

    const cancelled = await store.create(input());
    await store.recordEvent(cancelled.id, { kind: 'cancelled', at: new Date().toISOString(), place: null, note: '' });
    await store.remove(cancelled.id);
    expect(store.byId(cancelled.id)).toBeUndefined();
    expect(store.events.forLoad(cancelled.id)).toEqual([]);
  });

  it('deletes loads that were on the road, and their driving no longer counts', async () => {
    const now = Date.now();
    expect(store.drivingTime('d-01', now).hasData).toBe(true);
    await store.remove('l-0412'); // on the road
    await store.remove('l-0401'); // unloaded
    expect(store.byId('l-0412')).toBeUndefined();
    expect(store.events.forLoad('l-0412')).toEqual([]);
    expect(store.drivingTime('d-01', now).hasData).toBe(false);
  });

  it("finds a driver's or truck's current load", () => {
    expect(store.currentFor('driverId', 'd-01')?.reference).toBe('L-26-0412');
    expect(store.currentFor('tractorId', 'v-t05')?.reference).toBe('L-26-0416');
    expect(store.currentFor('driverId', 'd-01', 'l-0412')).toBeUndefined();
    expect(store.currentFor('driverId', 'd-13')).toBeUndefined();
  });
});
