import { isoInDays } from '../../shared/expiry';
import { LicenseKind, NO_DOCUMENTS, Ownership, Repair, RepairKind, TrailerKind, Vehicle, tracksDocuments } from './vehicle.model';

/**
 * Made-up fleet: 14 tractor units and 16 trailers. Plates, VINs and subcontractors are invented.
 *
 * Expiry dates are set relative to the day the data is first loaded (numbers are days from
 * today, null = no date), so the demo always has a realistic mix of expired, due and OK documents.
 */

type TruckDocs = [registration: number | null, cmr: number | null, extinguisher: number | null];
type TrailerDocs = [registration: number | null, extinguisher: number | null];

const CREATED = '2024-01-10T08:00:00Z';

const at = (d: number | null) => (d === null ? null : isoInDays(d));

const NO_TRUCK_DOCS = { cmrExpiry: null, licenseKind: null, licenseExpiry: null, tachographDate: null, tachographExpiry: null };

/**
 * Trucks' transport licenses: [kind, days until expiry].
 * Tachographs: [days since the last inspection, days until the next one]; inspections are every 2 years.
 */
const LICENSES: Record<string, [LicenseKind, number | null]> = {
  'v-t01': ['international', 250], 'v-t02': ['international', 190], 'v-t03': ['international', 12], 'v-t04': ['international', 320],
  'v-t05': ['domestic', 160], 'v-t06': ['international', 95], 'v-t07': ['domestic', -5], 'v-t08': ['international', 410],
  'v-t09': ['international', 70], 'v-t10': ['international', 140], 'v-t11': ['international', 600],
  'v-t14': ['international', 28],
};
const TACHOGRAPHS: Record<string, [number, number] | null> = {
  'v-t01': [400, 330], 'v-t02': [680, 50], 'v-t03': [200, 530], 'v-t04': [745, -15], 'v-t05': [600, 130], 'v-t06': [90, 640],
  'v-t07': [500, 230], 'v-t08': [300, 430], 'v-t09': [712, 18], 'v-t10': [350, 380], 'v-t11': [150, 580],
  'v-t14': [460, 270],
};

function truckDocs(id: string, [reg, cmr, ext]: TruckDocs) {
  const [licenseKind, licenseDays] = LICENSES[id] ?? [null, null];
  const tacho = TACHOGRAPHS[id];
  return {
    registrationExpiry: at(reg),
    cmrExpiry: at(cmr),
    extinguisherExpiry: at(ext),
    licenseKind,
    licenseExpiry: at(licenseDays),
    tachographDate: tacho ? at(-tacho[0]) : null,
    tachographExpiry: tacho ? at(tacho[1]) : null,
  };
}

function trailerDocs([reg, ext]: TrailerDocs) {
  return { registrationExpiry: at(reg), extinguisherExpiry: at(ext), ...NO_TRUCK_DOCS };
}

function tractor(
  id: string,
  plate: string,
  make: string,
  model: string,
  year: number,
  vin: string,
  color: string,
  d: TruckDocs,
  ownership: Ownership = 'own',
  subcontractor = '',
): Vehicle {
  return {
    id, type: 'tractor', ownership, subcontractor, plate, vin, year, make, model, color, odometerKm: null,
    trailerKind: null, tractorId: null, ...truckDocs(id, d), createdAt: CREATED,
  };
}

function trailer(
  id: string,
  plate: string,
  make: string,
  model: string,
  year: number,
  vin: string,
  kind: TrailerKind,
  tractorId: string | null,
  d: TrailerDocs,
  ownership: Ownership = 'own',
  subcontractor = '',
): Vehicle {
  return {
    id, type: 'trailer', ownership, subcontractor, plate, vin, year, make, model, color: 'White', odometerKm: null,
    trailerKind: kind, tractorId, ...trailerDocs(d), createdAt: CREATED,
  };
}

/** Current odometer readings of the tractors (km). */
const ODOMETERS: Record<string, number> = {
  'v-t01': 330_000, 'v-t02': 489_500, 'v-t03': 556_000, 'v-t04': 236_200, 'v-t05': 640_000, 'v-t06': 425_800, 'v-t07': 131_400,
  'v-t08': 152_900, 'v-t09': 703_100, 'v-t10': 689_900, 'v-t11': 70_200, 'v-t12': 412_000, 'v-t13': 598_300, 'v-t14': 345_600,
};

