import { Component, computed, inject } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { AuthService } from '../../../core/auth/auth.service';
import { PageState } from '../../../shared/page-state/page-state';
import { OIL_CHANGE_INTERVAL_KM, OIL_DUE_SOON_KM, OIL_STATUS_LABELS, OilInfo, OilStatus, byUrgency, oilInfo } from '../oil';
import { RepairDialog, RepairDialogData } from '../repair-dialog/repair-dialog';
import { RepairInput, tracksRepairs, vehicleTitle } from '../vehicle.model';
import { RepairsStore, VehiclesStore } from '../vehicles.store';

const TICK_STEP_KM = 20_000;

/**
 * Oil changes across our own tractors (/oil-changes): a bar per tractor showing km driven since its
 * last oil change against the 60,000 km limit, plus the same numbers as a table.
 * Subcontractor vehicles are left out: their servicing is not our responsibility.
 */
@Component({
  selector: 'app-oil-changes',
  imports: [DatePipe, DecimalPipe, RouterLink, MatButtonModule, MatIconModule, MatTooltipModule, PageState],
  templateUrl: './oil-changes.html',
  styleUrl: './oil-changes.scss',
})
export class OilChanges {
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  protected readonly vehicles = inject(VehiclesStore);
  protected readonly repairs = inject(RepairsStore);
  /** Maintenance and admins log oil changes. */
  protected readonly canEdit = inject(AuthService).canEditVehicles;

  protected readonly interval = OIL_CHANGE_INTERVAL_KM;
  protected readonly dueSoon = OIL_DUE_SOON_KM;
  protected readonly statusLabels = OIL_STATUS_LABELS;
  protected readonly icons: Record<OilStatus, string> = { ok: 'check_circle', due: 'schedule', overdue: 'error', unknown: 'help' };
  /** Table pills reuse the app's shared pill colours. */
  protected readonly pillClass: Record<OilStatus, string> = { ok: 'ok', due: 'due', overdue: 'expired', unknown: 'missing' };
  protected readonly vehicleTitle = vehicleTitle;

  protected readonly loading = computed(() => this.vehicles.loading() || this.repairs.loading());
  protected readonly failed = computed(() => this.vehicles.status() === 'error' || this.repairs.status() === 'error');

  protected readonly rows = computed<OilInfo[]>(() => {
    const repairs = this.repairs.items();
    return this.vehicles
      .items()
      .filter((v) => v.type === 'tractor' && tracksRepairs(v))
      .map((v) => oilInfo(v, repairs))
      .sort(byUrgency);
  });

  protected readonly counts = computed(() => {
    const count = (s: OilStatus) => this.rows().filter((r) => r.status === s).length;
    return { overdue: count('overdue'), due: count('due'), ok: count('ok'), unknown: count('unknown') };
  });

  /** Axis end: a round number past both the limit and the longest bar. */
  protected readonly scaleMax = computed(() => {
    const longest = Math.max(0, ...this.rows().map((r) => r.kmSince ?? 0));
    return Math.ceil(Math.max(OIL_CHANGE_INTERVAL_KM * 1.15, longest) / TICK_STEP_KM) * TICK_STEP_KM;
  });
  protected readonly ticks = computed(() => {
    const ticks: number[] = [];
    for (let km = 0; km <= this.scaleMax(); km += TICK_STEP_KM) ticks.push(km);
    return ticks;
  });

  constructor() {
    this.vehicles.load();
    this.repairs.load();
  }

  protected pct(km: number): string {
    return `${Math.min(100, (km / this.scaleMax()) * 100)}%`;
  }

  /** "12,400 km left", "Overdue by 7,900 km", "No oil change logged" */
  protected statusText(r: OilInfo): string {
    if (r.remainingKm === null) return r.currentKm === null ? 'No odometer reading' : OIL_STATUS_LABELS.unknown;
    const km = Math.abs(r.remainingKm).toLocaleString('en');
    return r.remainingKm < 0 ? `Overdue by ${km} km` : `${km} km left`;
  }

  protected logOilChange(r: OilInfo): void {
    this.dialog
      .open<RepairDialog, RepairDialogData, RepairInput>(RepairDialog, {
        data: { vehicleId: r.vehicle.id, plate: r.vehicle.plate, kind: 'oil', odometerKm: r.currentKm },
        width: '560px',
        maxWidth: '95vw',
      })
      .afterClosed()
      .subscribe(async (input) => {
        if (!input) return;
        try {
          await this.repairs.create(input);
          this.snackBar.open(`Oil change logged for ${r.vehicle.plate}`, undefined, { duration: 2500 });
        } catch (e) {
          this.snackBar.open(e instanceof Error ? e.message : 'The oil change could not be saved.', 'Close');
        }
      });
  }
}
