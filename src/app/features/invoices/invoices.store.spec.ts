import { TestBed } from '@angular/core/testing';
import { provideMemoryBackend } from '../../shared/data-table';
import { SEED_CLIENTS } from '../clients/clients.seed';
import { seedLoads, seedRoadEvents } from '../loads/loads.seed';
import { seedVehicles } from '../vehicles/vehicles.seed';
import { VehiclesStore } from '../vehicles/vehicles.store';
import { InvoiceInput, addDays, dueDate, invoiceTotals, loadDetails } from './invoice.model';
import { InvoicesStore } from './invoices.store';
import { seedInvoices } from './invoices.seed';

const input = (over: Partial<InvoiceInput> = {}): InvoiceInput => ({
  number: ' 2026-0200 ',
  clientId: 'c-01',
  issueDate: '2026-12-23',
  paymentDays: 30,
  tractorId: 'v-t01',
  tractorPlate: '',
  trailerId: 'v-r01',
  trailerPlate: '',
  loadId: null,
  loadingPlace: ' Skopje, MK ',
  loadingDate: '2026-12-20',
  unloadingPlace: 'Munich, DE',
  unloadingDate: '',
  cargo: ' Pallets ',
  weightKg: 10_000,
  amountEur: 1_000,
  vatPercent: 18,
  description: '  Extra stop in Graz.  ',
  ...over,
});

describe('invoice rules', () => {
  it('adds calendar days across month ends, leap days and daylight-saving changes', () => {
    expect(addDays('2026-12-23', 30)).toBe('2027-01-22');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-03-28', 3)).toBe('2026-03-31'); // clocks go forward on 29 March
    expect(addDays('2026-10-24', 7)).toBe('2026-10-31');
    expect(addDays('2026-12-23', 0)).toBe('2026-12-23');
  });

  it('works out the planned payment date only from a valid date and whole days', () => {
    expect(dueDate('2026-12-23', 3)).toBe('2026-12-26');
    expect(dueDate('2026-12-23', null)).toBeNull();
    expect(dueDate('', 30)).toBeNull();
    expect(dueDate('2026-12-23', -1)).toBeNull();
    expect(dueDate('2026-12-23', 2.5)).toBeNull();
  });

  it('rounds VAT and the total to the cent', () => {
    expect(invoiceTotals(1000, 18)).toEqual({ net: 1000, vat: 180, total: 1180 });
    expect(invoiceTotals(333.33, 5)).toEqual({ net: 333.33, vat: 16.67, total: 350 });
    expect(invoiceTotals(1950, 0)).toEqual({ net: 1950, vat: 0, total: 1950 });
    expect(invoiceTotals(null, 18)).toEqual({ net: 0, vat: 0, total: 0 });
  });

  it('copies a finished load: first loading, last unloading, and the real departure and unloading dates', () => {
    const now = Date.parse('2026-12-23T12:00:00');
    const load = seedLoads(now).find((l) => l.id === 'l-0401')!;
    const events = seedRoadEvents(now).filter((e) => e.loadId === load.id);
    const details = loadDetails(load, events);
    expect(details.loadingPlace).toBe('Skopje, MK');
    expect(details.unloadingPlace).toBe('Linz, AT');
    expect(details.cargo).toBe('Aluminium sheets');
    expect(details.weightKg).toBe(22_000);
    expect(details.loadingDate! <= details.unloadingDate!).toBe(true);
    const unloadedAt = new Date(events.find((e) => e.kind === 'unloaded')!.at);
    expect(details.unloadingDate).toBe(
      `${unloadedAt.getFullYear()}-${String(unloadedAt.getMonth() + 1).padStart(2, '0')}-${String(unloadedAt.getDate()).padStart(2, '0')}`,
    );
  });

  it('seed invoices point at real clients, loads and vehicles, with unique numbers and correct payment dates', () => {
    const now = Date.now();
    const invoices = seedInvoices(now);
    const clients = new Set(SEED_CLIENTS.map((c) => c.id));
    const loads = new Set(seedLoads(now).map((l) => l.id));
    const vehicles = new Map(seedVehicles().map((v) => [v.id, v.plate]));
    expect(new Set(invoices.map((i) => i.number)).size).toBe(invoices.length);
    for (const i of invoices) {
      expect(clients.has(i.clientId), i.number).toBe(true);
      if (i.loadId) expect(loads.has(i.loadId), i.number).toBe(true);
      if (i.tractorId) expect(vehicles.get(i.tractorId), i.number).toBe(i.tractorPlate);
      if (i.trailerId) expect(vehicles.get(i.trailerId), i.number).toBe(i.trailerPlate);
      expect(i.tractorPlate, i.number).not.toBe('');
      expect(i.dueDate, i.number).toBe(addDays(i.issueDate, i.paymentDays));
    }
  });
});

