import { TestBed } from '@angular/core/testing';
import { SUPABASE } from '../supabase/supabase';
import { AuthService, DEMO_CREDENTIALS } from './auth.service';

interface FakeAccount {
  id: string;
  email: string;
  password: string;
  staff: { name: string; role: string } | null;
}

const ACCOUNTS: FakeAccount[] = [
  { id: 'u-1', email: DEMO_CREDENTIALS.email, password: DEMO_CREDENTIALS.password, staff: { name: 'Demo Dispatcher', role: 'dispatcher' } },
  { id: 'u-2', email: 'elena.stojanovska@fleet.demo', password: 'elena2026', staff: { name: 'Elena Stojanovska', role: 'accountant' } },
  { id: 'u-3', email: 'admin@fleet.demo', password: 'admin2026', staff: { name: 'Test Admin', role: 'admin' } },
  { id: 'u-4', email: 'maintenance@fleet.demo', password: 'maint2026', staff: { name: 'Test Mechanic', role: 'maintenance' } },
  { id: 'u-9', email: 'outsider@fleet.demo', password: 'outsider1', staff: null },
];

/** Just enough of the Supabase client for AuthService: password sign-in, session, and the staff table. */
function fakeSupabase(savedSessionUserId: string | null = null) {
  let session: { user: { id: string; email: string } } | null = null;
  if (savedSessionUserId) {
    const account = ACCOUNTS.find((a) => a.id === savedSessionUserId)!;
    session = { user: { id: account.id, email: account.email } };
  }
  const listeners: ((event: string) => void)[] = [];

  return {
    signOutCalls: 0,
    emit(event: string) {
      listeners.forEach((l) => l(event));
    },
    auth: {
      getSession: async () => ({ data: { session }, error: null }),
      signInWithPassword: async ({ email, password }: { email: string; password: string }) => {
        const account = ACCOUNTS.find((a) => a.email === email && a.password === password);
        if (!account) {
          return { data: { user: null, session: null }, error: { code: 'invalid_credentials', status: 400, message: 'Invalid login credentials' } };
        }
        session = { user: { id: account.id, email: account.email } };
        return { data: { user: session.user, session }, error: null };
      },
      signOut: async () => {
        fake.signOutCalls++;
        session = null;
        return { error: null };
      },
      onAuthStateChange: (callback: (event: string) => void) => {
        listeners.push(callback);
        return { data: { subscription: { unsubscribe: () => undefined } } };
      },
    },
    from: (_table: string) => ({
      select: () => ({
        eq: (_column: string, id: string) => ({
          maybeSingle: async () => ({ data: ACCOUNTS.find((a) => a.id === id)?.staff ?? null, error: null }),
        }),
      }),
    }),
  };
}

let fake: ReturnType<typeof fakeSupabase>;

function setup(savedSessionUserId: string | null = null): AuthService {
  fake = fakeSupabase(savedSessionUserId);
  TestBed.configureTestingModule({ providers: [{ provide: SUPABASE, useValue: () => Promise.resolve(fake) }] });
  return TestBed.inject(AuthService);
}

describe('AuthService', () => {
  beforeEach(() => localStorage.clear());

  it('starts signed out when there is no saved session', async () => {
    const auth = setup();
    await auth.ready;
    expect(auth.isAuthenticated()).toBe(false);
  });

  it('restores a saved session with the staff profile', async () => {
    const auth = setup('u-2');
    await auth.ready;
    expect(auth.user()?.name).toBe('Elena Stojanovska');
    expect(auth.user()?.role).toBe('accountant');
  });

  it('rejects a wrong password with a friendly message', async () => {
    const auth = setup();
    await expect(auth.signIn(DEMO_CREDENTIALS.email, 'nope')).rejects.toThrow('Wrong email or password.');
    expect(auth.isAuthenticated()).toBe(false);
  });

  it('signs in with the demo account, ignoring email case and spaces', async () => {
    const auth = setup();
    await auth.signIn(`  ${DEMO_CREDENTIALS.email.toUpperCase()} `, DEMO_CREDENTIALS.password);
    expect(auth.isAuthenticated()).toBe(true);
    expect(auth.initials()).toBe('DD');
  });

  it('turns away a login that is not on the staff list, and signs it out again', async () => {
    const auth = setup();
    await expect(auth.signIn('outsider@fleet.demo', 'outsider1')).rejects.toThrow('no access');
    expect(auth.isAuthenticated()).toBe(false);
    expect(fake.signOutCalls).toBe(1);
  });

  it('gives each role its permissions', async () => {
    // [user, loads, vehicles, invoices]
    const table = [
      ['u-1', true, false, false], // dispatcher
      ['u-2', false, false, true], // accountant
      ['u-3', true, true, true], // admin
      ['u-4', false, true, false], // maintenance
    ] as const;
    for (const [id, loads, vehicles, invoices] of table) {
      TestBed.resetTestingModule();
      const auth = setup(id);
      await auth.ready;
      expect(auth.canEditLoads(), `${id} loads`).toBe(loads);
      expect(auth.canEditVehicles(), `${id} vehicles`).toBe(vehicles);
      expect(auth.canUseInvoices(), `${id} invoices`).toBe(invoices);
    }
  });

  it('signs out', async () => {
    const auth = setup();
    await auth.signIn(DEMO_CREDENTIALS.email, DEMO_CREDENTIALS.password);
    await auth.signOut();
    expect(auth.isAuthenticated()).toBe(false);
  });

  it('follows a sign-out from another tab', async () => {
    const auth = setup('u-1');
    await auth.ready;
    fake.emit('SIGNED_OUT');
    expect(auth.isAuthenticated()).toBe(false);
  });

  it('removes data left by the old browser-only version', async () => {
    localStorage.setItem('fm.vehicles.v2', '[]');
    localStorage.setItem('fm.session', '{}');
    localStorage.setItem('other.key', 'kept');
    setup();
    expect(localStorage.getItem('fm.vehicles.v2')).toBeNull();
    expect(localStorage.getItem('fm.session')).toBeNull();
    expect(localStorage.getItem('other.key')).toBe('kept');
  });
});
