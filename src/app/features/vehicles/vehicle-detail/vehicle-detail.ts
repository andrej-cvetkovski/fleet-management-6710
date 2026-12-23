import { Component, computed, inject, input } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { expiryText } from '../../../shared/expiry';
import { confirmAction } from '../../../shared/confirm-dialog/confirm-dialog';
import { PageState } from '../../../shared/page-state/page-state';
import { DriversStore } from '../../drivers/drivers.store';
import { PHASE_LABELS } from '../../loads/load.model';
import { LoadsStore } from '../../loads/loads.store';
import { RepairDialog, RepairDialogData } from '../repair-dialog/repair-dialog';
import { OIL_STATUS_LABELS, OilInfo, OilStatus, oilInfo } from '../oil';
import {
  OWNERSHIP_LABELS,
  REPAIR_KIND_LABELS,
  Repair,
  RepairInput,
  TRAILER_KIND_LABELS,
  VEHICLE_TYPE_LABELS,
  tracksRepairs,
  vehicleDocuments,
  vehicleTitle,
} from '../vehicle.model';
import { RepairsStore, VehiclesStore } from '../vehicles.store';

@Component({
  selector: 'app-vehicle-detail',
  imports: [DatePipe, DecimalPipe, RouterLink, MatButtonModule, MatIconModule, MatTooltipModule, PageState],
  templateUrl: './vehicle-detail.html',
  styleUrl: './vehicle-detail.scss',
})
export class VehicleDetail {
  /** From the route, /vehicles/:id */
  readonly id = input.required<string>();

  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly router = inject(Router);
  private readonly drivers = inject(DriversStore);
  private readonly loads = inject(LoadsStore);
  /** Maintenance and admins add, edit and delete vehicles and repairs; everyone else only views. */
  protected readonly canEdit = inject(AuthService).canEditVehicles;
  protected readonly store = inject(VehiclesStore);
  protected readonly repairsStore = inject(RepairsStore);

  protected readonly typeLabels = VEHICLE_TYPE_LABELS;
  protected readonly ownershipLabels = OWNERSHIP_LABELS;
  protected readonly trailerKindLabels = TRAILER_KIND_LABELS;
  protected readonly expiryText = expiryText;
  protected readonly kindLabels = REPAIR_KIND_LABELS;
  protected readonly tracksRepairs = tracksRepairs;
  /** Oil status reuses the shared pill colours. */
  protected readonly oilPillClass: Record<OilStatus, string> = { ok: 'ok', due: 'due', overdue: 'expired', unknown: 'missing' };

  protected readonly vehicle = computed(() => {
    this.store.items();
    return this.store.byId(this.id());
  });
  protected readonly title = computed(() => {
    const v = this.vehicle();
    return v ? vehicleTitle(v) : '';
  });
  protected readonly documents = computed(() => {
    const v = this.vehicle();
    return v ? vehicleDocuments(v) : [];
  });
  /** For a tractor: its trailer. For a trailer: its tractor. */
  protected readonly coupled = computed(() => {
    this.store.items();
    const v = this.vehicle();
    if (!v) return undefined;
    return v.type === 'tractor' ? this.store.trailerOf(v.id) : this.store.byId(v.tractorId);
  });
  protected readonly assignedDrivers = computed(() => {
    this.drivers.items();
    const v = this.vehicle();
    const tractorId = v?.type === 'tractor' ? v.id : v?.tractorId;
    return tractorId ? this.drivers.forTractor(tractorId) : [];
  });
  protected readonly repairs = computed(() => {
    this.repairsStore.items();
    return this.repairsStore.forVehicle(this.id());
  });
  /** Oil-change status, for own tractors only. */
  protected readonly oil = computed<OilInfo | undefined>(() => {
    const v = this.vehicle();
    if (!v || v.type !== 'tractor' || !tracksRepairs(v)) return undefined;
    return oilInfo(v, this.repairsStore.items());
  });

  protected oilText(o: OilInfo): string {
    if (o.remainingKm === null) return OIL_STATUS_LABELS[o.status];
    const km = Math.abs(o.remainingKm).toLocaleString('en');
    return o.remainingKm < 0 ? `Overdue by ${km} km` : `${km} km left`;
  }

  constructor() {
    this.store.load();
    this.repairsStore.load();
    this.drivers.load();
    this.loads.load();
  }

  protected deleteVehicle(): void {
    const v = this.vehicle();
    if (!v) return;
    const field = v.type === 'tractor' ? 'tractorId' : 'trailerId';
    const openLoad = this.loads.currentFor(field, v.id);
    const repairs = this.repairs().length;
    const notes = [
      openLoad ? `It is on load ${openLoad.reference} (${PHASE_LABELS[openLoad.phase].toLowerCase()}), which will be left without a ${v.type}.` : '',
      repairs ? `Its ${repairs} logged repair${repairs === 1 ? '' : 's'} will be deleted too.` : '',
      'Invoices keep the plate. This cannot be undone.',
    ];
    confirmAction(this.dialog, {
      title: `Delete ${v.plate}?`,
      message: notes.filter(Boolean).join(' '),
      confirm: 'Delete vehicle',
    }).subscribe(async (ok) => {
      if (!ok) return;
      try {
        await this.store.remove(v.id);
        // The database cleared this vehicle from repairs, drivers and loads: refresh them.
        this.repairsStore.load(true);
        this.drivers.load(true);
        this.loads.load(true);
        this.snackBar.open(`${v.plate} deleted`, undefined, { duration: 2500 });
        await this.router.navigateByUrl('/vehicles');
      } catch (e) {
        this.snackBar.open(e instanceof Error ? e.message : 'The vehicle could not be deleted.', 'Close');
      }
    });
  }

  protected openRepair(repair?: Repair): void {
    const v = this.vehicle();
    if (!v) return;
    this.dialog
      .open<RepairDialog, RepairDialogData, RepairInput>(RepairDialog, {
        data: { vehicleId: v.id, plate: v.plate, repair },
        width: '560px',
        maxWidth: '95vw',
      })
      .afterClosed()
      .subscribe(async (input) => {
        if (!input) return;
        try {
          if (repair) await this.repairsStore.update(repair.id, input);
          else await this.repairsStore.create(input);
          this.snackBar.open(repair ? 'Repair updated' : 'Repair added', undefined, { duration: 2500 });
        } catch (e) {
          this.snackBar.open(e instanceof Error ? e.message : 'The repair could not be saved.', 'Close');
        }
      });
  }

  protected deleteRepair(repair: Repair): void {
    confirmAction(this.dialog, {
      title: 'Delete this repair?',
      message: `"${repair.description}" will be removed from the repair log.`,
      confirm: 'Delete',
    }).subscribe(async (ok) => {
      if (!ok) return;
      await this.repairsStore.remove(repair.id);
      this.snackBar.open('Repair deleted', undefined, { duration: 2500 });
    });
  }
}
