import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { AuthService } from '../../core/auth/auth.service';
import {
  DEMO_DOCUMENTS,
  DEMO_FLEET,
  DEMO_LOADS,
  DEMO_UNLOADS_BY_COUNTRY,
  ETA_LABELS,
  LOAD_STATUS_LABELS,
} from '../../core/data/demo-data';

const DUE_SOON_DAYS = 30;

@Component({
  selector: 'app-dashboard',
  imports: [RouterLink, MatButtonModule, MatIconModule],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
})
export class Dashboard {
  protected readonly user = inject(AuthService).user;
  protected readonly statusLabels = LOAD_STATUS_LABELS;
  protected readonly etaLabels = ETA_LABELS;

  protected readonly loads = DEMO_LOADS;
  protected readonly activeLoads = DEMO_LOADS.filter((l) => l.status !== 'closed' && l.status !== 'delivered');
  protected readonly atRisk = computed(() => this.activeLoads.filter((l) => l.eta !== 'on_time'));

  protected readonly documentsNeedingAction = DEMO_DOCUMENTS.filter((d) => d.expiresInDays <= DUE_SOON_DAYS)
    .slice()
    .sort((a, b) => a.expiresInDays - b.expiresInDays);
  protected readonly expiredCount = this.documentsNeedingAction.filter((d) => d.expiresInDays < 0).length;

  protected readonly unloads = DEMO_UNLOADS_BY_COUNTRY;
  private readonly maxUnloads = Math.max(...DEMO_UNLOADS_BY_COUNTRY.map((u) => u.count));

  protected readonly kpis = [
    { label: 'Active loads', value: this.activeLoads.length, icon: 'local_shipping', tone: 'primary' },
    { label: 'Loads at risk', value: this.atRisk().length, icon: 'schedule', tone: 'warn' },
    { label: 'Documents to act on', value: this.documentsNeedingAction.length, icon: 'assignment_late', tone: 'error' },
    { label: 'Vehicles', value: DEMO_FLEET.tractors + DEMO_FLEET.trailers, icon: 'rv_hookup', tone: 'neutral' },
  ] as const;

  protected barWidth(count: number): string {
    return `${Math.round((count / this.maxUnloads) * 100)}%`;
  }

  protected expiryText(days: number): string {
    if (days < 0) return `Expired ${-days} d ago`;
    if (days === 0) return 'Expires today';
    return `In ${days} d`;
  }
}
