import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/auth/auth.guards';

const comingSoon = () => import('./shared/coming-soon/coming-soon').then((m) => m.ComingSoon);

export const routes: Routes = [
  {
    path: 'login',
    title: 'Sign in · Fleet Management',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/login/login').then((m) => m.Login),
  },
  {
    path: '',
    loadComponent: () => import('./layout/shell/shell').then((m) => m.Shell),
    canActivate: [authGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      {
        path: 'dashboard',
        title: 'Dashboard · Fleet Management',
        loadComponent: () => import('./features/dashboard/dashboard').then((m) => m.Dashboard),
      },
      {
        path: 'loads',
        title: 'Loads · Fleet Management',
        loadComponent: comingSoon,
        data: { heading: 'Loads', icon: 'local_shipping', description: 'All active loads, updating live.' },
      },
      {
        path: 'vehicles',
        title: 'Vehicles · Fleet Management',
        loadComponent: comingSoon,
        data: { heading: 'Vehicles', icon: 'rv_hookup', description: 'Tractor units and trailers, own and subcontracted.' },
      },
      {
        path: 'drivers',
        title: 'Drivers · Fleet Management',
        loadComponent: comingSoon,
        data: { heading: 'Drivers', icon: 'badge', description: 'Drivers, their current load and driving-time status.' },
      },
      {
        path: 'compliance',
        title: 'Compliance · Fleet Management',
        loadComponent: comingSoon,
        data: { heading: 'Compliance', icon: 'verified_user', description: 'Every expiring document across the fleet on one screen.' },
      },
      {
        path: 'clients',
        title: 'Clients · Fleet Management',
        loadComponent: comingSoon,
        data: { heading: 'Clients', icon: 'apartment', description: 'Clients, their contacts and their loads.' },
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
