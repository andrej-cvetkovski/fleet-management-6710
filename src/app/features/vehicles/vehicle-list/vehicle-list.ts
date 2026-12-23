import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { AuthService } from '../../../core/auth/auth.service';
import { normalizeForSearch } from '../../../core/data/locations';
import { ExpiryStatus, expiryText } from '../../../shared/expiry';
import { PageState } from '../../../shared/page-state/page-state';
import { DriversStore, driverName } from '../../drivers/drivers.store';
import {
  OWNERSHIP_LABELS,
  Ownership,
  TRAILER_KIND_LABELS,
  Vehicle,
  VehicleDocument,
  VehicleType,
  vehicleTitle,
  worstDocument,
} from '../vehicle.model';
import { VehiclesStore } from '../vehicles.store';

type DocFilter = '' | 'action' | 'expired' | 'due' | 'ok';

interface VehicleRow {
  vehicle: Vehicle;
  title: string;
  kind: string;
  coupled: Vehicle | undefined;
  drivers: string;
  /** Undefined for subcontractor vehicles: their documents aren't tracked. */
  worst: VehicleDocument | undefined;
  worstText: string;
  searchText: string;
}

@Component({
  selector: 'app-vehicle-list',
  imports: [
    RouterLink,
    MatButtonModule,
    MatButtonToggleModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    PageState,
  ],
  templateUrl: './vehicle-list.html',
  styleUrl: './vehicle-list.scss',
})
export class VehicleList {
  private readonly router = inject(Router);
  private readonly driversStore = inject(DriversStore);
  protected readonly store = inject(VehiclesStore);
  /** Maintenance and admins add and change vehicles. */
  protected readonly canEdit = inject(AuthService).canEditVehicles;
  protected readonly ownershipLabels = OWNERSHIP_LABELS;

  protected readonly query = signal('');
  protected readonly typeFilter = signal<'' | VehicleType>('');
  protected readonly ownershipFilter = signal<'' | Ownership>('');
  protected readonly docFilter = signal<DocFilter>('');

  private readonly rows = computed<VehicleRow[]>(() => {
    this.store.items();
    return this.store.vehicles().map((vehicle) => {
      const coupled =
        vehicle.type === 'tractor' ? this.store.trailerOf(vehicle.id) : this.store.byId(vehicle.tractorId);
      const tractorId = vehicle.type === 'tractor' ? vehicle.id : vehicle.tractorId;
      const drivers = tractorId ? this.driversStore.forTractor(tractorId).map(driverName).join(', ') : '';
      const worst = worstDocument(vehicle);
      const kind = vehicle.type === 'tractor' ? 'Tractor' : `Trailer · ${TRAILER_KIND_LABELS[vehicle.trailerKind ?? 'standard']}`;
      return {
        vehicle,
        title: vehicleTitle(vehicle),
        kind,
        coupled,
        drivers,
        worst,
        worstText: !worst ? 'Not tracked' : worst.status === 'ok' ? 'OK' : `${worst.label}: ${expiryText(worst.date)}`,
        searchText: normalizeForSearch(
          [vehicle.plate, vehicle.plate.replace(/\s/g, ''), vehicle.vin, vehicle.make, vehicle.model, vehicle.subcontractor, coupled?.plate, drivers].join(' '),
        ),
      };
    });
  });

  protected readonly filtered = computed(() => {
    const words = normalizeForSearch(this.query()).split(/\s+/).filter(Boolean);
    const type = this.typeFilter();
    const ownership = this.ownershipFilter();
    const docs = this.docFilter();
    return this.rows().filter(
      (r) =>
        (!type || r.vehicle.type === type) &&
        (!ownership || r.vehicle.ownership === ownership) &&
        matchesDocs(r.worst?.status, docs) &&
        words.every((w) => r.searchText.includes(w)),
    );
  });

  /** Counts for the summary bar above the table. */
  protected readonly summary = computed(() => {
    const rows = this.rows();
    return {
      tractors: rows.filter((r) => r.vehicle.type === 'tractor').length,
      trailers: rows.filter((r) => r.vehicle.type === 'trailer').length,
      expired: rows.filter((r) => r.worst?.status === 'expired').length,
      due: rows.filter((r) => r.worst?.status === 'due').length,
    };
  });

  protected readonly hasFilters = computed(
    () => !!(this.query().trim() || this.typeFilter() || this.ownershipFilter() || this.docFilter()),
  );

  constructor() {
    this.store.load();
    this.driversStore.load();
  }

  protected clearFilters(): void {
    this.query.set('');
    this.typeFilter.set('');
    this.ownershipFilter.set('');
    this.docFilter.set('');
  }

  protected open(row: VehicleRow): void {
    this.router.navigate(['/vehicles', row.vehicle.id]);
  }
}

function matchesDocs(status: ExpiryStatus | undefined, filter: DocFilter): boolean {
  if (filter === '') return true;
  // Subcontractor vehicles have no tracked documents, so no document filter matches them.
  if (!status) return false;
  switch (filter) {
    case 'action':
      return status === 'expired' || status === 'due';
    case 'ok':
      return status === 'ok' || status === 'missing';
    default:
      return status === filter;
  }
}
