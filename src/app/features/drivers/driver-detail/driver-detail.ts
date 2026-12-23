import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { DrivingTimePanel } from '../../loads/driving-time/driving-time-panel';
import { PHASE_LABELS, routeText } from '../../loads/load.model';
import { LoadsStore } from '../../loads/loads.store';
import { ClientsStore } from '../../clients/clients.store';
import { PageState } from '../../../shared/page-state/page-state';
import { VehiclesStore } from '../../vehicles/vehicles.store';
import { DriversStore, driverName } from '../drivers.store';

@Component({
  selector: 'app-driver-detail',
  imports: [RouterLink, MatButtonModule, MatIconModule, PageState, DrivingTimePanel],
  templateUrl: './driver-detail.html',
  styleUrl: './driver-detail.scss',
})
export class DriverDetail {
  /** From the route, /drivers/:id */
  readonly id = input.required<string>();

  private readonly vehicles = inject(VehiclesStore);
  protected readonly store = inject(DriversStore);
  private readonly loads = inject(LoadsStore);
  private readonly clients = inject(ClientsStore);
  protected readonly phaseLabels = PHASE_LABELS;

  protected readonly driver = computed(() => {
    this.store.items();
    return this.store.byId(this.id());
  });
  protected readonly name = computed(() => {
    const d = this.driver();
    return d ? driverName(d) : '';
  });
  protected readonly tractor = computed(() => {
    this.vehicles.items();
    return this.vehicles.byId(this.driver()?.tractorId);
  });
  protected readonly trailer = computed(() => {
    this.vehicles.items();
    const t = this.tractor();
    return t ? this.vehicles.trailerOf(t.id) : undefined;
  });
  protected readonly load = computed(() => {
    this.loads.items();
    return this.loads.currentFor('driverId', this.id());
  });
  protected readonly loadInfo = computed(() => {
    const l = this.load();
    if (!l) return null;
    this.clients.items();
    return { route: routeText(l), client: this.clients.byId(l.clientId)?.name ?? '' };
  });

  constructor() {
    this.store.load();
    this.vehicles.load();
    this.loads.load();
    this.clients.load();
  }
}