export function seedVehicles(): Vehicle[] {
  const vehicles: Vehicle[] = [
    // Tractor units
    tractor('v-t01', 'SK 4821 AB', 'Volvo', 'FH 500', 2021, 'YV2RT40A0MB123481', 'White', [140, 200, 90]),
    tractor('v-t02', 'SK 1170 BC', 'Mercedes-Benz', 'Actros 1845', 2020, 'WDB9634031L928374', 'Silver', [60, -6, 120]),
    tractor('v-t03', 'BT 3305 AC', 'DAF', 'XF 480', 2019, 'XLRTEH4300G218734', 'Blue', [4, 150, 300]),
    tractor('v-t04', 'SK 7702 AD', 'Scania', 'R 450', 2022, 'YS2R4X20005398172', 'Red', [210, 95, 45]),
    tractor('v-t05', 'TE 2219 AB', 'MAN', 'TGX 18.470', 2018, 'WMA06XZZ1JM781234', 'White', [75, 130, 17]),
    tractor('v-t06', 'SK 9054 BB', 'Volvo', 'FH 460', 2020, 'YV2RT40A3LB287341', 'White', [190, 26, 220]),
    tractor('v-t07', 'VE 4410 AA', 'Iveco', 'S-Way 490', 2023, 'WJMS2NUH40C412873', 'Blue', [320, 280, 340]),
    tractor('v-t08', 'SK 6612 AC', 'Mercedes-Benz', 'Actros 1848', 2023, 'WDB9634031L991204', 'Black', [250, 180, 260]),
    tractor('v-t09', 'SK 3390 BD', 'DAF', 'XF 450', 2017, 'XLRTEH4300G118290', 'White', [-12, 40, 70]),
    tractor('v-t10', 'KU 5127 AB', 'Renault', 'T 480', 2019, 'VF611A165KD002871', 'Red', [100, 160, -3]),
    tractor('v-t11', 'SK 8203 BE', 'Scania', 'R 500', 2024, 'YS2R4X20005441028', 'Silver', [360, 300, 350]),
    tractor('v-t12', 'SK 2745 CA', 'MAN', 'TGX 18.500', 2021, 'WMA06XZZ4MP102938', 'White', [80, 20, null], 'subcontractor', 'Dinamo Prevoz DOOEL'),
    tractor('v-t13', 'CB 4417 KH', 'Volvo', 'FH 460', 2019, 'YV2RT40A8KB319027', 'Blue', [45, 110, null], 'subcontractor', 'Rila Freight EOOD'),
    tractor('v-t14', 'ST 6630 AB', 'Mercedes-Benz', 'Actros 1845', 2021, 'WDB9634031L940518', 'White', [9, 210, 150]),

    // Trailers
    trailer('v-r01', 'SK 1452 AF', 'Schmitz Cargobull', 'S.CS Mega', 2019, 'WSM00000003190452', 'mega', 'v-t01', [300, 60]),
    trailer('v-r02', 'SK 2290 AG', 'Krone', 'Profi Liner', 2018, 'WKESD000000682290', 'standard', 'v-t02', [9, 180]),
    trailer('v-r03', 'SK 5034 AH', 'Schmitz Cargobull', 'S.KO Cool', 2021, 'WSM00000005215034', 'reefer', 'v-t03', [140, -2]),
    trailer('v-r04', 'SK 6188 AJ', 'Kögel', 'Cargo Mega', 2020, 'WK0S0002400206188', 'mega', 'v-t04', [200, 90]),
    trailer('v-r05', 'TE 1092 AC', 'Schwarzmüller', 'Curtainsider', 2017, 'VAVJS3000H1091092', 'standard', 'v-t05', [50, 30]),
    trailer('v-r06', 'SK 7315 AK', 'Krone', 'Mega Liner', 2022, 'WKESD000000737315', 'mega', 'v-t06', [260, 300]),
    trailer('v-r07', 'VE 2287 AB', 'Wielton', 'NS 3 K', 2023, 'SUDNS3K0000022287', 'standard', 'v-t07', [330, 310]),
    trailer('v-r08', 'SK 8840 AL', 'Schmitz Cargobull', 'S.KO Cool', 2023, 'WSM00000005388840', 'reefer', 'v-t08', [280, 250]),
    trailer('v-r09', 'SK 3021 AM', 'Schmitz Cargobull', 'S.CS', 2016, 'WSM00000003163021', 'standard', null, [-40, 20]),
    trailer('v-r10', 'KU 4471 AC', 'Kögel', 'Box', 2019, 'WK0S0002400194471', 'box', 'v-t10', [100, 75]),
    trailer('v-r11', 'SK 9126 AN', 'Krone', 'Profi Liner', 2024, 'WKESD000000919126', 'standard', 'v-t11', [365, 355]),
    trailer('v-r12', 'ST 2208 AC', 'Schmitz Cargobull', 'S.CS Mega', 2020, 'WSM00000003202208', 'mega', 'v-t14', [22, 150]),
    trailer('v-r13', 'SK 4675 AP', 'Schwarzmüller', 'Mega', 2018, 'VAVJS3000J1184675', 'mega', null, [120, 12]),
    trailer('v-r14', 'BT 1180 AD', 'Krone', 'Cool Liner', 2017, 'WKESD000000171180', 'reefer', null, [15, 200]),
    trailer('v-r15', 'SK 5590 CB', 'Schmitz Cargobull', 'S.CS', 2020, 'WSM00000003205590', 'standard', 'v-t12', [80, null], 'subcontractor', 'Dinamo Prevoz DOOEL'),
    trailer('v-r16', 'CB 2215 EK', 'Krone', 'Mega Liner', 2019, 'WKESD000000192215', 'mega', 'v-t13', [45, null], 'subcontractor', 'Rila Freight EOOD'),
  ];
  // Documents are only tracked for our own vehicles.
  return vehicles.map((v) => ({ ...v, odometerKm: ODOMETERS[v.id] ?? null, ...(tracksDocuments(v) ? {} : NO_DOCUMENTS) }));
}

