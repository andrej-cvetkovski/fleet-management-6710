import { seedLoads, seedRoadEvents } from '../loads/loads.seed';
import { seedVehicles } from '../vehicles/vehicles.seed';
import { isoInDays } from '../../shared/expiry';
import { Invoice, VatRate, addDays, loadDetails } from './invoice.model';

/**
 * Made-up invoices for some of the finished sample loads, plus one entered by hand with a
 * temporary (hired) truck. Dates follow the loads, so they are relative to "now" as well.
 */
export function seedInvoices(now = Date.now()): Invoice[] {
  const loads = seedLoads(now);
  const events = seedRoadEvents(now);
  const vehicles = seedVehicles();
  const plate = (id: string | null) => vehicles.find((v) => v.id === id)?.plate ?? '';

  const fromLoad = (id: string, number: string, loadId: string, paymentDays: number, vatPercent: VatRate, description = ''): Invoice => {
    const load = loads.find((l) => l.id === loadId)!;
    const details = loadDetails(load, events.filter((e) => e.loadId === loadId));
    const issueDate = details.unloadingDate!;
    return {
      id,
      number,
      clientId: load.clientId,
      issueDate,
      paymentDays,
      dueDate: addDays(issueDate, paymentDays),
      tractorId: load.tractorId,
      tractorPlate: plate(load.tractorId),
      trailerId: load.trailerId,
      trailerPlate: plate(load.trailerId),
      loadId,
      ...details,
      amountEur: load.priceEur ?? 0,
      vatPercent,
      description,
      createdAt: new Date(`${issueDate}T12:00:00`).toISOString(),
    };
  };

  const manualDate = isoInDays(-3, new Date(now));
  const shuttleDate = isoInDays(-1, new Date(now));

  return [
    fromLoad('inv-01', '2026-0141', 'l-0410', 45, 0, 'CMR no. 0410-26 attached.'),
    fromLoad('inv-02', '2026-0142', 'l-0405', 30, 0),
    fromLoad('inv-03', '2026-0143', 'l-0409', 30, 0),
    fromLoad('inv-04', '2026-0144', 'l-0402', 60, 0, 'Waiting time at unloading: 3 hours (included).'),
    fromLoad('inv-05', '2026-0145', 'l-0407', 15, 0),
    fromLoad('inv-06', '2026-0146', 'l-0401', 30, 0),
    fromLoad('inv-07', '2026-0147', 'l-0408', 30, 0),
    fromLoad('inv-08', '2026-0148', 'l-0400', 7, 0),
    {
      id: 'inv-09',
      number: '2026-0149',
      clientId: 'c-06',
      issueDate: manualDate,
      paymentDays: 3,
      dueDate: addDays(manualDate, 3),
      tractorId: null,
      tractorPlate: 'KU 7781 AE',
      trailerId: null,
      trailerPlate: 'KU 2210 AF',
      loadId: null,
      loadingPlace: 'Veles, MK',
      loadingDate: manualDate,
      unloadingPlace: 'Bitola, MK',
      unloadingDate: manualDate,
      cargo: 'Packaged food, 8 pallets',
      weightKg: 5_200,
      amountEur: 320,
      vatPercent: 18,
      description: 'Domestic transport with a hired truck.',
      createdAt: new Date(`${manualDate}T15:00:00`).toISOString(),
    },
    // Different number formats: the invoice number can be anything.
    fromLoad('inv-10', 'INV 150/26', 'l-0403', 30, 0, 'Wine, temperature-controlled (12 °C) on request.'),
    fromLoad('inv-11', '2026/151', 'l-0404', 45, 0, 'Two unloading points in Zagreb.'),
    fromLoad('inv-12', 'F-152', 'l-0406', 10, 5, 'Olive oil: reduced VAT rate.'),
    {
      id: 'inv-13',
      number: 'TR-2026-153',
      clientId: 'c-10',
      issueDate: shuttleDate,
      paymentDays: 15,
      dueDate: addDays(shuttleDate, 15),
      tractorId: null,
      tractorPlate: 'TE 5521 AC',
      trailerId: null,
      trailerPlate: '',
      loadId: null,
      loadingPlace: 'ul. Ilindenska br. 210, Tetovo, MK',
      loadingDate: shuttleDate,
      unloadingPlace: 'Skopje, MK',
      unloadingDate: shuttleDate,
      cargo: 'Fabric rolls, 6 pallets',
      weightKg: 2_800,
      amountEur: 180,
      vatPercent: 18,
      description: 'Solo truck (no trailer), hired for the day.',
      createdAt: new Date(`${shuttleDate}T17:30:00`).toISOString(),
    },
  ];
}
