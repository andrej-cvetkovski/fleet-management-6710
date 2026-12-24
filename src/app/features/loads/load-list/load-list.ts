import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { AuthService } from '../../../core/auth/auth.service';
import { Clock } from '../../../core/clock';
import { normalizeForSearch } from '../../../core/data/locations';
import { placeShort } from '../../../core/data/places';
import { formatWhen } from '../../../shared/datetime';
import { PageState } from '../../../shared/page-state/page-state';
import { ClientsStore } from '../../clients/clients.store';
import { DriversStore, driverName } from '../../drivers/drivers.store';
import { VehiclesStore } from '../../vehicles/vehicles.store';
import { DrivingSummary, drivingSummary } from '../driving-time/driving-time';
import { minutesLate } from '../arrival';
import {
  Load,
  PHASE_DETAIL,
  PHASE_LABELS,
  UpdateState,
  isActive,
  lastUnloading,
  routeText,
  timeAgo,
  updateState,
} from '../load.model';
import { LoadsStore } from '../loads.store';
import { LoadsMap, MapMarker } from '../loads-map/loads-map';

type View = 'active' | 'updates' | 'planned' | 'finished' | 'all';

interface LoadRow {
  load: Load;
  client: string;
  route: string;
  unloadingAt: string;
  /** Estimated arrival with the driver's rests; null when there is no estimate. */
  arrival: { text: string; late: boolean } | null;
  tractor: string;
  trailer: string;
  driver: string;
  status: string;
  statusDetail: string;
  where: string;
  update: UpdateState;
  updatedAgo: string;
  driving: DrivingSummary | null;
  searchText: string;
}

const UPDATE_LABELS: Record<UpdateState, string> = { fresh: '', due: 'Update due', overdue: 'Overdue' };

@Component({
  selector: 'app-load-list',
  imports: [RouterLink, MatButtonModule, MatButtonToggleModule, MatFormFieldModule, MatIconModule, MatInputModule, PageState, LoadsMap],
  templateUrl: './load-list.html',
  styleUrl: './load-list.scss',
})
export class LoadList {
  /** Query parameter: ?show=updates opens the "Needs an update" view (from the reminder button). */
  readonly show = input<string>();

  private readonly router = inject(Router);
  private readonly clock = inject(Clock);
  private readonly clients = inject(ClientsStore);
  private readonly vehicles = inject(VehiclesStore);
  private readonly drivers = inject(DriversStore);
  protected readonly store = inject(LoadsStore);
  protected readonly canEdit = inject(AuthService).canEditLoads;
  protected readonly updateLabels = UPDATE_LABELS;

  protected readonly view = linkedSignal<View>(() => (this.show() === 'updates' ? 'updates' : 'active'));
  protected readonly query = signal('');
  protected readonly showMap = signal(true);

  protected readonly loading = computed(() => this.store.loading() || this.store.events.loading());

  private readonly rows = computed<LoadRow[]>(() => {
    const now = this.clock.now();
    this.store.events.items();
    this.clients.items();
    this.vehicles.items();
    this.drivers.items();
    return this.store.loads().map((load) => {
      const driver = this.drivers.byId(load.driverId);
      const lastPlace = this.store.events.lastPlaced(load.id)?.place;
      const unloading = lastUnloading(load);
      const estimate = this.store.arrival(load, now);
      const row: LoadRow = {
        load,
        client: this.clients.byId(load.clientId)?.name ?? 'Unknown client',
        route: routeText(load),
        unloadingAt: unloading?.plannedAt ? `Unloading ${formatWhen(unloading.plannedAt, now)}` : '',
        arrival: estimate && {
          text: estimate.drivingMin > 0 ? `Arrives about ${formatWhen(new Date(estimate.arrival).toISOString(), now)}` : 'Should have arrived',
          late: minutesLate(estimate.arrival, unloading?.plannedAt) > 0,
        },
        tractor: this.vehicles.byId(load.tractorId)?.plate ?? '',
        trailer: this.vehicles.byId(load.trailerId)?.plate ?? '',
        driver: driver ? driverName(driver) : '',
        status: PHASE_LABELS[load.phase],
        statusDetail: PHASE_DETAIL[load.phase] ?? '',
        where: isActive(load.phase) && lastPlace ? placeShort(lastPlace) : '',
        update: updateState(load, now),
        updatedAgo: timeAgo(load.lastEventAt, now),
        driving: driver && isActive(load.phase) ? drivingSummary(this.store.drivingTime(driver.id, now)) : null,
        searchText: '',
      };
      row.searchText = normalizeForSearch(
        [load.reference, row.client, row.route, row.tractor, row.tractor.replace(/\s/g, ''), row.trailer, row.driver, load.cargo].join(' '),
      );
      return row;
    });
  });

  protected readonly counts = computed(() => {
    const rows = this.rows();
    return {
      active: rows.filter((r) => isActive(r.load.phase)).length,
      updates: rows.filter((r) => r.update !== 'fresh').length,
      planned: rows.filter((r) => r.load.phase === 'planned').length,
      finished: rows.filter((r) => r.load.phase === 'delivered' || r.load.phase === 'cancelled').length,
      all: rows.length,
    };
  });

  protected readonly filtered = computed(() => {
    const words = normalizeForSearch(this.query()).split(/\s+/).filter(Boolean);
    const view = this.view();
    return this.rows().filter((r) => inView(r, view) && words.every((w) => r.searchText.includes(w)));
  });

  /** Active loads at their last known position (or the loading place, if no position yet). */
  protected readonly markers = computed<MapMarker[]>(() =>
    this.filtered()
      .filter((r) => isActive(r.load.phase))
      .flatMap((r) => {
        const place = this.store.events.lastPlaced(r.load.id)?.place ?? r.load.stops[0]?.place;
        if (!place) return [];
        const parts = [r.load.reference, r.driver, `${r.status}${r.statusDetail ? ' · ' + r.statusDetail : ''}`, placeShort(place), `updated ${r.updatedAgo}`];
        return [{
          id: r.load.id,
          lat: place.lat,
          lng: place.lng,
          kind: 'truck' as const,
          label: r.tractor || r.load.reference,
          tooltip: parts.filter(Boolean).join(' · '),
          tone: r.update,
        }];
      }),
  );

  constructor() {
    this.store.load();
    this.clients.load();
    this.vehicles.load();
    this.drivers.load();
  }

  protected setView(view: View): void {
    this.view.set(view);
    // Keep the address in step, so the reminder link and the back button agree with what's shown.
    this.router.navigate([], { queryParams: { show: view === 'updates' ? 'updates' : null }, replaceUrl: true });
  }

  protected open(id: string): void {
    this.router.navigate(['/loads', id]);
  }
}

function inView(r: LoadRow, view: View): boolean {
  switch (view) {
    case 'active':
      return isActive(r.load.phase);
    case 'updates':
      return r.update !== 'fresh';
    case 'planned':
      return r.load.phase === 'planned';
    case 'finished':
      return r.load.phase === 'delivered' || r.load.phase === 'cancelled';
    case 'all':
      return true;
  }
}
