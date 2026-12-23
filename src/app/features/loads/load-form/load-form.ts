import { Component, ElementRef, computed, effect, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Place } from '../../../core/data/places';
import { fromLocalInput, toLocalInput } from '../../../shared/datetime';
import { PageState } from '../../../shared/page-state/page-state';
import { PlaceControl, PlaceField, placeFromList } from '../../../shared/place-field/place-field';
import { ClientsStore } from '../../clients/clients.store';
import { DriversStore, driverName } from '../../drivers/drivers.store';
import { TRAILER_KIND_LABELS, Vehicle } from '../../vehicles/vehicle.model';
import { VehiclesStore } from '../../vehicles/vehicles.store';
import { Load, LoadInput, PHASE_LABELS, STOP_LABELS, Stop, StopKind } from '../load.model';
import { LoadsStore } from '../loads.store';

type StopGroup = FormGroup<{
  kind: FormControl<StopKind>;
  place: PlaceControl;
  address: FormControl<string>;
  plannedAt: FormControl<string>;
}>;

/** Add a load (/loads/new) or edit one (/loads/:id/edit). Dispatchers and admins only. */
@Component({
  selector: 'app-load-form',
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
    PlaceField,
  ],
  templateUrl: './load-form.html',
  styleUrl: './load-form.scss',
})
export class LoadForm {
  /** From the route, /loads/:id/edit */
  readonly id = input<string>();

  private readonly fb = inject(NonNullableFormBuilder);
  private readonly router = inject(Router);
  private readonly snackBar = inject(MatSnackBar);
  private readonly host: ElementRef<HTMLElement> = inject(ElementRef);
  protected readonly store = inject(LoadsStore);
  protected readonly clients = inject(ClientsStore);
  protected readonly vehicles = inject(VehiclesStore);
  protected readonly drivers = inject(DriversStore);
  protected readonly stopLabels = STOP_LABELS;
  protected readonly trailerKinds = TRAILER_KIND_LABELS;

  protected readonly form = this.fb.group({
    reference: ['', [Validators.required, Validators.maxLength(30)]],
    clientId: ['', Validators.required],
    cargo: ['', Validators.maxLength(120)],
    weightKg: this.fb.control<number | null>(null, [Validators.min(0), Validators.max(60_000)]),
    priceEur: this.fb.control<number | null>(null, Validators.min(0)),
    notes: ['', Validators.maxLength(500)],
    tractorId: [''],
    trailerId: [''],
    driverId: [''],
    stops: this.fb.array<StopGroup>([]),
    start: this.fb.control<'planned' | 'departed'>('planned'),
    departedAt: [toLocalInput(new Date())],
  });

  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly isEdit = computed(() => !!this.id());
  protected readonly loading = computed(
    () => this.store.loading() || this.clients.loading() || this.vehicles.loading() || this.drivers.loading(),
  );
  protected readonly existing = computed<Load | undefined>(() => {
    this.store.items();
    const id = this.id();
    return id ? this.store.byId(id) : undefined;
  });

