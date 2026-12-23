import type { Place } from '../../core/data/places';
import { Load, LoadPhase, RoadEvent, RoadEventKind, Stop, applyEvent } from './load.model';

/**
 * Made-up loads and road updates. Clients, drivers and vehicles are the sample ones.
 *
 * Times are minutes before "now" (the moment the seed is created), so the demo always has a
 * driver close to a break, one on a break, one waiting at a border with an overdue update, and so on.
 */

const P = (city: string, country: string, lat: number, lng: number): Place => ({ city, country, region: '', lat, lng });

const PLACES = {
  skopje: P('Skopje', 'MK', 41.9965, 21.4314),
  kumanovo: P('Kumanovo', 'MK', 42.1322, 21.7144),
  bitola: P('Bitola', 'MK', 41.0314, 21.3347),
  tetovo: P('Tetovo', 'MK', 42.0069, 20.9715),
  veles: P('Veles', 'MK', 41.7156, 21.7756),
  stip: P('Štip', 'MK', 41.7458, 22.1956),
  strumica: P('Strumica', 'MK', 41.4375, 22.6431),
  kavadarci: P('Kavadarci', 'MK', 41.4331, 22.0119),
  gevgelija: P('Gevgelija', 'MK', 41.1392, 22.5025),
  nis: P('Niš', 'RS', 43.3247, 21.9033),
  belgrade: P('Belgrade', 'RS', 44.804, 20.4651),
  sid: P('Šid', 'RS', 45.1283, 19.2264),
  subotica: P('Subotica', 'RS', 46.1, 19.6667),
  dimitrovgrad: P('Dimitrovgrad', 'RS', 43.0167, 22.7833),
  szeged: P('Szeged', 'HU', 46.253, 20.1482),
  kecskemet: P('Kecskemét', 'HU', 46.9062, 19.6913),
  budapest: P('Budapest', 'HU', 47.4984, 19.0404),
  gyor: P('Győr', 'HU', 47.6833, 17.6351),
  vienna: P('Vienna', 'AT', 48.2085, 16.3721),
  linz: P('Linz', 'AT', 48.3064, 14.2861),
  munich: P('Munich', 'DE', 48.1374, 11.5755),
  cologne: P('Cologne', 'DE', 50.9333, 6.95),
  zagreb: P('Zagreb', 'HR', 45.8144, 15.978),
  ljubljana: P('Ljubljana', 'SI', 46.0511, 14.5051),
  verona: P('Verona', 'IT', 45.4386, 10.9928),
  sofia: P('Sofia', 'BG', 42.6975, 23.3241),
  timisoara: P('Timişoara', 'RO', 45.7537, 21.2257),
  thessaloniki: P('Thessaloníki', 'GR', 40.6403, 22.9439),
  rotterdam: P('Rotterdam', 'NL', 51.9225, 4.4792),
  poznan: P('Poznań', 'PL', 52.4069, 16.9299),
  prague: P('Prague', 'CZ', 50.088, 14.4208),
} as const;

type Step = [kind: RoadEventKind, minutesAgo: number, place?: Place, note?: string];

interface SeedLoad {
  id: string;
  reference: string;
  clientId: string;
  tractorId: string;
  trailerId: string;
  driverId: string | null;
  cargo: string;
  weightKg: number;
  priceEur: number;
  from: Place;
  to: Place;
  fromAddress?: string;
  toAddress?: string;
  /** Planned loading / unloading, minutes from now (negative = in the past). */
  plannedFrom: number;
  plannedTo: number;
  notes?: string;
  steps: Step[];
}

/**
 * A finished trip: drives in 4-hour stretches with 45-minute breaks, an 11-hour rest after
 * 8 hours a day, waits about 50 minutes at each border, then unloads.
 */
