import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { ETA_LABELS, LOAD_STATUS_LABELS, loadForTruck } from '../../../core/data/demo-data';
import { PageState } from '../../../shared/page-state/page-state';
import { VehiclesStore } from '../../vehicles/vehicles.store';
import { DriversStore, driverName } from '../drivers.store';

@Component({
  selector: 'app-driver-detail',
  imports: [RouterLink, MatButtonModule, MatIconModule, PageState],
  templateUrl: './driver-detail.html',
  styleUrl: './driver-detail.scss',
})
export class DriverDetail {
  /** From the route, /drivers/:id */
  readonly id = input.required<string>();

  private readonly vehicles = inject(VehiclesStore);
  protected readonly store = inject(DriversStore);
  protected readonly statusLabels = LOAD_STATUS_LABELS;
  protected readonly etaLabels = ETA_LABELS;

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
  protected readonly load = computed(() => loadForTruck(this.tractor()?.plate));

  constructor() {
    this.store.load();
    this.vehicles.load();
  }
}
