import { TestBed } from '@angular/core/testing';
import { AuthService, DEMO_CREDENTIALS } from './auth.service';

describe('AuthService', () => {
  let auth: AuthService;

  beforeEach(() => {
    localStorage.clear();
    auth = TestBed.inject(AuthService);
  });

  it('starts signed out', () => {
    expect(auth.isAuthenticated()).toBe(false);
  });

  it('rejects a wrong password', async () => {
    await expect(auth.signIn(DEMO_CREDENTIALS.email, 'nope')).rejects.toThrow('Wrong email or password.');
    expect(auth.isAuthenticated()).toBe(false);
  });

  it('signs in with the demo account, ignoring email case', async () => {
    await auth.signIn(DEMO_CREDENTIALS.email.toUpperCase(), DEMO_CREDENTIALS.password);
    expect(auth.isAuthenticated()).toBe(true);
    expect(auth.initials()).toBe('DD');
  });

  it('signs in the other staff accounts with their own name and role', async () => {
    const user = await auth.signIn('elena.stojanovska@fleet.demo', 'elena2026');
    expect(user.role).toBe('accountant');
    expect(auth.initials()).toBe('ES');
  });

  it("rejects one account's password for another account", async () => {
    await expect(auth.signIn('viktor.nikolov@fleet.demo', 'elena2026')).rejects.toThrow();
  });

  it('signs out and forgets the session', async () => {
    await auth.signIn(DEMO_CREDENTIALS.email, DEMO_CREDENTIALS.password);
    auth.signOut();
    expect(auth.isAuthenticated()).toBe(false);
    expect(localStorage.getItem('fm.session')).toBeNull();
  });
});