function pastTrip(startAgo: number, drivingHours: number, from: Place, to: Place, borders: Place[]): Step[] {
  const steps: Step[] = [['departed', startAgo, from]];
  let t = startAgo;
  let left = drivingHours * 60;
  let today = 0;
  const queue = [...borders];
  while (left > 0) {
    const stretch = Math.min(240, left);
    t -= stretch;
    left -= stretch;
    today += stretch;
    if (left === 0) {
      steps.push(['unloaded', t, to]);
    } else if (queue.length) {
      const border = queue.shift()!;
      steps.push(['at_border', t, border], ['border_crossed', t - 50, border]);
      t -= 50;
    } else if (today >= 480) {
      steps.push(['break', t, undefined, 'Daily rest'], ['resumed', t - 660]);
      t -= 660;
      today = 0;
    } else {
      steps.push(['break', t], ['resumed', t - 45]);
      t -= 45;
    }
  }
  return steps;
}

const DAY = 24 * 60;

function seedData(): SeedLoad[] {
  const p = PLACES;
  return [
    // ----- On the road
    {
      id: 'l-0412', reference: 'L-26-0412', clientId: 'c-01', tractorId: 'v-t01', trailerId: 'v-r01', driverId: 'd-01',
      cargo: 'Furniture, 33 pallets', weightKg: 18_400, priceEur: 2_350, from: p.skopje, to: p.munich,
      fromAddress: 'Drvo Mebel, Industriska zona Vizbegovo', toAddress: 'Landsberger Straße 318, Halle 4',
      plannedFrom: -480, plannedTo: 20 * 60,
      steps: [
        ['departed', 470, p.skopje], ['position', 380, p.nis], ['break', 300, p.belgrade], ['resumed', 255],
        ['at_border', 230, p.subotica], ['border_crossed', 215, p.szeged, 'Short wait, 15 min'], ['position', 120, p.kecskemet],
        ['position', 10, p.budapest],
      ],
    },
    {
      id: 'l-0413', reference: 'L-26-0413', clientId: 'c-02', tractorId: 'v-t02', trailerId: 'v-r02', driverId: 'd-02',
      cargo: 'Fresh peppers, 26 pallets (keep at 8 °C)', weightKg: 21_000, priceEur: 1_900, from: p.kumanovo, to: p.vienna,
      plannedFrom: -420, plannedTo: 9 * 60,
      steps: [['departed', 400, p.kumanovo], ['position', 300, p.nis], ['break', 240, p.belgrade], ['resumed', 195], ['at_border', 40, p.subotica, 'Long queue at Horgoš']],
    },
    {
      id: 'l-0414', reference: 'L-26-0414', clientId: 'c-03', tractorId: 'v-t03', trailerId: 'v-r03', driverId: 'd-03',
      cargo: 'Frozen raspberries, 24 pallets (−20 °C)', weightKg: 20_500, priceEur: 3_600, from: p.bitola, to: p.rotterdam,
      toAddress: 'Havenstraat 112, cold store 3', plannedFrom: -1520, plannedTo: 1.5 * DAY,
      notes: 'Reefer: send the temperature printout with the CMR.',
      steps: [
        ['departed', 1500, p.bitola], ['at_border', 1360, p.kumanovo], ['border_crossed', 1335, p.kumanovo], ['break', 1240, p.nis],
        ['resumed', 1190], ['position', 1000, p.belgrade], ['break', 900, p.subotica, 'Daily rest'], ['resumed', 280],
        ['at_border', 270, p.subotica], ['border_crossed', 250, p.szeged], ['position', 120, p.budapest], ['position', 18, p.gyor],
      ],
    },
    {
      id: 'l-0415', reference: 'L-26-0415', clientId: 'c-04', tractorId: 'v-t04', trailerId: 'v-r04', driverId: 'd-04',
      cargo: 'Building materials (tiles)', weightKg: 23_800, priceEur: 1_450, from: p.skopje, to: p.zagreb,
      plannedFrom: -300, plannedTo: 10 * 60,
      steps: [['departed', 280, p.skopje], ['position', 150, p.nis], ['break', 20, p.belgrade]],
    },
    {
      id: 'l-0417', reference: 'L-26-0417', clientId: 'c-01', tractorId: 'v-t06', trailerId: 'v-r06', driverId: 'd-06',
      cargo: 'Auto parts, 18 pallets', weightKg: 15_600, priceEur: 2_100, from: p.skopje, to: p.linz,
      plannedFrom: -640, plannedTo: 18 * 60,
      steps: [
        ['departed', 620, p.skopje], ['position', 480, p.nis], ['break', 350, p.belgrade], ['resumed', 305],
        ['at_border', 220, p.subotica], ['border_crossed', 170, p.szeged], ['position', 60, p.kecskemet], ['position', 5, p.budapest],
      ],
    },
    {
      id: 'l-0419', reference: 'L-26-0419', clientId: 'c-07', tractorId: 'v-t08', trailerId: 'v-r08', driverId: 'd-08',
      cargo: 'Fresh cheese, 20 pallets (keep at 4 °C)', weightKg: 17_200, priceEur: 2_600, from: p.skopje, to: p.verona,
      toAddress: 'Interporto Quadrante Europa, gate 2', plannedFrom: -230, plannedTo: 26 * 60,
      steps: [['departed', 210, p.skopje], ['position', 120, p.kumanovo], ['position', 30, p.nis]],
    },
    {
      id: 'l-0420', reference: 'L-26-0420', clientId: 'c-12', tractorId: 'v-t12', trailerId: 'v-r15', driverId: null,
      cargo: 'Steel profiles', weightKg: 24_000, priceEur: 980, from: p.belgrade, to: p.skopje,
      plannedFrom: -100, plannedTo: 6 * 60, notes: 'Subcontracted to Dinamo Prevoz; their driver.',
      steps: [['departed', 90, p.belgrade], ['position', 12, p.nis]],
    },

    // ----- Planned
    {
      id: 'l-0416', reference: 'L-26-0416', clientId: 'c-05', tractorId: 'v-t05', trailerId: 'v-r05', driverId: 'd-05',
      cargo: 'Textile rolls', weightKg: 12_000, priceEur: 1_200, from: p.tetovo, to: p.timisoara,
      plannedFrom: 20 * 60, plannedTo: 1.6 * DAY, steps: [],
    },
    {
      id: 'l-0418', reference: 'L-26-0418', clientId: 'c-06', tractorId: 'v-t07', trailerId: 'v-r07', driverId: 'd-07',
      cargo: 'Packaged food, 14 pallets', weightKg: 9_800, priceEur: 650, from: p.veles, to: p.sofia,
      plannedFrom: 3 * 60, plannedTo: 9 * 60, steps: [],
    },

    // ----- Finished
    trip('l-0401', 'L-26-0401', 'c-08', 'v-t01', 'v-r01', 'd-01', 'Aluminium sheets', 22_000, 1_950, p.skopje, p.linz, 4.2 * DAY, 15, [p.subotica]),
    trip('l-0402', 'L-26-0402', 'c-16', 'v-t02', 'v-r02', 'd-02', 'Seat covers, 30 pallets', 11_500, 2_800, p.stip, p.cologne, 6 * DAY, 22, [p.subotica, p.gyor]),
    trip('l-0403', 'L-26-0403', 'c-07', 'v-t08', 'v-r08', 'd-08', 'Wine, 26 pallets', 19_800, 2_400, p.kavadarci, p.verona, 5 * DAY, 18, [p.sid, p.zagreb]),
    trip('l-0404', 'L-26-0404', 'c-04', 'v-t04', 'v-r04', 'd-04', 'Marble slabs', 24_000, 1_400, p.skopje, p.zagreb, 3 * DAY, 10, [p.sid]),
    trip('l-0405', 'L-26-0405', 'c-14', 'v-t03', 'v-r03', 'd-03', 'Frozen vegetables', 20_000, 3_300, p.bitola, p.poznan, 9 * DAY, 24, [p.subotica]),
    trip('l-0406', 'L-26-0406', 'c-13', 'v-t05', 'v-r05', 'd-05', 'Olive oil, 22 pallets', 18_000, 600, p.thessaloniki, p.skopje, 2.2 * DAY, 4, [p.gevgelija]),
    trip('l-0407', 'L-26-0407', 'c-05', 'v-t06', 'v-r06', 'd-06', 'Yarn bobbins', 9_000, 1_150, p.tetovo, p.timisoara, 7 * DAY, 9, [p.belgrade]),
    trip('l-0408', 'L-26-0408', 'c-11', 'v-t10', 'v-r10', 'd-09', 'Electrical parts', 7_400, 1_700, p.skopje, p.ljubljana, 3.1 * DAY, 13, [p.sid]),
    trip('l-0409', 'L-26-0409', 'c-15', 'v-t11', 'v-r11', 'd-10', 'Paper rolls', 23_000, 2_200, p.strumica, p.prague, 8 * DAY, 19, [p.subotica]),
    trip('l-0410', 'L-26-0410', 'c-03', 'v-t14', 'v-r12', 'd-11', 'Canned peppers', 21_500, 3_400, p.skopje, p.rotterdam, 10 * DAY, 27, [p.subotica, p.vienna]),
    trip('l-0400', 'L-26-0400', 'c-06', 'v-t07', 'v-r07', 'd-07', 'Mineral water', 24_000, 620, p.veles, p.sofia, 1.5 * DAY, 5, [p.dimitrovgrad]),
    {
      id: 'l-0411', reference: 'L-26-0411', clientId: 'c-09', tractorId: 'v-t07', trailerId: 'v-r07', driverId: 'd-07',
      cargo: 'Steel beams', weightKg: 22_000, priceEur: 900, from: p.bitola, to: p.thessaloniki,
      plannedFrom: -2 * DAY, plannedTo: -1.8 * DAY, notes: 'Client postponed the order.', steps: [['cancelled', 2.5 * DAY, undefined, 'Client postponed']],
    },
  ];
}