describe('InvoicesStore', () => {
  let store: InvoicesStore;

  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [provideMemoryBackend()] });
    store = TestBed.inject(InvoicesStore);
    await Promise.all([store.load(), TestBed.inject(VehiclesStore).load()]);
  });

  it('creates an invoice with the payment date, the plates from the vehicle list, and tidy text', async () => {
    const saved = await store.create(input());
    expect(saved.number).toBe('2026-0200');
    expect(saved.dueDate).toBe('2027-01-22');
    expect(saved.tractorPlate).toBe('SK 4821 AB');
    expect(saved.trailerPlate).toBe('SK 1452 AF');
    expect(saved.loadingPlace).toBe('Skopje, MK');
    expect(saved.unloadingDate).toBeNull();
    expect(saved.cargo).toBe('Pallets');
    expect(saved.description).toBe('Extra stop in Graz.');
    expect(store.byId(saved.id)).toEqual(saved);
  });

  it('accepts a temporary truck and trailer typed by hand, normalizing the plates', async () => {
    const saved = await store.create(input({ tractorId: null, tractorPlate: 'sk1234ab', trailerId: null, trailerPlate: ' sk 99 xy ' }));
    expect(saved.tractorId).toBeNull();
    expect(saved.tractorPlate).toBe('SK 1234 AB');
    expect(saved.trailerPlate).toBe('SK 99 XY');
  });

  it('needs a truck: from the list or a typed plate', async () => {
    await expect(store.create(input({ tractorId: null, tractorPlate: '  ' }))).rejects.toThrow('truck');
  });

  it('refuses a duplicate invoice number, ignoring case and spaces around it', async () => {
    await store.create(input({ number: 'INV-7' }));
    await expect(store.create(input({ number: ' inv-7 ' }))).rejects.toThrow('already exists');
  });

  it('keeps its own number when edited, and recalculates the payment date', async () => {
    const saved = await store.create(input());
    const updated = await store.update(saved.id, input({ paymentDays: 3 }));
    expect(updated.number).toBe('2026-0200');
    expect(updated.dueDate).toBe('2026-12-26');
    expect(updated.createdAt).toBe(saved.createdAt);
  });

  it('only allows 0%, 5% or 18% VAT', async () => {
    await expect(store.create(input({ vatPercent: 20 as never }))).rejects.toThrow('VAT');
    await expect(store.create(input({ number: 'V5', vatPercent: 5 }))).resolves.toBeTruthy();
  });

  it('needs the loading and unloading place, and a non-negative amount', async () => {
    await expect(store.create(input({ loadingPlace: ' ' }))).rejects.toThrow('loading');
    await expect(store.create(input({ amountEur: -1 }))).rejects.toThrow('amount');
  });

  it('lists newest first and finds the invoices of a load', async () => {
    const dates = store.invoices().map((i) => i.issueDate);
    expect(dates).toEqual([...dates].sort().reverse());
    const seeded = store.invoices().find((i) => i.loadId)!;
    expect(store.forLoad(seeded.loadId).map((i) => i.id)).toContain(seeded.id);
    expect(store.forLoad(seeded.loadId, seeded.id).map((i) => i.id)).not.toContain(seeded.id);
  });

  it('deletes an invoice', async () => {
    const saved = await store.create(input());
    await store.remove(saved.id);
    expect(store.byId(saved.id)).toBeUndefined();
  });
});
