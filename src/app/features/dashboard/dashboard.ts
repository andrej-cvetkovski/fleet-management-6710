import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { AuthService } from '../../core/auth/auth.service';
import { DEMO_LOADS, DEMO_UNLOADS_BY_COUNTRY, ETA_LABELS, LOAD_STATUS_LABELS } from '../../core/data/demo-data';
import { expiryText } from '../../shared/expiry';
import { vehicleDocuments } from '../vehicles/vehicle.model';
import { VehiclesStore } from '../vehicles/vehicles.store';

const TOP_DOCUMENTS = 8;

@Component({
  selector: 'app-dashboard',
  imports: [RouterLink, MatButtonModule, MatIconModule],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
})
export class Dashboard {
  protected readonly user = inject(AuthService).user;
  protected readonly vehicles = inject(VehiclesStore);
  protected readonly statusLabels = LOAD_STATUS_LABELS;
  protected readonly etaLabels = ETA_LABELS;
  protected readonly expiryText = expiryText;

  protected readonly activeLoads = DEMO_LOADS.filter((l) => l.status !== 'closed' && l.status !== 'delivered');
  private readonly atRiskCount = this.activeLoads.filter((l) => l.eta !== 'on_time').length;

  /** Expired or due-within-30-days documents across the fleet, most urgent first. */
  protected readonly documentsNeedingAction = computed(() =>
    this.vehicles
      .items()
      .flatMap((vehicle) => vehicleDocuments(vehicle).map((doc) => ({ ...doc, vehicle })))
      .filter((d) => d.status === 'expired' || d.status === 'due')
      .sort((a, b) => (a.days ?? 0) - (b.days ?? 0)),
  );
  protected readonly topDocuments = computed(() => this.documentsNeedingAction().slice(0, TOP_DOCUMENTS));
  protected readonly docCounts = computed(() => {
    const docs = this.documentsNeedingAction();
    const expired = docs.filter((d) => d.status === 'expired').length;
    return { expired, due: docs.length - expired };
  });

  protected readonly unloads = DEMO_UNLOADS_BY_COUNTRY;
  private readonly maxUnloads = Math.max(...DEMO_UNLOADS_BY_COUNTRY.map((u) => u.count));

  protected readonly kpis = computed(() => {
    const loading = this.vehicles.loading();
    return [
      { label: 'Active loads', value: this.activeLoads.length, icon: 'local_shipping', tone: 'primary' },
      { label: 'Loads at risk', value: this.atRiskCount, icon: 'schedule', tone: 'warn' },
      { label: 'Documents to act on', value: loading ? '–' : this.documentsNeedingAction().length, icon: 'assignment_late', tone: 'error' },
      { label: 'Vehicles', value: loading ? '–' : this.vehicles.items().length, icon: 'rv_hookup', tone: 'neutral' },
    ];
  });

  constructor() {
    this.vehicles.load();
  }

  protected barWidth(count: number): string {
    return `${Math.round((count / this.maxUnloads) * 100)}%`;
  }
}
