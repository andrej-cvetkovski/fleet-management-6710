import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSnackBar } from '@angular/material/snack-bar';
import { AuthService } from '../../core/auth/auth.service';
import { normalizeForSearch } from '../../core/data/locations';
import { ExpiryStatus, STATUS_SEVERITY, expiryText } from '../../shared/expiry';
import { PageState } from '../../shared/page-state/page-state';
import { DOCUMENT_LABELS, DocumentKind, VEHICLE_TYPE_LABELS, Vehicle, VehicleDocument, datedDocument, vehicleDocuments, vehicleTitle } from '../vehicles/vehicle.model';
import { VehiclesStore } from '../vehicles/vehicles.store';
import { COMPANY_DOCUMENT_LABELS, CompanyDocumentId, CompanyDocumentsStore } from './company-documents.store';
import { RenewDialog, RenewDialogData, RenewResult } from './renew-dialog';

/** One line of the list: a vehicle's document, or one of the company's licenses. */
type DocumentRow =
  | { key: string; owner: 'vehicle'; vehicle: Vehicle; doc: VehicleDocument; searchText: string }
  | { key: string; owner: 'company'; companyId: CompanyDocumentId; doc: Omit<VehicleDocument, 'kind'>; searchText: string };

/** Which documents to show: one kind of vehicle document, the company's licenses, or all. */
type DocumentFilter = 'all' | DocumentKind | 'company';

/** The document buttons above the list, in this order. */
const DOCUMENT_FILTERS: { value: Exclude<DocumentFilter, 'all'>; label: string }[] = [
  { value: 'registration', label: DOCUMENT_LABELS.registration },
  { value: 'cmr', label: DOCUMENT_LABELS.cmr },
  { value: 'license', label: DOCUMENT_LABELS.license },
  { value: 'tachograph', label: DOCUMENT_LABELS.tachograph },
  { value: 'extinguisher', label: DOCUMENT_LABELS.extinguisher },
  { value: 'company', label: 'Company licenses' },
];

/** Which statuses to show: all, expired, or expiring within the next 30 days. */
type StatusFilter = 'all' | 'expired' | 'due';

const STATUS_ICONS: Record<ExpiryStatus, string> = { expired: 'error', due: 'schedule', missing: 'help', ok: 'check_circle' };

/** Every vehicle document in one list, most urgent first. Maintenance and admins renew them here. */
@Component({
  selector: 'app-compliance',
  imports: [
    DatePipe,
    RouterLink,
    MatButtonModule,
    MatButtonToggleModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    PageState,
  ],
  templateUrl: './compliance.html',
  styleUrl: './compliance.scss',
})
export class Compliance {
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  protected readonly store = inject(VehiclesStore);
  protected readonly company = inject(CompanyDocumentsStore);
  /** Maintenance and admins renew documents; everyone else views. */
  protected readonly canEdit = inject(AuthService).canEditVehicles;

  protected readonly typeLabels = VEHICLE_TYPE_LABELS;
  protected readonly icons = STATUS_ICONS;
  protected readonly expiryText = expiryText;
  protected readonly vehicleTitle = vehicleTitle;

  protected readonly query = signal('');
  protected readonly documentFilter = signal<DocumentFilter>('all');
  protected readonly documentFilters = DOCUMENT_FILTERS;
  protected readonly statusFilter = signal<StatusFilter>('all');

  protected readonly loading = computed(() => this.store.loading() || this.company.loading());

  /** Worst first (expired, due, no date, OK), then the soonest date. */
  private readonly rows = computed<DocumentRow[]>(() => {
    const companyRows: DocumentRow[] = this.company.documents().map((d) => {
      const label = COMPANY_DOCUMENT_LABELS[d.id];
      return {
        key: d.id,
        owner: 'company',
        companyId: d.id,
        doc: datedDocument(d.id, label, d.expiry),
        searchText: normalizeForSearch(`company ${label}`),
      };
    });
    const vehicleRows: DocumentRow[] = this.store.vehicles().flatMap((vehicle) =>
      vehicleDocuments(vehicle).map((doc) => ({
        key: vehicle.id + doc.kind,
        owner: 'vehicle' as const,
        vehicle,
        doc,
        searchText: normalizeForSearch(
          [vehicle.plate, vehicle.plate.replace(/\s/g, ''), vehicleTitle(vehicle), vehicle.subcontractor, doc.label].join(' '),
        ),
      })),
    );
    return [...companyRows, ...vehicleRows].sort(
        (a, b) =>
          STATUS_SEVERITY[b.doc.status] - STATUS_SEVERITY[a.doc.status] ||
          (a.doc.days ?? Infinity) - (b.doc.days ?? Infinity) ||
          (a.owner === 'company' ? -1 : 0) - (b.owner === 'company' ? -1 : 0),
    );
  });

