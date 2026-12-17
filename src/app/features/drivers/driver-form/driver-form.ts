import { Component, ElementRef, computed, effect, inject, input, signal } from '@angular/core';
import { FormControl, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatSnackBar } from '@angular/material/snack-bar';
import { PageState } from '../../../shared/page-state/page-state';
import { phoneValidator } from '../../../shared/validators';
import { VehiclesStore } from '../../vehicles/vehicles.store';
import { Driver, DriverInput, DriversStore, MAX_PHONES, driverName } from '../drivers.store';

@Component({
  selector: 'app-driver-form',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatSelectModule,
    MatSlideToggleModule,
    PageState,
  ],
  templateUrl: './driver-form.html',
})
export class DriverForm {
  /** From the route: present on /drivers/:id/edit, absent on /drivers/new. */
  readonly id = input<string>();

  private readonly fb = inject(NonNullableFormBuilder);
  private readonly router = inject(Router);
  private readonly snackBar = inject(MatSnackBar);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly vehicles = inject(VehiclesStore);
  protected readonly store = inject(DriversStore);

  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly maxPhones = MAX_PHONES;

  protected readonly form = this.fb.group({
    firstName: ['', [Validators.required, Validators.maxLength(40)]],
    lastName: ['', [Validators.required, Validators.maxLength(40)]],
    phones: this.fb.array<FormControl<string>>([this.phoneControl()]),
    tractorId: this.fb.control<string | null>(null),
    active: [true],
  });

  protected readonly isEdit = computed(() => !!this.id());
  protected readonly existing = computed<Driver | undefined>(() => {
    this.store.items();
    const id = this.id();
    return id ? this.store.byId(id) : undefined;
  });

  /** Tractors with the active drivers already on them (other than this one). */
  protected readonly tractorOptions = computed(() => {
    this.vehicles.items();
    this.store.items();
    return this.vehicles.tractors().map((t) => ({
      id: t.id,
      plate: t.plate,
      drivers: this.store
        .forTractor(t.id)
        .filter((d) => d.id !== this.id())
        .map(driverName)
        .join(', '),
    }));
  });

  private patched = false;

  constructor() {
    this.store.load();
    this.vehicles.load();
    effect(() => {
      const driver = this.existing();
      if (driver && !this.patched) {
        this.patched = true;
        this.fill(driver);
      }
    });
  }

  protected get phones() {
    return this.form.controls.phones;
  }

  protected addPhone(): void {
    if (this.phones.length < MAX_PHONES) this.phones.push(this.phoneControl());
  }

  protected removePhone(index: number): void {
    this.phones.removeAt(index);
  }

  protected async save(): Promise<void> {
    this.error.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.host.nativeElement.querySelector<HTMLElement>('input.ng-invalid')?.focus();
      return;
    }

    const input: DriverInput = this.form.getRawValue();
    this.saving.set(true);
    try {
      const id = this.id();
      const saved = id ? await this.store.update(id, input) : await this.store.create(input);
      this.form.markAsPristine();
      this.snackBar.open(id ? 'Driver saved' : 'Driver added', undefined, { duration: 2500 });
      await this.router.navigate(['/drivers', saved.id]);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'The driver could not be saved.');
    } finally {
      this.saving.set(false);
    }
  }

  private phoneControl(value = ''): FormControl<string> {
    return this.fb.control(value, phoneValidator);
  }

  private fill(d: Driver): void {
    this.form.patchValue({ firstName: d.firstName, lastName: d.lastName, tractorId: d.tractorId, active: d.active });
    this.phones.clear();
    (d.phones.length ? d.phones : ['']).forEach((p) => this.phones.push(this.phoneControl(p)));
    this.form.markAsPristine();
  }
}
