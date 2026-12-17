import { Component, computed, inject } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { DecimalPipe } from '@angular/common';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { todayIso } from '../../../shared/expiry';
import { OIL_CHANGE_INTERVAL_KM } from '../oil';
import { REPAIR_KIND_LABELS, Repair, RepairInput, RepairKind } from '../vehicle.model';

export interface RepairDialogData {
  vehicleId: string;
  plate: string;
  repair?: Repair;
  /** Defaults for a new entry, e.g. an oil change with the current odometer. */
  kind?: RepairKind;
  odometerKm?: number | null;
}

/** Add or edit one repair. Returns the RepairInput, or undefined when cancelled. */
@Component({
  selector: 'app-repair-dialog',
  imports: [DecimalPipe, ReactiveFormsModule, MatDialogModule, MatButtonModule, MatFormFieldModule, MatInputModule, MatSelectModule],
  template: `
    <h2 mat-dialog-title>{{ data.repair ? 'Edit repair' : 'Add repair' }} · {{ data.plate }}</h2>
    <form [formGroup]="form" (ngSubmit)="save()" novalidate>
      <mat-dialog-content>
        <div class="form-grid">
          <mat-form-field appearance="outline">
            <mat-label>Type of work</mat-label>
            <mat-select formControlName="kind" required>
              @for (kind of kinds; track kind[0]) {
                <mat-option [value]="kind[0]">{{ kind[1] }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>Date</mat-label>
            <input matInput type="date" formControlName="date" required [max]="today" />
            @if (form.controls.date.hasError('required')) {
              <mat-error>Enter the date.</mat-error>
            }
          </mat-form-field>
          <mat-form-field appearance="outline" class="span-2">
            <mat-label>What was done</mat-label>
            <textarea matInput formControlName="description" required rows="3" cdkFocusInitial></textarea>
            @if (form.controls.description.hasError('required')) {
              <mat-error>Describe the work.</mat-error>
            }
          </mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>Odometer (km)</mat-label>
            <input matInput type="number" formControlName="odometerKm" min="0" inputmode="numeric" [required]="isOil()" />
            @if (nextOilKm(); as next) {
              <mat-hint>Next oil change due at {{ next | number }} km</mat-hint>
            } @else if (isOil()) {
              <mat-hint>Oil is changed every {{ interval | number }} km</mat-hint>
            }
            @if (form.controls.odometerKm.hasError('required')) {
              <mat-error>An oil change needs the odometer reading.</mat-error>
            } @else if (form.controls.odometerKm.hasError('min')) {
              <mat-error>Can't be negative.</mat-error>
            }
          </mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>Workshop / mechanic</mat-label>
            <input matInput formControlName="workshop" />
          </mat-form-field>
        </div>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-button type="button" mat-dialog-close>Cancel</button>
        <button mat-flat-button type="submit">{{ data.repair ? 'Save' : 'Add repair' }}</button>
      </mat-dialog-actions>
    </form>
  `,
})
export class RepairDialog {
  protected readonly data = inject<RepairDialogData>(MAT_DIALOG_DATA);
  private readonly ref = inject<MatDialogRef<RepairDialog, RepairInput>>(MatDialogRef);
  private readonly fb = inject(NonNullableFormBuilder);
  protected readonly today = todayIso();
  protected readonly interval = OIL_CHANGE_INTERVAL_KM;
  protected readonly kinds = Object.entries(REPAIR_KIND_LABELS) as [RepairKind, string][];

  protected readonly form = this.fb.group({
    kind: this.fb.control<RepairKind>(this.data.repair?.kind ?? this.data.kind ?? 'repair'),
    date: [this.data.repair?.date ?? this.today, Validators.required],
    description: [this.data.repair?.description ?? (this.data.kind === 'oil' ? 'Oil change' : ''), [Validators.required, Validators.maxLength(300)]],
    odometerKm: this.fb.control<number | null>(this.data.repair?.odometerKm ?? this.data.odometerKm ?? null, Validators.min(0)),
    workshop: [this.data.repair?.workshop ?? '', Validators.maxLength(80)],
  });

  private readonly kind = toSignal(this.form.controls.kind.valueChanges, { initialValue: this.form.controls.kind.value });
  private readonly odometer = toSignal(this.form.controls.odometerKm.valueChanges, {
    initialValue: this.form.controls.odometerKm.value,
  });
  protected readonly isOil = computed(() => this.kind() === 'oil');
  protected readonly nextOilKm = computed(() => {
    const km = this.odometer();
    return this.isOil() && typeof km === 'number' && km >= 0 ? km + OIL_CHANGE_INTERVAL_KM : null;
  });

  constructor() {
    // The odometer is required only for oil changes.
    const applyRule = (kind: RepairKind) => {
      const c = this.form.controls.odometerKm;
      c.setValidators(kind === 'oil' ? [Validators.required, Validators.min(0)] : Validators.min(0));
      c.updateValueAndValidity();
    };
    applyRule(this.form.controls.kind.value);
    this.form.controls.kind.valueChanges.pipe(takeUntilDestroyed()).subscribe(applyRule);
  }

  protected save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    this.ref.close({
      vehicleId: this.data.vehicleId,
      kind: v.kind,
      date: v.date,
      description: v.description,
      odometerKm: v.odometerKm ?? null,
      workshop: v.workshop,
    });
  }
}
