import { Injectable, computed } from '@angular/core';
import { DataTable, newId } from '../../shared/data-table';
import { seedDrivers } from './drivers.seed';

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

@Injectable({ providedIn: 'root' })
export class DriversStore extends DataTable<Driver> {
  protected readonly table = 'drivers';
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
