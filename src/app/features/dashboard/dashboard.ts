import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { AuthService } from '../../core/auth/auth.service';
import { Clock } from '../../core/clock';
import { countryName } from '../../core/data/locations';
import { expiryText } from '../../shared/expiry';
import { DriversStore, driverName } from '../drivers/drivers.store';
import { DrivingSummary, drivingSummary } from '../loads/driving-time/driving-time';
import { PHASE_DETAIL, PHASE_LABELS, UpdateState, isActive, lastUnloading, routeText, timeAgo, updateState } from '../loads/load.model';
import { LoadsStore } from '../loads/loads.store';
import { datedDocument, vehicleDocuments } from '../vehicles/vehicle.model';
import { COMPANY_DOCUMENT_LABELS, CompanyDocumentsStore } from '../compliance/company-documents.store';
import { VehiclesStore } from '../vehicles/vehicles.store';

const TOP_DOCUMENTS = 8;
/** Drivers whose next required stop is this close are listed under "Breaks coming up". */
const BREAK_SOON_MIN = 60;
const YEAR_MS = 365 * 24 * 60 * 60_000;

@Component({
  selector: 'app-dashboard',
  imports: [RouterLink, MatButtonModule, MatIconModule],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
})
export class Dashboard {
  private readonly auth = inject(AuthService);
  private readonly clock = inject(Clock);
  private readonly drivers = inject(DriversStore);
  protected readonly user = this.auth.user;
  protected readonly vehicles = inject(VehiclesStore);
  private readonly companyDocs = inject(CompanyDocumentsStore);
  protected readonly loads = inject(LoadsStore);
  protected readonly phaseLabels = PHASE_LABELS;
  protected readonly phaseDetail = PHASE_DETAIL;
  protected readonly expiryText = expiryText;

  protected readonly loadsLoading = computed(() => this.loads.loading() || this.loads.events.loading());

  protected readonly activeLoads = computed(() => {
    const now = this.clock.now();
    this.vehicles.items();
    return this.loads.active().map((load) => ({
      load,
      route: routeText(load),
      truck: this.vehicles.byId(load.tractorId)?.plate ?? '—',
      update: updateState(load, now) as UpdateState,
      ago: timeAgo(load.lastEventAt, now),
    }));
  });
  private readonly updatesDue = computed(() => this.activeLoads().filter((l) => l.update !== 'fresh').length);

  /** Drivers on the road whose next required break or rest is within the hour (or already needed). */
  protected readonly breaksSoon = computed(() => {
    const now = this.clock.now();
    this.loads.events.items();
    this.drivers.items();
    const out: { driverId: string; name: string; loadId: string; reference: string; summary: DrivingSummary; inMin: number }[] = [];
    for (const load of this.loads.active()) {
      const driver = this.drivers.byId(load.driverId);
      if (!driver) continue;
      const status = this.loads.drivingTime(driver.id, now);
      const soon = status.next.inMin <= BREAK_SOON_MIN || status.breakStillNeededMin > 0;
      if (!soon) continue;
      out.push({
        driverId: driver.id,
        name: driverName(driver),
        loadId: load.id,
        reference: load.reference,
        summary: drivingSummary(status),
        inMin: status.breakStillNeededMin > 0 ? -1e6 : status.next.inMin,
      });
    }
    return out.sort((a, b) => a.inMin - b.inMin);
  });

  /** Expired or due-within-30-days documents across the fleet and the company's licenses, most urgent first. */
  protected readonly documentsNeedingAction = computed(() => {
    const company = this.companyDocs
      .documents()
      .map((d) => ({ key: d.id, link: '/compliance', title: 'Company', detail: COMPANY_DOCUMENT_LABELS[d.id], ...datedDocument(d.id, '', d.expiry) }));
    const fleet = this.vehicles.items().flatMap((vehicle) =>
      vehicleDocuments(vehicle).map((doc) => ({
        ...doc,
        key: vehicle.id + doc.kind,
        link: `/vehicles/${vehicle.id}`,
        title: vehicle.plate,
        detail: `${vehicle.type === 'tractor' ? 'Tractor' : 'Trailer'} · ${doc.label}`,
      })),
    );
    return [...company, ...fleet]
      .filter((d) => d.status === 'expired' || d.status === 'due')
      .sort((a, b) => (a.days ?? 0) - (b.days ?? 0));
  });
  protected readonly topDocuments = computed(() => this.documentsNeedingAction().slice(0, TOP_DOCUMENTS));
  protected readonly docCounts = computed(() => {
    const docs = this.documentsNeedingAction();
    const expired = docs.filter((d) => d.status === 'expired').length;
    return { expired, due: docs.length - expired };
  });

  /** Unloaded loads of the last 12 months, by the country of the last unloading place. */
  protected readonly unloads = computed(() => {
    const since = this.clock.now() - YEAR_MS;
    const counts = new Map<string, number>();
    for (const load of this.loads.items()) {
      if (load.phase !== 'delivered' || !load.lastEventAt || Date.parse(load.lastEventAt) < since) continue;
      const country = lastUnloading(load)?.place.country;
      if (country) counts.set(country, (counts.get(country) ?? 0) + 1);
    }
    const rows = [...counts].map(([code, count]) => ({ code, country: countryName(code), count })).sort((a, b) => b.count - a.count);
    const max = Math.max(1, ...rows.map((r) => r.count));
    return rows.map((r) => ({ ...r, width: `${Math.round((r.count / max) * 100)}%` }));
  });

  protected readonly kpis = computed(() => {
    const loadsLoading = this.loadsLoading();
    const vehiclesLoading = this.vehicles.loading() || this.companyDocs.loading();
    return [
      { label: 'Loads on the road', value: loadsLoading ? '–' : this.activeLoads().length, icon: 'local_shipping', tone: 'primary', link: '/loads' },
      { label: 'Updates due', value: loadsLoading ? '–' : this.updatesDue(), icon: 'notifications_active', tone: 'warn', link: '/loads' },
      { label: `Breaks within ${BREAK_SOON_MIN} min`, value: loadsLoading ? '–' : this.breaksSoon().length, icon: 'coffee', tone: 'warn', link: '/loads' },
      { label: 'Documents to act on', value: vehiclesLoading ? '–' : this.documentsNeedingAction().length, icon: 'assignment_late', tone: 'error', link: '/compliance' },
    ];
  });

  constructor() {
    this.vehicles.load();
    this.companyDocs.load();
    this.loads.load();
    this.drivers.load();
  }
}
