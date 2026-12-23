import { Component, ElementRef, computed, effect, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { addDays } from '../../../shared/expiry';
import { PageState } from '../../../shared/page-state/page-state';
import { LICENSE_KIND_LABELS, LicenseKind, Ownership, TRAILER_KIND_LABELS, TrailerKind, Vehicle, VehicleInput, VehicleType } from '../vehicle.model';
import { VehiclesStore } from '../vehicles.store';

const THIS_YEAR = new Date().getFullYear();
/** Tachographs are inspected every 2 years. */
const TACHOGRAPH_DAYS = 730;

@Component({
  selector: 'app-vehicle-form',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatButtonModule,
    MatButtonToggleModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatSelectModule,
    PageState,
  ],
  templateUrl: './vehicle-form.html',
  styles: `
    .sub-title {
      font: var(--mat-sys-title-small);
      margin: 8px 0 10px;
    }
  `,
})
export class VehicleForm {
  /** From the route: present on /vehicles/:id/edit, absent on /vehicles/new. */
  readonly id = input<string>();

  private readonly fb = inject(NonNullableFormBuilder);
  private readonly router = inject(Router);
  private readonly snackBar = inject(MatSnackBar);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly store = inject(VehiclesStore);

  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly maxYear = THIS_YEAR + 1;
  protected readonly trailerKinds = Object.entries(TRAILER_KIND_LABELS) as [TrailerKind, string][];
  protected readonly licenseKinds = Object.entries(LICENSE_KIND_LABELS) as [LicenseKind, string][];

  protected readonly form = this.fb.group({
    type: this.fb.control<VehicleType>('tractor'),
    ownership: this.fb.control<Ownership>('own'),
    subcontractor: [''],
    plate: ['', [Validators.required, Validators.maxLength(15)]],
    vin: ['', Validators.pattern(/^[A-Za-z0-9]{11,17}$/)],
    year: this.fb.control<number | null>(null, [Validators.min(1980), Validators.max(THIS_YEAR + 1)]),
    make: ['', Validators.maxLength(40)],
    model: ['', Validators.maxLength(40)],
    color: ['', Validators.maxLength(30)],
    odometerKm: this.fb.control<number | null>(null, Validators.min(0)),
    trailerKind: this.fb.control<TrailerKind | null>(null),
    tractorId: this.fb.control<string | null>(null),
    registrationExpiry: [''],
    cmrExpiry: [''],
    extinguisherExpiry: [''],
    licenseKind: this.fb.control<LicenseKind | null>(null),
    licenseExpiry: [''],
    tachographDate: [''],
    tachographExpiry: [''],
  });

  protected readonly type = toSignal(this.form.controls.type.valueChanges, { initialValue: this.form.controls.type.value });
  protected readonly ownership = toSignal(this.form.controls.ownership.valueChanges, {
    initialValue: this.form.controls.ownership.value,
  });

  protected readonly isEdit = computed(() => !!this.id());
  protected readonly existing = computed<Vehicle | undefined>(() => {
    this.store.items();
    const id = this.id();
    return id ? this.store.byId(id) : undefined;
  });

  /** Tractors a trailer can be coupled to, with the trailer each one pulls now. */
  protected readonly tractorOptions = computed(() => {
    this.store.items();
    return this.store.tractors().map((t) => {
      const current = this.store.trailerOf(t.id);
      return { id: t.id, plate: t.plate, pulls: current && current.id !== this.id() ? current.plate : '' };
    });
  });

  private patched = false;

  constructor() {
    this.store.load();

    // Fields that are only required in some cases.
    this.form.controls.ownership.valueChanges.pipe(takeUntilDestroyed()).subscribe((o) => {
      const c = this.form.controls.subcontractor;
      c.setValidators(o === 'subcontractor' ? [Validators.required, Validators.maxLength(80)] : null);
      c.updateValueAndValidity();
    });
    this.form.controls.type.valueChanges.pipe(takeUntilDestroyed()).subscribe((t) => {
      const c = this.form.controls.trailerKind;
      c.setValidators(t === 'trailer' ? Validators.required : null);
      if (t === 'trailer' && !c.value) c.setValue('standard');
      c.updateValueAndValidity();
    });

    // A new tachograph inspection date suggests the next one 2 years later, if none is entered yet.
    this.form.controls.tachographDate.valueChanges.pipe(takeUntilDestroyed()).subscribe((done) => {
      const next = this.form.controls.tachographExpiry;
      if (done && /^\d{4}-\d{2}-\d{2}$/.test(done) && (!next.value || next.value <= done)) {
        next.setValue(addDays(done, TACHOGRAPH_DAYS));
      }
    });

    effect(() => {
      const vehicle = this.existing();
      if (vehicle && !this.patched) {
        this.patched = true;
        this.fill(vehicle);
      }
    });
  }

  protected async save(): Promise<void> {
    this.error.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.host.nativeElement.querySelector<HTMLElement>('input.ng-invalid, mat-select.ng-invalid')?.focus();
      return;
    }

    const v = this.form.getRawValue();
    const input: VehicleInput = {
      ...v,
      registrationExpiry: v.registrationExpiry || null,
      cmrExpiry: v.cmrExpiry || null,
      extinguisherExpiry: v.extinguisherExpiry || null,
      licenseKind: v.licenseKind || null,
      licenseExpiry: v.licenseExpiry || null,
      tachographDate: v.tachographDate || null,
      tachographExpiry: v.tachographExpiry || null,
    };

    this.saving.set(true);
    try {
      const id = this.id();
      const saved = id ? await this.store.update(id, input) : await this.store.create(input);
      this.form.markAsPristine();
      this.snackBar.open(id ? 'Vehicle saved' : 'Vehicle added', undefined, { duration: 2500 });
      await this.router.navigate(['/vehicles', saved.id]);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'The vehicle could not be saved.');
    } finally {
      this.saving.set(false);
    }
  }

  private fill(v: Vehicle): void {
    this.form.patchValue({
      ...v,
      registrationExpiry: v.registrationExpiry ?? '',
      cmrExpiry: v.cmrExpiry ?? '',
      extinguisherExpiry: v.extinguisherExpiry ?? '',
      licenseExpiry: v.licenseExpiry ?? '',
      tachographDate: v.tachographDate ?? '',
      tachographExpiry: v.tachographExpiry ?? '',
    });
    this.form.markAsPristine();
  }
}
