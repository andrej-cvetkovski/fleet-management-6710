/**
 * Where the Supabase session is kept, following the "Remember me" box on the login page:
 *
 *   ticked:     localStorage, so the login survives closing the browser;
 *   not ticked: sessionStorage, so it ends when the browser (or tab) is closed.
 *
 * The choice itself is kept in localStorage, so the box starts the way it was left.
 */
const REMEMBER_KEY = 'fleet.remember';

export function isRemembered(): boolean {
  return safe(() => localStorage.getItem(REMEMBER_KEY) === '1', false);
}

/** Call before signing in, so the new session is written to the right place. */
export function setRememberMe(remember: boolean): void {
  safe(() => localStorage.setItem(REMEMBER_KEY, remember ? '1' : '0'), undefined);
}

/** Storage adapter for the Supabase client (auth.storage). */
export const sessionStore = {
  getItem(key: string): string | null {
    return safe(() => localStorage.getItem(key) ?? sessionStorage.getItem(key), null);
  },
  setItem(key: string, value: string): void {
    safe(() => {
      const [keep, drop] = isRemembered() ? [localStorage, sessionStorage] : [sessionStorage, localStorage];
      keep.setItem(key, value);
      // A session left from an earlier sign-in with the other choice must not linger.
      drop.removeItem(key);
    }, undefined);
  },
  removeItem(key: string): void {
    safe(() => {
      localStorage.removeItem(key);
      sessionStorage.removeItem(key);
    }, undefined);
  },
};

/** Storage can be blocked (private mode, strict settings): then the app simply doesn't remember. */
function safe<T>(action: () => T, fallback: T): T {
  try {
    return action();
  } catch {
    return fallback;
  }
}
