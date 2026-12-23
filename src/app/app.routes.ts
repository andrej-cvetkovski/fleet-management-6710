import { Routes } from '@angular/router';
import { authGuard, dispatcherGuard, guestGuard, invoicesGuard, vehicleEditorGuard } from './core/auth/auth.guards';

const clientForm = () => import('./features/clients/client-form/client-form').then((m) => m.ClientForm);
const vehicleForm = () => import('./features/vehicles/vehicle-form/vehicle-form').then((m) => m.VehicleForm);
const loadForm = () => import('./features/loads/load-form/load-form').then((m) => m.LoadForm);
const invoiceForm = () => import('./features/invoices/invoice-form/invoice-form').then((m) => m.InvoiceForm);
const driverForm = () => import('./features/drivers/driver-form/driver-form').then((m) => m.DriverForm);

export const routes: Routes = [
  {
    path: 'login',
    title: 'Sign in · Fleet Management',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/login/login').then((m) => m.Login),
  },
  // Printouts sit outside the shell, so the page has no sidebar or toolbar.
  {
    path: 'vehicles/:id/repairs/print',
    title: 'Repair history · Fleet Management',
    canActivate: [authGuard],
    loadComponent: () => import('./features/vehicles/repairs-print/repairs-print').then((m) => m.RepairsPrint),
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

      // Loads: everyone can view; dispatchers and admins add, edit and record road updates.
      {
        path: 'loads',
        title: 'Loads · Fleet Management',
        loadComponent: () => import('./features/loads/load-list/load-list').then((m) => m.LoadList),
      },
      { path: 'loads/new', title: 'New load · Fleet Management', canActivate: [dispatcherGuard], loadComponent: loadForm },
      {
        path: 'loads/:id',
        title: 'Load · Fleet Management',
        loadComponent: () => import('./features/loads/load-detail/load-detail').then((m) => m.LoadDetail),
      },
      { path: 'loads/:id/edit', title: 'Edit load · Fleet Management', canActivate: [dispatcherGuard], loadComponent: loadForm },

      // Vehicles: everyone can view; maintenance and admins add, edit, delete and log repairs.
      {
        path: 'vehicles',
        title: 'Vehicles · Fleet Management',
        loadComponent: () => import('./features/vehicles/vehicle-list/vehicle-list').then((m) => m.VehicleList),
      },
      { path: 'vehicles/new', title: 'Add vehicle · Fleet Management', canActivate: [vehicleEditorGuard], loadComponent: vehicleForm },
      {
        path: 'vehicles/:id',
        title: 'Vehicle · Fleet Management',
        loadComponent: () => import('./features/vehicles/vehicle-detail/vehicle-detail').then((m) => m.VehicleDetail),
      },
      { path: 'vehicles/:id/edit', title: 'Edit vehicle · Fleet Management', canActivate: [vehicleEditorGuard], loadComponent: vehicleForm },
      {
        path: 'oil-changes',
        title: 'Oil changes · Fleet Management',
        loadComponent: () => import('./features/vehicles/oil-changes/oil-changes').then((m) => m.OilChanges),
      },

      // Drivers
      {
        path: 'drivers',
        title: 'Drivers · Fleet Management',
        loadComponent: () => import('./features/drivers/driver-list/driver-list').then((m) => m.DriverList),
      },
      { path: 'drivers/new', title: 'Add driver · Fleet Management', loadComponent: driverForm },
      {
        path: 'drivers/:id',
        title: 'Driver · Fleet Management',
        loadComponent: () => import('./features/drivers/driver-detail/driver-detail').then((m) => m.DriverDetail),
      },
      { path: 'drivers/:id/edit', title: 'Edit driver · Fleet Management', loadComponent: driverForm },

      // Compliance: everyone can view; maintenance and admins renew documents.
      {
        path: 'compliance',
        title: 'Compliance · Fleet Management',
        loadComponent: () => import('./features/compliance/compliance').then((m) => m.Compliance),
      },

      // Invoices: the accountant and admins only.
      {
        path: 'invoices',
        title: 'Invoices · Fleet Management',
        canActivate: [invoicesGuard],
        loadComponent: () => import('./features/invoices/invoice-list/invoice-list').then((m) => m.InvoiceList),
      },
      { path: 'invoices/new', title: 'New invoice · Fleet Management', canActivate: [invoicesGuard], loadComponent: invoiceForm },
      {
        path: 'invoices/:id',
        title: 'Invoice · Fleet Management',
        canActivate: [invoicesGuard],
        loadComponent: () => import('./features/invoices/invoice-detail/invoice-detail').then((m) => m.InvoiceDetail),
      },
      { path: 'invoices/:id/edit', title: 'Edit invoice · Fleet Management', canActivate: [invoicesGuard], loadComponent: invoiceForm },

      // Clients
      {
        path: 'clients',
        title: 'Clients · Fleet Management',
        loadComponent: () => import('./features/clients/client-list/client-list').then((m) => m.ClientList),
      },
      { path: 'clients/new', title: 'Add client · Fleet Management', loadComponent: clientForm },
      {
        path: 'clients/:id',
        title: 'Client · Fleet Management',
        loadComponent: () => import('./features/clients/client-detail/client-detail').then((m) => m.ClientDetail),
      },
      { path: 'clients/:id/edit', title: 'Edit client · Fleet Management', loadComponent: clientForm },
    ],
  },
  { path: '**', redirectTo: '' },
];