function trip(
  id: string, reference: string, clientId: string, tractorId: string, trailerId: string, driverId: string,
  cargo: string, weightKg: number, priceEur: number, from: Place, to: Place, startAgo: number, drivingHours: number, borders: Place[],
): SeedLoad {
  const steps = pastTrip(startAgo, drivingHours, from, to, borders);
  return {
    id, reference, clientId, tractorId, trailerId, driverId, cargo, weightKg, priceEur, from, to,
    plannedFrom: -startAgo, plannedTo: -steps.at(-1)![1], steps,
  };
}

/** Load rows and road events from the same description, with each load's phase worked out from its events. */
function build(now: number): { loads: Load[]; events: RoadEvent[] } {
  const at = (minutesFromNow: number) => new Date(now + Math.round(minutesFromNow) * 60_000).toISOString();
  const loads: Load[] = [];
  const events: RoadEvent[] = [];
  for (const s of seedData()) {
    let phase: LoadPhase = 'planned';
    let lastEventAt: string | null = null;
    s.steps.forEach(([kind, ago, place, note], i) => {
      phase = applyEvent(phase, kind);
      lastEventAt = at(-ago);
      events.push({ id: `${s.id}-e${String(i + 1).padStart(2, '0')}`, loadId: s.id, kind, at: lastEventAt, place: place ?? null, note: note ?? '', createdAt: lastEventAt });
    });
    const stops: Stop[] = [
      { kind: 'loading', place: s.from, address: s.fromAddress ?? '', plannedAt: at(s.plannedFrom) },
      { kind: 'unloading', place: s.to, address: s.toAddress ?? '', plannedAt: at(s.plannedTo) },
    ];
    loads.push({
      id: s.id, reference: s.reference, clientId: s.clientId, tractorId: s.tractorId, trailerId: s.trailerId, driverId: s.driverId,
      cargo: s.cargo, weightKg: s.weightKg, priceEur: s.priceEur, stops, notes: s.notes ?? '', phase, lastEventAt,
      createdAt: at(Math.min(s.plannedFrom, -(s.steps[0]?.[1] ?? 0)) - 2 * DAY),
    });
  }
  return { loads, events };
}

export function seedLoads(now = Date.now()): Load[] {
  return build(now).loads;
}

export function seedRoadEvents(now = Date.now()): RoadEvent[] {
  return build(now).events;
}
