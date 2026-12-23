import { isRemembered, sessionStore, setRememberMe } from './session-storage';

describe('session storage (Remember me)', () => {
  const key = 'sb-test-auth-token';

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('does not remember by default', () => {
    expect(isRemembered()).toBe(false);
  });

  it('keeps the session in localStorage when remembered', () => {
    setRememberMe(true);
    sessionStore.setItem(key, 'token');
    expect(localStorage.getItem(key)).toBe('token');
    expect(sessionStorage.getItem(key)).toBeNull();
    expect(sessionStore.getItem(key)).toBe('token');
  });

  it('keeps the session in sessionStorage when not remembered', () => {
    setRememberMe(false);
    sessionStore.setItem(key, 'token');
    expect(sessionStorage.getItem(key)).toBe('token');
    expect(localStorage.getItem(key)).toBeNull();
    expect(sessionStore.getItem(key)).toBe('token');
  });

  it('moves the session when the choice changes, and removes it from both', () => {
    setRememberMe(true);
    sessionStore.setItem(key, 'old');
    setRememberMe(false);
    sessionStore.setItem(key, 'new');
    expect(localStorage.getItem(key)).toBeNull();
    expect(sessionStorage.getItem(key)).toBe('new');

    sessionStore.removeItem(key);
    expect(sessionStore.getItem(key)).toBeNull();
  });
});
