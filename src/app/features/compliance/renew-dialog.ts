import { Component, computed, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, NonNullableFormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { addDays, expiryText, isoInDays, todayIso } from '../../shared/expiry';

export interface RenewDialogData {
  plate: string;
  /** e.g. "CMR insurance" */
  document: string;
  /** The current expiry date, if any. */
  current: string | null;
  /** Tachograph: also ask when the inspection was done; the days are counted from that date. */
  tracksDone?: boolean;
  /** Suggested number of days, e.g. 730 for a tachograph (inspected every 2 years). */
  suggestedDays?: number;
}

export interface RenewResult {
  /** The new expiry date ("YYYY-MM-DD"). */
  expiry: string;
  /** Tachograph only: when the inspection was done. */
  doneOn?: string;
}

/** Common validity periods, one click each. */
const PRESETS = [
  { days: 30, label: '30 days' },
  { days: 180, label: '6 months' },
  { days: 365, label: '1 year' },
  { days: 730, label: '2 years' },
];

/** Not before today: a renewed document can't already be expired. */
function notInPast(control: AbstractControl<string>): ValidationErrors | null {
  return control.value && control.value < todayIso() ? { past: true } : null;
}

/** Not after today: an inspection that was done can't be in the future. */
function notInFuture(control: AbstractControl<string>): ValidationErrors | null {
  return control.value && control.value > todayIso() ? { future: true } : null;
}

/**
 * Renew one document: enter how many days it is valid from today, or the date it expires.
 * For the tachograph, also when the inspection was done (the days count from then).
 * Returns a RenewResult, or undefined when cancelled.
 */
@Component({
  selector: 'app-renew-dialog',
  imports: [DatePipe, ReactiveFormsModule, MatDialogModule, MatButtonModule, MatButtonToggleModule, MatFormFieldModule, MatInputModule],
  template: `
    <h2 mat-dialog-title>Renew {{ data.document }} · {{ data.plate }}</h2>
    <form [formGroup]="form" (ngSubmit)="save()" novalidate>
      <mat-dialog-content>
        <p class="current">
          {{ data.tracksDone ? 'Next inspection due now:' : 'Expires now:' }}
          @if (data.current) {
            <strong>{{ data.current | date: 'd MMM y' }}</strong> ({{ currentText }})
          } @else {
            <strong>no date entered</strong>
          }
        </p>

        @if (data.tracksDone) {
          <mat-form-field appearance="outline">
            <mat-label>Inspection done on</mat-label>
            <input matInput type="date" formControlName="doneOn" [max]="today" required />
            @if (form.controls.doneOn.hasError('future')) {
              <mat-error>Can't be in the future.</mat-error>
            } @else if (form.controls.doneOn.invalid) {
              <mat-error>Enter the date it was done.</mat-error>
            }
          </mat-form-field>
        }

        <mat-button-toggle-group formControlName="mode" aria-label="How to enter the new expiry" hideSingleSelectionIndicator class="mode">
          <mat-button-toggle value="days">Valid for (days)</mat-button-toggle>
          <mat-button-toggle value="date">Expires on (date)</mat-button-toggle>
        </mat-button-toggle-group>

        @if (mode() === 'days') {
          <mat-form-field appearance="outline">
            <mat-label>Valid for</mat-label>
            <input matInput type="number" formControlName="days" min="1" max="3650" step="1" inputmode="numeric" cdkFocusInitial />
            <span matTextSuffix>days</span>
            <mat-hint>Counted from {{ data.tracksDone ? 'the inspection date' : 'today' }}.</mat-hint>
            @if (form.controls.days.invalid) {
              <mat-error>Whole days, from 1 to 3,650.</mat-error>
            }
          </mat-form-field>
          <div class="presets" role="group" aria-label="Common periods">
            @for (p of presets; track p.days) {
              <button mat-stroked-button type="button" (click)="form.controls.days.setValue(p.days)" [class.chosen]="value().days === p.days">
                {{ p.label }}
              </button>
            }
          </div>
        } @else {
          <mat-form-field appearance="outline">
            <mat-label>{{ data.tracksDone ? 'Next inspection on' : 'Expires on' }}</mat-label>
            <input matInput type="date" formControlName="date" [min]="today" cdkFocusInitial />
            @if (form.controls.date.hasError('past')) {
              <mat-error>Can't be in the past.</mat-error>
            } @else if (form.controls.date.invalid) {
              <mat-error>Enter the date.</mat-error>
            }
          </mat-form-field>
        }

        <p class="result" aria-live="polite">
          @if (newDate(); as d) {
            {{ data.tracksDone ? 'Next inspection' : 'New expiry' }}: <strong>{{ d | date: 'EEE d MMM y' }}</strong>
          } @else {
            Enter {{ mode() === 'days' ? 'the number of days' : 'the date' }} to see the new expiry.
          }
        </p>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-button type="button" mat-dialog-close>Cancel</button>
        <button mat-flat-button type="submit" [disabled]="!newDate()">Save</button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    .current {
      margin: 0 0 16px;
    }
    .mode {
      margin-bottom: 16px;
    }
    mat-form-field {
      width: 100%;
    }
    .presets {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin: 4px 0 8px;
    }
    .presets .chosen {
      background: var(--mat-sys-secondary-container);
      color: var(--mat-sys-on-secondary-container);
    }
    .result {
      margin: 16px 0 0;
      padding: 12px;
      border-radius: 8px;
      background: var(--mat-sys-surface-container);
    }
  `,
})
export class RenewDialog {
  protected readonly data = inject<RenewDialogData>(MAT_DIALOG_DATA);
  private readonly ref = inject<MatDialogRef<RenewDialog, RenewResult>>(MatDialogRef);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly presets = PRESETS;
  protected readonly today = todayIso();
  protected readonly currentText = expiryText(this.data.current).toLowerCase();

  protected readonly form = this.fb.group({
    mode: this.fb.control<'days' | 'date'>('days'),
    doneOn: [todayIso(), this.data.tracksDone ? [Validators.required, notInFuture] : []],
    days: this.fb.control<number | null>(this.data.suggestedDays ?? null, [Validators.required, Validators.min(1), Validators.max(3650), Validators.pattern(/^\d+$/)]),
    date: ['', [Validators.required, notInPast]],
  });

  protected readonly value = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });
  protected readonly mode = computed(() => this.value().mode);

  /** The expiry date that will be saved, or null while the input is incomplete. */
  protected readonly newDate = computed(() => {
    const v = this.value();
    if (this.data.tracksDone && this.form.controls.doneOn.invalid) return null;
    if (v.mode === 'days') {
      if (!this.form.controls.days.valid || !v.days) return null;
      return this.data.tracksDone ? addDays(v.doneOn!, v.days) : isoInDays(v.days);
    }
    if (!this.form.controls.date.valid || !v.date) return null;
    // The next inspection comes after the last one.
    return this.data.tracksDone && v.date <= v.doneOn! ? null : v.date;
  });

  protected save(): void {
    const expiry = this.newDate();
    if (!expiry) {
      this.form.markAllAsTouched();
      return;
    }
    this.ref.close(this.data.tracksDone ? { expiry, doneOn: this.form.controls.doneOn.value } : { expiry });
  }
}
