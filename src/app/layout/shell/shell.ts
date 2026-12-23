import { BreakpointObserver } from '@angular/cdk/layout';
import { Component, computed, effect, inject, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';
import { MatMenuModule } from '@angular/material/menu';
import { MatSidenav, MatSidenavModule } from '@angular/material/sidenav';
import { MatToolbarModule } from '@angular/material/toolbar';
import { map } from 'rxjs';
import { AuthService, ROLE_LABELS } from '../../core/auth/auth.service';
import { UpdateReminders } from '../../features/loads/update-reminders';

interface NavItem {
  path: string;
  label: string;
  icon: string;
  /** Shown only to staff with this permission. */
  only?: 'canUseInvoices';
}

export const NAV_ITEMS: readonly NavItem[] = [
  { path: '/dashboard', label: 'Dashboard', icon: 'dashboard' },
  { path: '/loads', label: 'Loads', icon: 'local_shipping' },
  { path: '/vehicles', label: 'Vehicles', icon: 'rv_hookup' },
  { path: '/oil-changes', label: 'Oil changes', icon: 'oil_barrel' },
  { path: '/drivers', label: 'Drivers', icon: 'badge' },
  { path: '/compliance', label: 'Compliance', icon: 'verified_user' },
  { path: '/clients', label: 'Clients', icon: 'apartment' },
  { path: '/invoices', label: 'Invoices', icon: 'receipt_long', only: 'canUseInvoices' },
];

@Component({
  selector: 'app-shell',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    MatButtonModule,
    MatIconModule,
    MatListModule,
    MatMenuModule,
    MatSidenavModule,
    MatToolbarModule,
  ],
  templateUrl: './shell.html',
  styleUrl: './shell.scss',
})
export class Shell {
  private readonly router = inject(Router);
  protected readonly auth = inject(AuthService);
  protected readonly reminders = inject(UpdateReminders);
  protected readonly nav = computed(() => NAV_ITEMS.filter((item) => !item.only || this.auth[item.only]()));
  protected readonly roleLabels = ROLE_LABELS;

  private readonly sidenav = viewChild.required(MatSidenav);

  protected readonly isHandset = toSignal(
    inject(BreakpointObserver)
      .observe('(max-width: 959.98px)')
      .pipe(map((state) => state.matches)),
    { initialValue: false },
  );

  protected closeOnHandset(): void {
    if (this.isHandset()) {
      this.sidenav().close();
    }
  }

  constructor() {
    this.reminders.start();
    // Signed out elsewhere (another tab, expired session): leave the protected pages.
    effect(() => {
      if (!this.auth.isAuthenticated()) {
        this.router.navigateByUrl('/login');
      }
    });
  }

  protected async signOut(): Promise<void> {
    await this.auth.signOut();
    await this.router.navigateByUrl('/login');
  }
}
