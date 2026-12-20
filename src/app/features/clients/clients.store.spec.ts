import { TestBed } from '@angular/core/testing';
import { provideMemoryBackend } from '../../shared/data-table';
import { ClientInput } from './client.model';
import { SEED_CLIENTS } from './clients.seed';
import { ClientsStore } from './clients.store';
import { isValidIban } from '../../shared/validators';
import { findCity } from '../../core/data/locations';

const newClient: ClientInput = {
  name: '  Test Transport DOOEL ',
  vatNumber: 'mk 4030 0000 00001',
  timocomId: '',
  street1: 'ul. Test 1',
  street2: '',
  postalCode: '1000',
  cityId: 'mk-skopje',
  iban: 'mk33 3000 0004 1287 327',
  swift: 'vfkumk22',
  contacts: [{ name: 'Test Person', role: '', phone: '+389 2 000 000', email: 'Test@Client.Example' }],
};

describe('ClientsStore', () => {
  let store: ClientsStore;

  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [provideMemoryBackend()] });
    store = TestBed.inject(ClientsStore);
    await store.load();
  });

  it('loads the seed clients, sorted by name', () => {
    expect(store.status()).toBe('ready');
    expect(store.clients().length).toBe(SEED_CLIENTS.length);
    const names = store.clients().map((c) => c.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' })));
  });

  it('seed data is clean: valid IBANs and known cities', () => {
    for (const c of SEED_CLIENTS) {
      if (c.iban) expect(isValidIban(c.iban), c.name).toBe(true);
      expect(findCity(c.cityId), c.name).toBeDefined();
    }
  });

  it('creates a client and normalizes its fields', async () => {
    const created = await store.create(newClient);
    expect(created.name).toBe('Test Transport DOOEL');
    expect(created.vatNumber).toBe('MK4030000000001');
    expect(created.iban).toBe('MK33300000041287327');
    expect(created.swift).toBe('VFKUMK22');
    expect(created.contacts[0].email).toBe('test@client.example');
    expect(store.byId(created.id)).toBeDefined();
  });

  it('keeps created clients after a reload', async () => {
    const created = await store.create(newClient);
    await store.load(true);
    expect(store.byId(created.id)?.name).toBe('Test Transport DOOEL');
  });

  it('rejects a duplicate name, ignoring case', async () => {
    await expect(store.create({ ...newClient, name: 'alpenrand spedition gmbh', vatNumber: '' })).rejects.toThrow(
      'already exists',
    );
  });

  it('rejects a VAT number that belongs to another client', async () => {
    await expect(store.create({ ...newClient, vatNumber: 'de 281745390' })).rejects.toThrow('Alpenrand');
  });

  it('updates a client without flagging it as a duplicate of itself', async () => {
    const existing = store.byId('c-01')!;
    const updated = await store.update('c-01', { ...existing, postalCode: '80688' });
    expect(updated.postalCode).toBe('80688');
    expect(updated.createdAt).toBe(existing.createdAt);
  });
});
