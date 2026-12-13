/**
 * Made-up sample data for the first UI screens.
 * Plates, companies, people and routes are invented. This file goes away once
 * the Supabase seed script exists.
 */

export type LoadStatus =
  | 'planned'
  | 'loading'
  | 'in_transit'
  | 'at_border'
  | 'unloading'
  | 'delivered'
  | 'closed';

export type EtaStatus = 'on_time' | 'at_risk' | 'late';

export const LOAD_STATUS_LABELS: Record<LoadStatus, string> = {
  planned: 'Planned',
  loading: 'Loading',
  in_transit: 'In transit',
  at_border: 'At border',
  unloading: 'Unloading',
  delivered: 'Delivered',
  closed: 'Closed',
};

export const ETA_LABELS: Record<EtaStatus, string> = {
  on_time: 'On time',
  at_risk: 'At risk',
  late: 'Late',
};

export interface DemoLoad {
  reference: string;
  client: string;
  from: string;
  to: string;
  truck: string;
  driver: string;
  status: LoadStatus;
  eta: EtaStatus;
}

export const DEMO_LOADS: readonly DemoLoad[] = [
  { reference: 'L-26-0412', client: 'Alpenrand Spedition GmbH', from: 'Skopje, MK', to: 'Munich, DE', truck: 'SK 4821 AB', driver: 'Marko Petrovski', status: 'in_transit', eta: 'on_time' },
  { reference: 'L-26-0413', client: 'Vardar Fresh DOOEL', from: 'Kumanovo, MK', to: 'Vienna, AT', truck: 'SK 1170 BC', driver: 'Dejan Ilievski', status: 'at_border', eta: 'at_risk' },
  { reference: 'L-26-0414', client: 'Nordhaven Freight BV', from: 'Bitola, MK', to: 'Rotterdam, NL', truck: 'BT 3305 AC', driver: 'Goran Stojanov', status: 'in_transit', eta: 'on_time' },
  { reference: 'L-26-0415', client: 'Adriamar d.o.o.', from: 'Skopje, MK', to: 'Zagreb, HR', truck: 'SK 7702 AD', driver: 'Igor Trajkovski', status: 'unloading', eta: 'on_time' },
  { reference: 'L-26-0416', client: 'Lipa Industries SRL', from: 'Tetovo, MK', to: 'Timișoara, RO', truck: 'TE 2219 AB', driver: 'Nikola Angelov', status: 'loading', eta: 'on_time' },
  { reference: 'L-26-0417', client: 'Alpenrand Spedition GmbH', from: 'Skopje, MK', to: 'Linz, AT', truck: 'SK 9054 BB', driver: 'Aleksandar Ristov', status: 'in_transit', eta: 'late' },
  { reference: 'L-26-0418', client: 'Balkora Trade DOO', from: 'Veles, MK', to: 'Sofia, BG', truck: 'VE 4410 AA', driver: 'Filip Georgiev', status: 'planned', eta: 'on_time' },
  { reference: 'L-26-0419', client: 'Tessaro Logistica SpA', from: 'Skopje, MK', to: 'Verona, IT', truck: 'SK 6612 AC', driver: 'Stefan Kostov', status: 'in_transit', eta: 'at_risk' },
];

export type DocumentKind = 'Registration' | 'CMR insurance' | 'Fire extinguisher';

export interface DemoDocument {
  vehicle: string;
  vehicleType: 'Tractor' | 'Trailer';
  kind: DocumentKind;
  /** Days from today; negative means already expired. */
  expiresInDays: number;
}

export const DEMO_DOCUMENTS: readonly DemoDocument[] = [
  { vehicle: 'SK 1170 BC', vehicleType: 'Tractor', kind: 'CMR insurance', expiresInDays: -6 },
  { vehicle: 'SK 0381 PR', vehicleType: 'Trailer', kind: 'Fire extinguisher', expiresInDays: -2 },
  { vehicle: 'BT 3305 AC', vehicleType: 'Tractor', kind: 'Registration', expiresInDays: 4 },
  { vehicle: 'SK 2290 PR', vehicleType: 'Trailer', kind: 'Registration', expiresInDays: 9 },
  { vehicle: 'TE 2219 AB', vehicleType: 'Tractor', kind: 'Fire extinguisher', expiresInDays: 17 },
  { vehicle: 'SK 9054 BB', vehicleType: 'Tractor', kind: 'CMR insurance', expiresInDays: 26 },
  { vehicle: 'SK 4821 AB', vehicleType: 'Tractor', kind: 'Registration', expiresInDays: 140 },
];

export const DEMO_FLEET = { tractors: 24, trailers: 27, drivers: 31, clients: 42 };

/** Unloads per country this year, with country names already de-duplicated. */
export const DEMO_UNLOADS_BY_COUNTRY: readonly { country: string; count: number }[] = [
  { country: 'Germany', count: 142 },
  { country: 'Austria', count: 88 },
  { country: 'Italy', count: 61 },
  { country: 'Netherlands', count: 37 },
  { country: 'Croatia', count: 29 },
  { country: 'Bulgaria', count: 18 },
  { country: 'Romania', count: 12 },
];