  private readonly value = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });
  protected readonly start = computed(() => this.value().start);

  protected readonly tractorOptions = computed(() =>
    this.vehicles.tractors().map((t) => ({ id: t.id, plate: t.plate, detail: vehicleDetail(t) })),
  );
  protected readonly trailerOptions = computed(() =>
    this.vehicles
      .vehicles()
      .filter((v) => v.type === 'trailer')
      .map((t) => ({ id: t.id, plate: t.plate, detail: [TRAILER_KIND_LABELS[t.trailerKind ?? 'standard'], t.subcontractor].filter(Boolean).join(' · ') })),
  );
  protected readonly driverOptions = computed(() => {
    const current = this.existing()?.driverId;
    return this.drivers
      .drivers()
      .filter((d) => d.active || d.id === current)
      .map((d) => ({ id: d.id, name: driverName(d), detail: this.vehicles.byId(d.tractorId)?.plate ?? '' }));
  });
  protected readonly isSubcontracted = computed(() => this.vehicles.byId(this.value().tractorId)?.ownership === 'subcontractor');

  /** Soft warnings: a driver or truck already on another open load. Saving is still allowed. */
  protected readonly warnings = computed(() => {
    this.store.items();
    const v = this.value();
    const self = this.id();
    const out: string[] = [];
    const busy = (field: 'driverId' | 'tractorId' | 'trailerId', id: string | undefined, name: string) => {
      const other = this.store.currentFor(field, id, self);
      if (other) out.push(`${name} is already on ${other.reference} (${PHASE_LABELS[other.phase].toLowerCase()}).`);
    };
    const driver = this.drivers.byId(v.driverId);
    if (driver) busy('driverId', v.driverId, driverName(driver));
    busy('tractorId', v.tractorId, this.vehicles.byId(v.tractorId)?.plate ?? '');
    busy('trailerId', v.trailerId, this.vehicles.byId(v.trailerId)?.plate ?? '');
    return out;
  });

  private filled = false;

  constructor() {
    this.store.load();
    this.clients.load();
    this.vehicles.load();
    this.drivers.load();

    // Picking a tractor fills in its trailer and driver; both can still be changed.
    this.form.controls.tractorId.valueChanges.pipe(takeUntilDestroyed()).subscribe((tractorId) => {
      this.form.patchValue({
        trailerId: (tractorId && this.vehicles.trailerOf(tractorId)?.id) || '',
        driverId: (tractorId && this.drivers.forTractor(tractorId)[0]?.id) || '',
      });
    });

    effect(() => {
      if (this.filled || this.loading()) return;
      const load = this.existing();
      if (this.id() && !load) return;
      this.filled = true;
      if (load) this.fill(load);
      else {
        this.addStop('loading');
        this.addStop('unloading');
      }
    });
  }

  get stops(): FormArray<StopGroup> {
    return this.form.controls.stops;
  }

  protected addStop(kind: StopKind, stop?: Stop): void {
    this.stops.push(
      this.fb.group({
        kind: this.fb.control<StopKind>(stop?.kind ?? kind),
        place: new FormControl<Place | string | null>(stop?.place ?? null, [Validators.required, placeFromList]),
        address: this.fb.control(stop?.address ?? '', Validators.maxLength(120)),
        plannedAt: this.fb.control(toLocalInput(stop?.plannedAt)),
      }),
    );
  }

  protected removeStop(index: number): void {
    this.stops.removeAt(index);
  }

  protected moveStop(index: number, by: -1 | 1): void {
    const target = index + by;
    if (target < 0 || target >= this.stops.length) return;
    const stop = this.stops.at(index);
    this.stops.removeAt(index, { emitEvent: false });
    this.stops.insert(target, stop);
  }

  private fill(load: Load): void {
    this.form.patchValue(
      {
        reference: load.reference,
        clientId: load.clientId,
        cargo: load.cargo,
        weightKg: load.weightKg,
        priceEur: load.priceEur,
        notes: load.notes,
        tractorId: load.tractorId ?? '',
        trailerId: load.trailerId ?? '',
        driverId: load.driverId ?? '',
      },
      { emitEvent: false },
    );
    load.stops.forEach((s) => this.addStop(s.kind, s));
    this.form.updateValueAndValidity();
  }

  protected async save(): Promise<void> {
    this.error.set(null);
    const v = this.form.getRawValue();
    const stops: Stop[] = v.stops.map((s) => ({
      kind: s.kind,
      place: s.place as Place,
      address: s.address,
      plannedAt: fromLocalInput(s.plannedAt),
    }));
    if (!stops.some((s) => s.kind === 'loading') || !stops.some((s) => s.kind === 'unloading')) {
      this.error.set('The route needs at least one loading and one unloading place.');
      return;
    }
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.host.nativeElement.querySelector<HTMLElement>('input.ng-invalid, mat-select.ng-invalid')?.focus();
      return;
    }

    const input: LoadInput = {
      reference: v.reference,
      clientId: v.clientId,
      tractorId: v.tractorId || null,
      trailerId: v.trailerId || null,
      driverId: v.driverId || null,
      cargo: v.cargo,
      weightKg: v.weightKg,
      priceEur: v.priceEur,
      stops,
      notes: v.notes,
    };

    this.saving.set(true);
    try {
      const id = this.id();
      const saved = id ? await this.store.update(id, input) : await this.store.create(input);
      if (!id && v.start === 'departed') {
        const at = fromLocalInput(v.departedAt) ?? new Date().toISOString();
        await this.store.recordEvent(saved.id, { kind: 'departed', at, place: stops[0].place, note: '' });
      }
      this.form.markAsPristine();
      this.snackBar.open(id ? 'Load saved' : 'Load added', undefined, { duration: 2500 });
      await this.router.navigate(['/loads', saved.id]);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'The load could not be saved.');
    } finally {
      this.saving.set(false);
    }
  }
}

function vehicleDetail(v: Vehicle): string {
  return [`${v.make} ${v.model}`.trim(), v.subcontractor].filter(Boolean).join(' · ');
}
