import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormControl, NonNullableFormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { Place } from '../../../core/data/places';
import { formatDateTime, fromLocalInput, toLocalInput } from '../../../shared/datetime';
import { PlaceControl, PlaceField, placeFromList } from '../../../shared/place-field/place-field';
import { EVENT_ICONS, EVENT_LABELS, Load, NEXT_EVENTS, RoadEvent, RoadEventInput, RoadEventKind, needsPlace } from '../load.model';
import { LoadsStore } from '../loads.store';

export interface RoadEventDialogData {
  load: Load;
  kind: RoadEventKind;
  /** Pre-filled place, e.g. the last known position or the unloading city. */
  place?: Place | null;
  /** Set when correcting an update that was already recorded: its kind stays as it is. */
  event?: RoadEvent;
}

/** Records one road update, or corrects one. Saves it itself and closes with the saved event, or undefined when cancelled. */
@Component({
  selector: 'app-road-event-dialog',
  imports: [ReactiveFormsModule, MatDialogModule, MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule, MatSelectModule, PlaceField],
  template: `
    <h2 mat-dialog-title>{{ data.event ? 'Correct an update of' : 'Update' }} {{ data.load.reference }}</h2>
    <form [formGroup]="form" (ngSubmit)="save()" novalidate>
      <mat-dialog-content>
        <div class="form-grid">
          <mat-form-field appearance="outline" class="span-2">
            <mat-label>What happened</mat-label>
            <mat-select formControlName="kind" required>
              @for (kind of kinds; track kind) {
                <mat-option [value]="kind"><mat-icon>{{ icons[kind] }}</mat-icon>{{ labels[kind] }}</mat-option>
              }
            </mat-select>
            @if (data.event) {
              <mat-hint>To change this, undo the update and record the right one.</mat-hint>
            }
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>When</mat-label>
            <input matInput type="datetime-local" formControlName="at" required [max]="maxTime" />
            @if (previousAt) {
              <mat-hint>Previous update: {{ previous }}</mat-hint>
            }
            @if (form.controls.at.hasError('required')) {
              <mat-error>Enter the time.</mat-error>
            } @else if (form.controls.at.hasError('beforePrevious')) {
              <mat-error>Earlier than the previous update ({{ previous }}).</mat-error>
            } @else if (form.controls.at.hasError('afterNext')) {
              <mat-error>Later than the next update ({{ next }}).</mat-error>
            } @else if (form.controls.at.hasError('future')) {
              <mat-error>That is in the future.</mat-error>
            }
          </mat-form-field>

          <app-place-field
            [control]="place"
            [label]="placeNeeded() ? 'Where (city)' : 'Where (city, optional)'"
            [required]="placeNeeded()"
            hint="The nearest city is enough."
          />

          <mat-form-field appearance="outline" class="span-2">
            <mat-label>Note (optional)</mat-label>
            <input matInput formControlName="note" maxlength="200" placeholder="e.g. Queue of about 2 hours" />
          </mat-form-field>
        </div>
        @if (error()) {
          <p class="form-error" role="alert">{{ error() }}</p>
        }
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-button type="button" mat-dialog-close>Cancel</button>
        <button mat-flat-button type="submit" [disabled]="saving()">{{ saving() ? 'Saving…' : 'Save update' }}</button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    app-place-field {
      grid-column: span 1;
    }
    mat-option mat-icon {
      margin-right: 8px;
    }
  `,
})
export class RoadEventDialog {
  protected readonly data = inject<RoadEventDialogData>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<RoadEventDialog>);
  private readonly store = inject(LoadsStore);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly kinds = this.data.event ? [this.data.event.kind] : NEXT_EVENTS[this.data.load.phase];
  protected readonly labels = EVENT_LABELS;
  protected readonly icons = EVENT_ICONS;
  /** The updates around this one; the time has to stay between them. */
  private readonly around = this.data.event ? this.store.events.neighbours(this.data.event) : undefined;
  protected readonly previousAt = this.around ? this.around.previous?.at : this.data.load.lastEventAt;
  protected readonly previous = formatDateTime(this.previousAt);
  protected readonly next = formatDateTime(this.around?.next?.at);
  protected readonly maxTime = toLocalInput(new Date(Date.now() + 5 * 60_000));

  protected readonly place: PlaceControl = new FormControl<Place | string | null>(this.data.event?.place ?? this.data.place ?? null, placeFromList);
  protected readonly form = this.fb.group({
    kind: this.fb.control<RoadEventKind>({ value: this.data.kind, disabled: !!this.data.event }, Validators.required),
    at: this.fb.control(toLocalInput(this.data.event?.at ?? new Date()), [Validators.required, this.timeCheck()]),
    note: this.fb.control(this.data.event?.note ?? ''),
  });

  private readonly kind = toSignal(this.form.controls.kind.valueChanges, { initialValue: this.data.kind });
  protected readonly placeNeeded = computed(() => needsPlace(this.kind()));
  protected readonly saving = signal(false);
  protected readonly error = signal('');

  constructor() {
    this.form.controls.kind.valueChanges.subscribe(() => this.syncPlaceRule());
    this.syncPlaceRule();
  }

  private syncPlaceRule(): void {
    this.place.setValidators(this.placeNeeded() ? [Validators.required, placeFromList] : placeFromList);
    this.place.updateValueAndValidity();
  }

  private timeCheck() {
    const previous = this.previousAt ? Date.parse(this.previousAt) : null;
    const next = this.around?.next ? Date.parse(this.around.next.at) : null;
    return (control: AbstractControl<string>): ValidationErrors | null => {
      const iso = fromLocalInput(control.value);
      if (!iso) return null;
      const t = Date.parse(iso);
      // datetime-local has whole minutes, so compare to the minute.
      if (previous !== null && t < Math.floor(previous / 60_000) * 60_000) return { beforePrevious: true };
      if (next !== null && t > next) return { afterNext: true };
      if (t > Date.now() + 5 * 60_000) return { future: true };
      return null;
    };
  }

  protected async save(): Promise<void> {
    this.form.markAllAsTouched();
    this.place.markAsTouched();
    if (this.form.invalid || this.place.invalid) return;
    this.saving.set(true);
    this.error.set('');
    const v = this.form.getRawValue();
    const event = this.data.event;
    let at = fromLocalInput(v.at)!;
    // The input has whole minutes: an unchanged time keeps its seconds.
    if (event && v.at === toLocalInput(event.at)) at = event.at;
    // Same minute as the previous update: keep the order by using the later instant.
    else if (this.previousAt && Date.parse(at) < Date.parse(this.previousAt)) at = this.previousAt;
    const input: RoadEventInput = {
      kind: v.kind,
      at,
      place: typeof this.place.value === 'object' ? this.place.value : null,
      note: v.note,
    };
    try {
      this.ref.close(await (event ? this.store.correctEvent(event.id, input) : this.store.recordEvent(this.data.load.id, input)));
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'The update could not be saved.');
      this.saving.set(false);
    }
  }
}