  protected readonly total = computed(() => this.rows().length);

  /** How many documents of each kind, among those with the chosen status. */
  protected readonly counts = computed(() => {
    const status = this.statusFilter();
    const c: Record<DocumentFilter, number> = { all: 0, registration: 0, cmr: 0, license: 0, tachograph: 0, extinguisher: 0, company: 0 };
    for (const r of this.rows()) {
      if (!matchesStatus(r, status)) continue;
      c.all++;
      c[filterOf(r)]++;
    }
    return c;
  });

  /** How many expired and upcoming documents, among the chosen document. */
  protected readonly statusCounts = computed(() => {
    const kind = this.documentFilter();
    const c: Record<StatusFilter, number> = { all: 0, expired: 0, due: 0 };
    for (const r of this.rows()) {
      if (kind !== 'all' && filterOf(r) !== kind) continue;
      c.all++;
      if (r.doc.status === 'expired') c.expired++;
      if (r.doc.status === 'due') c.due++;
    }
    return c;
  });

  protected readonly filtered = computed(() => {
    const words = normalizeForSearch(this.query()).split(/\s+/).filter(Boolean);
    const kind = this.documentFilter();
    const status = this.statusFilter();
    return this.rows().filter(
      (r) => (kind === 'all' || filterOf(r) === kind) && matchesStatus(r, status) && words.every((w) => r.searchText.includes(w)),
    );
  });

  constructor() {
    this.store.load();
    this.company.load();
  }

  protected statusText(doc: Pick<VehicleDocument, 'status' | 'date'>): string {
    return doc.status === 'ok' ? `OK · ${expiryText(doc.date).toLowerCase()}` : expiryText(doc.date);
  }

  protected open(row: DocumentRow): void {
    if (row.owner === 'vehicle') this.router.navigate(['/vehicles', row.vehicle.id]);
  }

  protected clearFilters(): void {
    this.query.set('');
    this.documentFilter.set('all');
    this.statusFilter.set('all');
  }

  protected renew(row: DocumentRow): void {
    const tachograph = row.owner === 'vehicle' && row.doc.kind === 'tachograph';
    const who = row.owner === 'vehicle' ? row.vehicle.plate : 'Company';
    this.dialog
      .open<RenewDialog, RenewDialogData, RenewResult>(RenewDialog, {
        data: {
          plate: who,
          document: row.doc.label,
          current: row.doc.date,
          tracksDone: tachograph,
          // Tachographs are inspected every 2 years.
          suggestedDays: tachograph ? 730 : undefined,
        },
        width: '480px',
        maxWidth: '95vw',
      })
      .afterClosed()
      .subscribe(async (result) => {
        if (!result) return;
        try {
          if (row.owner === 'vehicle') await this.store.setExpiry(row.vehicle.id, row.doc.kind, result.expiry, result.doneOn);
          else await this.company.setExpiry(row.companyId, result.expiry);
          this.snackBar.open(`${row.doc.label} (${who}) renewed`, undefined, { duration: 2500 });
        } catch (e) {
          this.snackBar.open(e instanceof Error ? e.message : 'The date could not be saved.', 'Close');
        }
      });
  }
}

/** "Upcoming" is the due status: expires today or within the next 30 days. */
function matchesStatus(row: DocumentRow, status: StatusFilter): boolean {
  return status === 'all' || row.doc.status === status;
}

function filterOf(row: DocumentRow): Exclude<DocumentFilter, 'all'> {
  return row.owner === 'company' ? 'company' : row.doc.kind;
}
