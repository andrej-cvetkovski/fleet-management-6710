import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';

/** Lets signed-in staff through; everyone else goes to /login and comes back afterwards. */
export const authGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.ready;
  return auth.isAuthenticated() ? true : router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
};

/** Keeps signed-in staff away from the login page. */
export const guestGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.ready;
  return auth.isAuthenticated() ? router.createUrlTree(['/dashboard']) : true;
};

/** Pages for changing loads: dispatchers and admins. Others are sent to the (read-only) loads board. */
export const dispatcherGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.ready;
  if (!auth.isAuthenticated()) return router.createUrlTree(['/login']);
  return auth.canEditLoads() ? true : router.createUrlTree(['/loads']);
};

/** Pages for changing vehicles and repairs: maintenance and admins. Others are sent to the (read-only) vehicle list. */
export const vehicleEditorGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.ready;
  if (!auth.isAuthenticated()) return router.createUrlTree(['/login']);
  return auth.canEditVehicles() ? true : router.createUrlTree(['/vehicles']);
};

/** Invoices: the accountant and admins only. */
export const invoicesGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.ready;
  if (!auth.isAuthenticated()) return router.createUrlTree(['/login']);
  return auth.canUseInvoices() ? true : router.createUrlTree(['/dashboard']);
};
