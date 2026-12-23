import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { Clock } from '../../../core/clock';
import { DrivingSummary, drivingSummary } from '../../loads/driving-time/driving-time';
import { Load, isActive, routeText } from '../../loads/load.model';
import { LoadsStore } from '../../loads/loads.store';
import { normalizeForSearch } from '../../../core/data/locations';
import { PageState } from '../../../shared/page-state/page-state';
import { Vehicle } from '../../vehicles/vehicle.model';
import { VehiclesStore } from '../../vehicles/vehicles.store';
import { Driver, DriversStore, driverName } from '../drivers.store';

interface DriverRow {
  driver: Driver;
  name: string;
  tractor: Vehicle | undefined;
  trailer: Vehicle | undefined;
  load: Load | undefined;
  route: string;
  driving: DrivingSummary | null;
  searchText: string;
}

@Component({
  selector: 'app-driver-list',
  imports: [RouterLink, MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule, MatSelectModule, PageState],
  templateUrl: './driver-list.html',
  styleUrl: './driver-list.scss',
})
export class DriverList {
  private readonly router = inject(Router);
  private readonly vehicles = inject(VehiclesStore);
  protected readonly store = inject(DriversStore);
  private readonly loads = inject(LoadsStore);
  private readonly clock = inject(Clock);

  protected readonly query = signal('');
  protected readonly statusFilter = signal<'active' | 'inactive' | ''>('active');

  private readonly rows = computed<DriverRow[]>(() => {
    this.vehicles.items();
    this.loads.items();
    this.loads.events.items();
    const now = this.clock.now();
    return this.store.drivers().map((driver) => {
      const tractor = this.vehicles.byId(driver.tractorId);
      const trailer = tractor ? this.vehicles.trailerOf(tractor.id) : undefined;
      const name = driverName(driver);
      const load = this.loads.currentFor('driverId', driver.id);
      return {
        driver,
        name,
        tractor,
        trailer,
        load,
        route: load ? routeText(load) : '',
        driving: load && isActive(load.phase) ? drivingSummary(this.loads.drivingTime(driver.id, now)) : null,
        searchText: normalizeForSearch([name, ...driver.phones, ...driver.phones.map((p) => p.replace(/\D/g, '')), tractor?.plate, trailer?.plate].join(' ')),
      };
    });
  });

  protected readonly filtered = computed(() => {
    const words = normalizeForSearch(this.query()).split(/\s+/).filter(Boolean);
    const status = this.statusFilter();
    return this.rows().filter(
      (r) =>
        (!status || (status === 'active') === r.driver.active) && words.every((w) => r.searchText.includes(w)),
    );
  });

  constructor() {
    this.store.load();
    this.vehicles.load();
    this.loads.load();
  }

  protected clearFilters(): void {
    this.query.set('');
    this.statusFilter.set('');
  }

  protected open(row: DriverRow): void {
    this.router.navigate(['/drivers', row.driver.id]);
  }
}
