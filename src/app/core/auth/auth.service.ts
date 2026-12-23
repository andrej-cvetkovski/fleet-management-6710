import { Injectable, computed, inject, signal } from '@angular/core';
import type { AuthError, User } from '@supabase/supabase-js';
import { SUPABASE } from '../supabase/supabase';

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

/**
 * Staff authentication with Supabase Auth.
 *
 * A login only counts if the user also has a row in the `staff` table (name and role);
 * the database's row-level security uses the same rule, so a login without one sees no data.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly supabase = inject(SUPABASE);
  private readonly _user = signal<StaffUser | null>(null);

  readonly user = this._user.asReadonly();
  readonly isAuthenticated = computed(() => this._user() !== null);
  /** Dispatchers and admins add and update loads; everyone else (the accountant) only views them. The database enforces the same rule. */
  readonly canEditLoads = computed(() => {
    const role = this._user()?.role;
    return role === 'dispatcher' || role === 'admin';
  });
  readonly initials = computed(() =>
    (this._user()?.name ?? '')
      .split(' ')
      .map((part) => part[0])
      .join('')
      .slice(0, 2)
      .toUpperCase(),
  );

  /** Resolves once the saved session (if any) has been restored. The route guards wait for it. */
  readonly ready: Promise<void>;

  constructor() {
    clearLegacyStorage();
    this.ready = this.restore();
  }

  async signIn(email: string, password: string): Promise<StaffUser> {
    const db = await this.supabase();
    const { data, error } = await db.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    if (error) throw new Error(signInMessage(error));

    const profile = await this.loadProfile(data.user);
    if (!profile) {
      await db.auth.signOut();
      throw new Error('This account has no access to Fleet Management.');
    }
    this._user.set(profile);
    return profile;
  }

  async signOut(): Promise<void> {
    // Sign out locally even if the server can't be reached.
    await this.supabase()
      .then((db) => db.auth.signOut())
      .catch(() => undefined);
    this._user.set(null);
  }

  private async restore(): Promise<void> {
    try {
      const db = await this.supabase();
      // Signed out in another tab, or the session could not be refreshed.
      db.auth.onAuthStateChange((event) => {
        if (event === 'SIGNED_OUT') this._user.set(null);
      });
      const { data } = await db.auth.getSession();
      if (!data.session) return;
      const profile = await this.loadProfile(data.session.user);
      if (profile) {
        this._user.set(profile);
      } else {
        await db.auth.signOut();
      }
    } catch {
      // Offline or the saved session is broken: start signed out.
      this._user.set(null);
    }
  }

  private async loadProfile(user: User): Promise<StaffUser | null> {
    const db = await this.supabase();
    const { data, error } = await db.from('staff').select('name, role').eq('id', user.id).maybeSingle();
    if (error) throw new Error('Your profile could not be loaded. Please try again.');
    if (!data) return null;
    return { id: user.id, email: user.email ?? '', name: data.name as string, role: data.role as StaffRole };
  }
}

function signInMessage(error: AuthError): string {
  if (error.code === 'invalid_credentials' || /invalid login credentials/i.test(error.message)) {
    return 'Wrong email or password.';
  }
  if (error.status === 0 || /fetch/i.test(error.message)) {
    return 'The server could not be reached. Check your connection and try again.';
  }
  return error.message;
}

/** Removes data saved by the earlier, browser-only version of the app (keys starting with "fm."). */
function clearLegacyStorage(): void {
  try {
    Object.keys(localStorage)
      .filter((key) => key.startsWith('fm.'))
      .forEach((key) => localStorage.removeItem(key));
  } catch {
    // Storage blocked (private mode): nothing to clean up.
  }
}
