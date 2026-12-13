import { Injectable, computed, signal } from '@angular/core';

export type StaffRole = 'dispatcher' | 'accountant' | 'admin';

export interface StaffUser {
  id: string;
  email: string;
  name: string;
  role: StaffRole;
}

/** Demo account shown on the login screen. All data in the app is made up. */
export const DEMO_CREDENTIALS = {
  email: 'dispatcher@fleet.demo',
  password: 'demo1234',
} as const;

const DEMO_ACCOUNTS: ReadonlyArray<{ password: string; user: StaffUser }> = [
  {
    password: DEMO_CREDENTIALS.password,
    user: { id: 'u-1', email: DEMO_CREDENTIALS.email, name: 'Demo Dispatcher', role: 'dispatcher' },
  },
  {
    password: 'elena2026',
    user: { id: 'u-2', email: 'elena.stojanovska@fleet.demo', name: 'Elena Stojanovska', role: 'accountant' },
  },
  {
    password: 'viktor2026',
    user: { id: 'u-3', email: 'viktor.nikolov@fleet.demo', name: 'Viktor Nikolov', role: 'admin' },
  },
];

const STORAGE_KEY = 'fm.session';
const FAKE_LATENCY_MS = 600;

/**
 * Staff authentication.
 *
 * For now this is a local mock so the UI can be built before the backend exists.
 * It will be swapped for Supabase Auth (`signInWithPassword` / `signOut`) without
 * changing the public API: `user`, `isAuthenticated`, `signIn`, `signOut`.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly _user = signal<StaffUser | null>(readStoredUser());

  readonly user = this._user.asReadonly();
  readonly isAuthenticated = computed(() => this._user() !== null);
  readonly initials = computed(() =>
    (this._user()?.name ?? '')
      .split(' ')
      .map((part) => part[0])
      .join('')
      .slice(0, 2)
      .toUpperCase(),
  );

  async signIn(email: string, password: string): Promise<StaffUser> {
    await new Promise((resolve) => setTimeout(resolve, FAKE_LATENCY_MS));

    const account = DEMO_ACCOUNTS.find(
      (a) => a.user.email === email.trim().toLowerCase() && a.password === password,
    );
    if (!account) {
      throw new Error('Wrong email or password.');
    }

    this._user.set(account.user);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(account.user));
    return account.user;
  }

  signOut(): void {
    this._user.set(null);
    localStorage.removeItem(STORAGE_KEY);
  }
}

function readStoredUser(): StaffUser | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as StaffUser) : null;
  } catch {
    return null;
  }
}
