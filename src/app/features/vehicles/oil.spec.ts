import { OIL_CHANGE_INTERVAL_KM, byUrgency, oilInfo } from './oil';
import { Repair, Vehicle } from './vehicle.model';

const truck = (odometerKm: number | null, id = 'v1', plate = 'SK 1000 AA') => ({ id, plate, odometerKm }) as Vehicle;
const oil = (odometerKm: number | null, date = '2026-01-01', vehicleId = 'v1'): Repair => ({
  id: `r-${odometerKm}-${date}`,
  vehicleId,
  kind: 'oil',
  date,
  description: 'Oil change',
  odometerKm,
  workshop: '',
});

describe('oil-change rule (every 60,000 km)', () => {
  it('uses a 60,000 km interval', () => {
    expect(OIL_CHANGE_INTERVAL_KM).toBe(60_000);
  });

  it('is OK when plenty of km are left', () => {
    const info = oilInfo(truck(130_000), [oil(100_000)]);
    expect(info.kmSince).toBe(30_000);
    expect(info.nextDueKm).toBe(160_000);
    expect(info.remainingKm).toBe(30_000);
    expect(info.status).toBe('ok');
  });

  it('is due soon within the last 5,000 km', () => {
    expect(oilInfo(truck(155_000), [oil(100_000)]).status).toBe('due');
    expect(oilInfo(truck(154_999), [oil(100_000)]).status).toBe('ok');
    expect(oilInfo(truck(160_000), [oil(100_000)]).status).toBe('due'); // exactly at the limit, 0 km left
  });

  it('is overdue past 60,000 km', () => {
    const info = oilInfo(truck(167_900), [oil(100_000)]);
    expect(info.status).toBe('overdue');
    expect(info.remainingKm).toBe(-7_900);
  });

  it('counts from the latest oil change, ignoring other work and other vehicles', () => {
    const tyres: Repair = { ...oil(150_000), id: 'tyres', kind: 'tyres' };
    const otherTruck = oil(149_000, '2026-06-01', 'v2');
    const info = oilInfo(truck(155_000), [oil(40_000), oil(100_000), tyres, otherTruck]);
    expect(info.last?.odometerKm).toBe(100_000);
    expect(info.status).toBe('due');
  });

  it('is unknown without an oil change or an odometer reading', () => {
    expect(oilInfo(truck(100_000), []).status).toBe('unknown');
    expect(oilInfo(truck(null), [oil(50_000)]).status).toBe('unknown');
  });

  it('sorts the most urgent first and unknown last', () => {
    const rows = [
      oilInfo(truck(110_000, 'a', 'A'), [oil(100_000, '2026-01-01', 'a')]), // 50,000 left
      oilInfo(truck(100_000, 'b', 'B'), []), // unknown
      oilInfo(truck(170_000, 'c', 'C'), [oil(100_000, '2026-01-01', 'c')]), // overdue
      oilInfo(truck(157_000, 'd', 'D'), [oil(100_000, '2026-01-01', 'd')]), // due
    ];
    expect(rows.sort(byUrgency).map((r) => r.vehicle.id)).toEqual(['c', 'd', 'a', 'b']);
  });
});