/** Made-up repair log. Workshops are invented. Only own vehicles have repairs. */
export function seedRepairs(): Repair[] {
  const r = (id: string, vehicleId: string, kind: RepairKind, date: string, description: string, odometerKm: number | null, workshop: string): Repair =>
    ({ id, vehicleId, kind, date, description, odometerKm, workshop });

  return [
    r('rp-01', 'v-t01', 'oil', '2024-03-14', 'Oil and filter service', 182_400, 'In-house workshop'),
    r('rp-02', 'v-t01', 'repair', '2024-11-02', 'Replaced front brake discs and pads', 231_950, 'Brakeline Service'),
    r('rp-03', 'v-t01', 'oil', '2025-06-18', 'Oil and filter service, replaced air dryer cartridge', 262_100, 'In-house workshop'),
    r('rp-04', 'v-t01', 'repair', '2026-09-27', 'Clutch replaced', 318_760, 'Vardar Truck Repair'),
    r('rp-05', 'v-t02', 'other', '2025-02-11', 'Tachograph calibration', 402_300, 'TachoCheck Skopje'),
    r('rp-06', 'v-t02', 'repair', '2026-05-09', 'Replaced AdBlue pump', 455_870, 'Vardar Truck Repair'),
    r('rp-07', 'v-t02', 'oil', '2026-11-21', 'Oil and filter service', 478_020, 'In-house workshop'),
    r('rp-08', 'v-t05', 'repair', '2026-08-03', 'Replaced starter motor', 611_450, 'Electro Diesel Tetovo'),
    r('rp-09', 'v-t09', 'repair', '2026-10-30', 'Engine diagnostics: injector fault, waiting for parts', 702_880, 'Vardar Truck Repair'),
    r('rp-10', 'v-r01', 'repair', '2019-10-29', 'Replaced air couplings', null, 'In-house workshop'),
    r('rp-11', 'v-r01', 'repair', '2021-02-08', 'Replaced right rear brake chamber and rear lights', null, 'Brakeline Service'),
    r('rp-12', 'v-r01', 'tyres', '2021-03-08', 'Front axle: 2 new tyres', null, 'Gume Plus'),
    r('rp-13', 'v-r01', 'tyres', '2021-07-07', 'Rear axle: 2 new tyres', null, 'Gume Plus'),
    r('rp-14', 'v-r01', 'repair', '2023-02-06', 'Serviced EBS modulator', null, 'Brakeline Service'),
    r('rp-15', 'v-r01', 'tyres', '2023-02-15', '5 new tyres', null, 'Gume Plus'),
    r('rp-16', 'v-r01', 'repair', '2024-04-25', 'Brake pads replaced on all three axles', null, 'Brakeline Service'),
    r('rp-17', 'v-r01', 'repair', '2025-04-06', 'Repaired lighting wiring and side markers', null, 'Electro Diesel Tetovo'),
    r('rp-18', 'v-r01', 'repair', '2025-04-09', 'Repaired hydraulic hose for the lifting roof', null, 'In-house workshop'),
    r('rp-19', 'v-r03', 'other', '2026-07-15', 'Reefer unit service and refrigerant top-up', null, 'CoolTech Service'),
    r('rp-20', 'v-r09', 'repair', '2026-11-05', 'Curtain torn: replaced left side curtain', null, 'In-house workshop'),

    // Oil changes and tyres across the fleet
    r('rp-21', 'v-t03', 'oil', '2026-04-12', 'Oil change: engine oil, oil and fuel filters', 512_300, 'In-house workshop'),
    r('rp-22', 'v-t03', 'tyres', '2026-10-03', '2 new steer tyres (Michelin X Line Energy Z 385/55 R22.5)', 547_900, 'Gume Plus'),
    r('rp-23', 'v-t04', 'oil', '2025-09-20', 'Oil change and air filter', 121_600, 'In-house workshop'),
    r('rp-24', 'v-t04', 'oil', '2026-05-14', 'Oil change', 179_850, 'In-house workshop'),
    r('rp-25', 'v-t04', 'tyres', '2026-08-14', '4 new drive tyres (Continental Conti Hybrid HD3 315/70 R22.5)', 206_300, 'Gume Plus'),
    r('rp-26', 'v-t06', 'oil', '2026-06-05', 'Oil change, replaced cabin air filter', 384_120, 'In-house workshop'),
    r('rp-27', 'v-t06', 'tyres', '2026-11-28', 'Winter tyres fitted on drive axle', 419_400, 'Gume Plus'),
    r('rp-28', 'v-t07', 'oil', '2026-09-09', 'First service: oil change and inspection', 98_200, 'Vardar Truck Repair'),
    r('rp-29', 'v-t08', 'oil', '2026-07-22', 'Oil change and fuel filter', 121_750, 'In-house workshop'),
    r('rp-30', 'v-t08', 'tyres', '2026-12-02', '2 new steer tyres after uneven wear, wheel alignment', 149_300, 'Gume Plus'),
    r('rp-31', 'v-t10', 'oil', '2026-01-30', 'Oil change and coolant top-up', 568_040, 'In-house workshop'),
    r('rp-32', 'v-t10', 'oil', '2026-06-17', 'Oil change', 627_610, 'In-house workshop'),
    r('rp-33', 'v-t11', 'oil', '2026-11-11', 'Oil change and gearbox oil check', 61_480, 'Vardar Truck Repair'),
    r('rp-34', 'v-t14', 'oil', '2026-05-26', 'Oil change and air dryer cartridge', 301_900, 'In-house workshop'),
    r('rp-35', 'v-t14', 'tyres', '2026-12-09', 'Replaced punctured drive tyre (right outer)', 338_270, 'Gume Plus'),
    r('rp-36', 'v-r02', 'tyres', '2026-03-18', '6 new tyres (all three axles)', null, 'Gume Plus'),
    r('rp-37', 'v-r04', 'tyres', '2026-09-30', '2 new tyres on the rear axle', null, 'Gume Plus'),
    r('rp-38', 'v-r06', 'repair', '2026-05-11', 'Wheel bearings greased, brake check', null, 'Brakeline Service'),
    r('rp-39', 'v-r06', 'tyres', '2026-11-19', '3 new tyres, replaced spare wheel', null, 'Gume Plus'),
  ];
}
