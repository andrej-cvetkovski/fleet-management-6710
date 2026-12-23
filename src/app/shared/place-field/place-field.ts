import { Component, computed, inject, input, signal } from '@angular/core';
import { AbstractControl, FormControl, ReactiveFormsModule, ValidationErrors } from '@angular/forms';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { countryName } from '../../core/data/locations';
import { Place, PlacesService, placeLabel } from '../../core/data/places';

export type PlaceControl = FormControl<Place | string | null>;

/** The value must be a city picked from the suggestions, not just typed text. */
export function placeFromList(control: AbstractControl<Place | string | null>): ValidationErrors | null {
  const value = control.value;
  return !value || typeof value === 'object' ? null : { placeFromList: true };
}

/** A city picker that suggests European cities as you type ("muni" → Munich, Germany). */
@Component({
  selector: 'app-place-field',
  imports: [ReactiveFormsModule, MatAutocompleteModule, MatFormFieldModule, MatIconModule, MatInputModule],
  template: `
    <mat-form-field appearance="outline">
      <mat-label>{{ label() }}</mat-label>
      <mat-icon matPrefix>place</mat-icon>
      <input
        matInput
        [formControl]="control()"
        [matAutocomplete]="auto"
        [required]="required()"
        (focus)="places.load(); $any($event.target).select()"
        (input)="query.set($any($event.target).value)"
        autocomplete="off"
        spellcheck="false"
      />
      <mat-autocomplete #auto="matAutocomplete" [displayWith]="label_" autoActiveFirstOption>
        @if (places.error(); as error) {
          <mat-option disabled>{{ error }}</mat-option>
        } @else if (!places.ready()) {
          <mat-option disabled>Loading the city list…</mat-option>
        } @else {
          @for (place of options(); track $index) {
            <mat-option [value]="place">
              {{ place.city }}
              <span class="place-detail">{{ place.region ? place.region + ', ' : '' }}{{ countryName(place.country) }}</span>
            </mat-option>
          } @empty {
            @if (query().trim()) {
              <mat-option disabled>No city matches. Check the spelling, or add the country: "Neustadt, DE".</mat-option>
            }
          }
        }
      </mat-autocomplete>
      @if (hint()) {
        <mat-hint>{{ hint() }}</mat-hint>
      }
      @if (control().hasError('required')) {
        <mat-error>Pick a city.</mat-error>
      } @else if (control().hasError('placeFromList')) {
        <mat-error>Pick a city from the suggestions.</mat-error>
      }
    </mat-form-field>
  `,
  styles: `
    :host {
      display: block;
    }
    mat-form-field {
      width: 100%;
    }
    .place-detail {
      color: var(--mat-sys-on-surface-variant);
      font-size: 0.85em;
      margin-left: 4px;
    }
  `,
})
export class PlaceField {
  readonly control = input.required<PlaceControl>();
  readonly label = input('City');
  readonly required = input(false);
  readonly hint = input('');

  protected readonly places = inject(PlacesService);
  protected readonly countryName = countryName;
  protected readonly label_ = (p: Place | string | null) => (typeof p === 'string' ? p : placeLabel(p));
  protected readonly query = signal('');
  protected readonly options = computed(() => (this.places.ready() ? this.places.search(this.query()) : []));
}
