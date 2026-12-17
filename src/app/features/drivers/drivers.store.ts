import { Injectable, computed } from '@angular/core';
import { LocalTable, newId } from '../../shared/local-table';

export const MAX_PHONES = 3;

export interface Driver {
  id: string;
  firstName: string;
  lastName: string;
  /** Up to three numbers; the first is the main one. */
  phones: string[];
  /** The tractor unit the driver drives, if any. */
  tractorId: string | null;
  /** Inactive drivers (left the company, long leave) stay in the history but drop out of pickers. */
  active: boolean;
  createdAt: string;
}

export type DriverInput = Omit<Driver, 'id' | 'createdAt'>;

export function driverName(d: Pick<Driver, 'firstName' | 'lastName'>): string {
  return `${d.firstName} ${d.lastName}`.trim();
}

/** Made-up drivers. Names match the sample loads on the dashboard. */
function seedDrivers(): Driver[] {
  const d = (id: string, firstName: string, lastName: string, phones: string[], tractorId: string | null, active = true): Driver =>
    ({ id, firstName, lastName, phones, tractorId, active, createdAt: '2024-01-10T08:00:00Z' });

  return [
    d('d-01', 'Marko', 'Petrovski', ['+389 75 318 204', '+49 151 2284 7710'], 'v-t01'),
    d('d-02', 'Dejan', 'Ilievski', ['+389 78 442 917'], 'v-t02'),
    d('d-03', 'Goran', 'Stojanov', ['+389 76 205 331'], 'v-t03'),
    d('d-04', 'Igor', 'Trajkovski', ['+389 71 830 462', '+389 2 3071 455'], 'v-t04'),
    d('d-05', 'Nikola', 'Angelov', ['+389 70 915 278'], 'v-t05'),
    d('d-06', 'Aleksandar', 'Ristov', ['+389 77 604 119'], 'v-t06'),
    d('d-07', 'Filip', 'Georgiev', ['+389 75 127 640'], 'v-t07'),
    d('d-08', 'Stefan', 'Kostov', ['+389 78 390 552', '+43 664 518 2047', '+389 2 3071 460'], 'v-t08'),
    d('d-09', 'Bojan', 'Mitrevski', ['+389 71 266 803'], 'v-t10'),
    d('d-10', 'Darko', 'Spasovski', ['+389 76 718 245'], 'v-t11'),
    d('d-11', 'Zoran', 'Velkov', [], 'v-t14'),
    d('d-12', 'Kiril', 'Jovanovski', ['+389 77 152 386'], null),
    d('d-13', 'Vasko', 'Petkov', ['+389 75 640 271'], null, false),
  ];
}

@Injectable({ providedIn: 'root' })
export class DriversStore extends LocalTable<Driver> {
  protected readonly storageKey = 'fm.drivers.v1';
  protected readonly label = 'driver list';
  protected seed(): Driver[] {
    return seedDrivers();
  }

  /** Active drivers first, then by last name. */
  readonly drivers = computed(() =>
    [...this.items()].sort(
      (a, b) => Number(b.active) - Number(a.active) || a.lastName.localeCompare(b.lastName) || a.firstName.localeCompare(b.firstName),
    ),
  );

  forTractor(tractorId: string): Driver[] {
    return this.items().filter((d) => d.tractorId === tractorId && d.active);
  }

  findDuplicate(input: Pick<DriverInput, 'firstName' | 'lastName'>, exceptId?: string): string | null {
    const name = driverName(input).toLowerCase();
    const other = this.items().find((d) => d.id !== exceptId && driverName(d).toLowerCase() === name);
    return other ? `A driver named ${driverName(other)} already exists.` : null;
  }

  async create(input: DriverInput): Promise<Driver> {
    const duplicate = this.findDuplicate(input);
    if (duplicate) throw new Error(duplicate);
    return this.insert({ ...normalize(input), id: newId(), createdAt: new Date().toISOString() });
  }

  async update(id: string, input: DriverInput): Promise<Driver> {
    const existing = this.byId(id);
    if (!existing) throw new Error('This driver no longer exists.');
    const duplicate = this.findDuplicate(input, id);
    if (duplicate) throw new Error(duplicate);
    return this.replace({ ...existing, ...normalize(input) });
  }
}

function normalize(input: DriverInput): DriverInput {
  return {
    ...input,
    firstName: input.firstName.trim(),
    lastName: input.lastName.trim(),
    phones: input.phones.map((p) => p.trim()).filter(Boolean).slice(0, MAX_PHONES),
    tractorId: input.active ? input.tractorId : null,
  };
}
