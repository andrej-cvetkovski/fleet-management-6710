import { Injectable, Injector, computed, effect, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { MatSnackBar } from '@angular/material/snack-bar';
import { AuthService } from '../../core/auth/auth.service';
import { Clock } from '../../core/clock';
import { Load, UpdateState, timeAgo, updateState } from './load.model';
import { LoadsStore } from './loads.store';

export interface PendingUpdate {
  load: Load;
  state: Exclude<UpdateState, 'fresh'>;
}

/**
 * Reminds dispatchers to update loads that are on the road: due after 15 minutes without an
 * update, overdue after 25. Shows a count in the top bar and the browser tab, and a message
 * when a load becomes due. The accountant can't update loads, so gets no reminders.
 */
@Injectable({ providedIn: 'root' })
export class UpdateReminders {
  private readonly loads = inject(LoadsStore);
  private readonly clock = inject(Clock);
  private readonly auth = inject(AuthService);
  private readonly snackBar = inject(MatSnackBar);
  private readonly router = inject(Router);
  private readonly title = inject(Title);
  private readonly injector = inject(Injector);

  readonly enabled = this.auth.canEditLoads;

  readonly pending = computed<PendingUpdate[]>(() => {
    if (!this.enabled()) return [];
    const now = this.clock.now();
    return this.loads
      .active()
      .map((load) => ({ load, state: updateState(load, now) }))
      .filter((p): p is PendingUpdate => p.state !== 'fresh');
  });
  readonly overdue = computed(() => this.pending().filter((p) => p.state === 'overdue').length);

  private started = false;
  /** Load id → reminder state already announced, so each step is announced once. */
  private readonly announced = new Map<string, UpdateState>();

  /** Called once by the app shell. */
  start(): void {
    if (this.started) return;
    this.started = true;
    effect(
      () => {
        if (this.enabled()) this.loads.load();
      },
      { injector: this.injector },
    );

    effect(
      () => {
        const pending = this.pending();
        this.updateTitle(pending.length);
        const fresh = pending.filter((p) => this.announced.get(p.load.id) !== p.state);
        this.announced.clear();
        pending.forEach((p) => this.announced.set(p.load.id, p.state));
        if (fresh.length) this.announce(fresh);
      },
      { injector: this.injector },
    );

    // Each page sets its own title; put the count back in front of it.
    this.router.events
      .pipe(filter((e) => e instanceof NavigationEnd))
      .subscribe(() => setTimeout(() => this.updateTitle(this.pending().length)));
  }

  private announce(fresh: PendingUpdate[]): void {
    const now = this.clock.now();
    const message =
      fresh.length === 1
        ? `${fresh[0].load.reference} needs an update (last one ${timeAgo(fresh[0].load.lastEventAt, now)}).`
        : `${fresh.length} loads need an update.`;
    this.snackBar
      .open(message, 'Show', { duration: 10_000 })
      .onAction()
      .subscribe(() =>
        fresh.length === 1
          ? this.router.navigate(['/loads', fresh[0].load.id])
          : this.router.navigate(['/loads'], { queryParams: { show: 'updates' } }),
      );
  }

  /** "(3) Loads · Fleet Management", so the count shows on the browser tab too. */
  private updateTitle(count: number): void {
    const base = this.title.getTitle().replace(/^\(\d+\) /, '');
    this.title.setTitle(count ? `(${count}) ${base}` : base);
  }
}
