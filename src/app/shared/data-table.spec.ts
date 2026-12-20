import { Injectable } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DataTable, fromRow, provideMemoryBackend, toRow } from './data-table';

describe('row mapping', () => {
  it('converts camelCase fields to snake_case columns and back', () => {
    const vehicle = { id: 'v-1', odometerKm: 5, registrationExpiry: null, tractorId: 'v-2', plate: 'SK 1 AB' };
    const row = toRow(vehicle);
    expect(row).toEqual({ id: 'v-1', odometer_km: 5, registration_expiry: null, tractor_id: 'v-2', plate: 'SK 1 AB' });
    expect(fromRow(row)).toEqual(vehicle);
  });

  it('leaves the keys inside JSON columns alone', () => {
    const row = toRow({ contacts: [{ name: 'A', phoneNumber: '1' }] });
    expect(row).toEqual({ contacts: [{ name: 'A', phoneNumber: '1' }] });
  });

  it('handles columns with digits', () => {
    expect(fromRow({ street1: 'x', street_2: 'y' })).toEqual({ street1: 'x', street2: 'y' });
  });
});

interface Note {
  id: string;
  text: string;
}

@Injectable({ providedIn: 'root' })
class NotesStore extends DataTable<Note> {
  protected readonly table = 'notes';
  protected readonly label = 'note list';
  protected seed(): Note[] {
    return [{ id: 'n-1', text: 'first' }];
  }
  add(note: Note) {
    return this.insert(note);
  }
  edit(note: Note) {
    return this.replace(note);
  }
}

describe('DataTable', () => {
  let store: NotesStore;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideMemoryBackend()] });
    store = TestBed.inject(NotesStore);
  });

  it('is loading until the first load finishes', async () => {
    expect(store.loading()).toBe(true);
    await store.load();
    expect(store.loading()).toBe(false);
    expect(store.items()).toEqual([{ id: 'n-1', text: 'first' }]);
  });

  it('keeps saved rows across a reload', async () => {
    await store.load();
    await store.add({ id: 'n-2', text: 'second' });
    await store.load(true);
    expect(store.items().map((n) => n.id)).toEqual(['n-1', 'n-2']);
  });

  it('refuses to edit a row that is gone', async () => {
    await store.load();
    await expect(store.edit({ id: 'missing', text: '' })).rejects.toThrow('no longer exists');
  });
});
