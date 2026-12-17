import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { AuthService } from '../../../core/auth/auth.service';
import { PageState } from '../../../shared/page-state/page-state';
import { OWNERSHIP_LABELS, REPAIR_KIND_LABELS, TRAILER_KIND_LABELS, VEHICLE_TYPE_LABELS, tracksRepairs, vehicleTitle } from '../vehicle.model';
import { RepairsStore, VehiclesStore } from '../vehicles.store';

/**
 * Printable repair history of one vehicle (/vehicles/:id/repairs/print).
 * Opens the browser's print dialog by itself, where the user picks the printer and pages.
 */
@Component({
  selector: 'app-repairs-print',
  imports: [DatePipe, DecimalPipe, RouterLink, MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule, PageState],
  templateUrl: './repairs-print.html',
  styleUrl: './repairs-print.scss',
})
export class RepairsPrint {
  readonly id = input.required<string>();

  protected readonly vehicles = inject(VehiclesStore);
  protected readonly repairsStore = inject(RepairsStore);
  protected readonly user = inject(AuthService).user;
  protected readonly typeLabels = VEHICLE_TYPE_LABELS;
  protected readonly ownershipLabels = OWNERSHIP_LABELS;
  protected readonly trailerKindLabels = TRAILER_KIND_LABELS;
  protected readonly kindLabels = REPAIR_KIND_LABELS;
  protected readonly tracksRepairs = tracksRepairs;
  protected readonly printedAt = new Date();

  /** Optional date range ("YYYY-MM-DD"); empty means no limit. */
  protected readonly from = signal('');
  protected readonly to = signal('');

  protected readonly vehicle = computed(() => {
    this.vehicles.items();
    return this.vehicles.byId(this.id());
  });
  protected readonly title = computed(() => {
    const v = this.vehicle();
    return v ? vehicleTitle(v) : '';
  });
  protected readonly ready = computed(() => !this.vehicles.loading() && !this.repairsStore.loading());

  /** Oldest first, like a logbook. */
  protected readonly repairs = computed(() => {
    this.repairsStore.items();
    const from = this.from();
    const to = this.to();
    return this.repairsStore
      .forVehicle(this.id())
      .filter((r) => (!from || r.date >= from) && (!to || r.date <= to))
      .reverse();
  });

  private autoPrinted = false;

  constructor() {
    this.vehicles.load();
    this.repairsStore.load();

    // Open the print dialog once, as soon as the page has its data.
    effect(() => {
      const v = this.vehicle();
      if (this.ready() && v && tracksRepairs(v) && !this.autoPrinted) {
        this.autoPrinted = true;
        setTimeout(() => this.print(), 300);
      }
    });
  }

  protected print(): void {
    window.print();
  }
}
