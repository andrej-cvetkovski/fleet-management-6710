import { TestBed } from '@angular/core/testing';
import { provideMemoryBackend } from '../../shared/data-table';
import { DriverInput, DriversStore } from './drivers.store';

const input: DriverInput = {
  firstName: ' Test ',
  lastName: ' Driver ',
  phones: [' +389 70 111 222 ', '', '+389 70 333 444', '+389 70 555 666'],
  tractorId: 'v-t09',
  active: true,
};

describe('DriversStore', () => {
  let store: DriversStore;

  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [provideMemoryBackend()] });
    store = TestBed.inject(DriversStore);
    await store.load();
  });

  it('lists active drivers first', () => {
    const active = store.drivers().map((d) => d.active);
    expect(active.indexOf(false)).toBeGreaterThan(active.lastIndexOf(true));
  });

  it('trims names and keeps at most three non-empty phones', async () => {
    const d = await store.create(input);
    expect(d.firstName).toBe('Test');
    expect(d.phones).toEqual(['+389 70 111 222', '+389 70 333 444', '+389 70 555 666']);
  });

  it('an inactive driver loses their tractor', async () => {
    const d = await store.create({ ...input, active: false });
    expect(d.tractorId).toBeNull();
  });

  it('finds the active drivers of a tractor', () => {
    expect(store.forTractor('v-t01').map((d) => d.lastName)).toEqual(['Petrovski']);
  });

  it('refuses a second driver with the same name', async () => {
    await expect(store.create({ ...input, firstName: 'marko', lastName: 'PETROVSKI' })).rejects.toThrow('already exists');
  });
});
