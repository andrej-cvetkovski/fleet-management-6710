import { Component, ElementRef, computed, effect, inject, input, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormControl, NonNullableFormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatAutocompleteModule, MatAutocompleteSelectedEvent } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { normalizeForSearch } from '../../../core/data/locations';
import { todayIso } from '../../../shared/expiry';
import { PageState } from '../../../shared/page-state/page-state';
import { Client } from '../../clients/client.model';
import { ClientsStore } from '../../clients/clients.store';
import { Load, PHASE_LABELS, routeText } from '../../loads/load.model';
import { LoadsStore } from '../../loads/loads.store';
import { TRAILER_KIND_LABELS, Vehicle } from '../../vehicles/vehicle.model';
import { VehiclesStore } from '../../vehicles/vehicles.store';
import { Invoice, InvoiceInput, VAT_RATES, VatRate, dueDate, invoiceTotals, loadDetails } from '../invoice.model';
import { InvoicesStore } from '../invoices.store';

/** The value must be an item picked from the suggestions (an object), not just typed text. */
function pickedFromList(control: AbstractControl): ValidationErrors | null {
  const value = control.value;
  return !value || typeof value === 'object' ? null : { pickedFromList: true };
}

const MAX_SUGGESTIONS = 50;

/** Create an invoice (/invoices/new) or edit one (/invoices/:id/edit). Accountant and admins only. */
@Component({
  selector: 'app-invoice-form',
  imports: [
    DatePipe,
    DecimalPipe,
    ReactiveFormsModule,
    RouterLink,
    MatAutocompleteModule,
    MatButtonModule,
    MatButtonToggleModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatSelectModule,
    PageState,
  ],
  templateUrl: './invoice-form.html',
  styleUrl: './invoice-form.scss',
})
export class InvoiceForm {
  /** From the route, /invoices/:id/edit */
  readonly id = input<string>();

  private readonly fb = inject(NonNullableFormBuilder);
  private readonly router = inject(Router);
  private readonly snackBar = inject(MatSnackBar);
  private readonly host: ElementRef<HTMLElement> = inject(ElementRef);
  protected readonly store = inject(InvoicesStore);
  protected readonly clients = inject(ClientsStore);
  protected readonly vehicles = inject(VehiclesStore);
  protected readonly loads = inject(LoadsStore);
  protected readonly vatRates = VAT_RATES;
  protected readonly phaseLabels = PHASE_LABELS;

  protected readonly form = this.fb.group({
    client: new FormControl<Client | string | null>(null, [Validators.required, pickedFromList]),
    number: ['', [Validators.required, Validators.maxLength(100)]],
    issueDate: [todayIso(), Validators.required],
    paymentDays: this.fb.control<number | null>(null, [Validators.required, Validators.min(0), Validators.max(365), Validators.pattern(/^\d+$/)]),

    tractorTemp: [false],
    tractorId: ['', Validators.required],
    tractorPlate: ['', Validators.maxLength(20)],
    trailerTemp: [false],
    trailerId: [''],
    trailerPlate: ['', Validators.maxLength(20)],

    mode: this.fb.control<'load' | 'manual'>('load'),
    load: new FormControl<Load | string | null>(null, [Validators.required, pickedFromList]),
    loadingPlace: ['', [Validators.required, Validators.maxLength(160)]],
    loadingDate: [''],
    unloadingPlace: ['', [Validators.required, Validators.maxLength(160)]],
    unloadingDate: [''],
    cargo: ['', Validators.maxLength(160)],
    weightKg: this.fb.control<number | null>(null, [Validators.min(0), Validators.max(60_000)]),

    amountEur: this.fb.control<number | null>(null, [Validators.required, Validators.min(0)]),
    vatPercent: this.fb.control<VatRate>(0),
    description: ['', Validators.maxLength(1000)],
  });

  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly isEdit = computed(() => !!this.id());
  protected readonly loading = computed(
    () => this.store.loading() || this.clients.loading() || this.vehicles.loading() || this.loads.loading(),
  );
  protected readonly existing = computed<Invoice | undefined>(() => {
    this.store.items();
    const id = this.id();
    return id ? this.store.byId(id) : undefined;
  });

  protected readonly value = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });
  protected readonly mode = computed(() => this.value().mode);
  protected readonly fromLoad = computed(() => this.mode() === 'load');
  protected readonly pickedLoad = computed(() => {
    const load = this.value().load;
    return load && typeof load === 'object' ? load : null;
  });
  protected readonly tractorTemp = computed(() => this.value().tractorTemp);
  protected readonly trailerTemp = computed(() => this.value().trailerTemp);
  protected readonly due = computed(() => dueDate(this.value().issueDate, this.value().paymentDays));
  protected readonly totals = computed(() => invoiceTotals(this.value().amountEur, this.value().vatPercent ?? 0));

  /* ---------------------------------------------------------------- Suggestions */

  protected readonly clientQuery = signal('');
  protected readonly clientOptions = computed(() => {
    const words = normalizeForSearch(this.clientQuery()).split(/\s+/).filter(Boolean);
    return this.clients
      .clients()
      .filter((c) => {
        const text = normalizeForSearch(`${c.name} ${c.vatNumber}`);
        return words.every((w) => text.includes(w));
      })
      .slice(0, MAX_SUGGESTIONS);
  });
  protected readonly clientName = (c: Client | string | null) => (typeof c === 'string' ? c : (c?.name ?? ''));

  protected readonly loadQuery = signal('');
  /** Unloaded loads first (newest first), as they are the ones to invoice; cancelled loads are left out. */
  private readonly invoiceableLoads = computed(() => {
    const rank = (l: Load) => (l.phase === 'delivered' ? 0 : 1);
    return this.loads
      .items()
      .filter((l) => l.phase !== 'cancelled')
      .sort((a, b) => rank(a) - rank(b) || (b.lastEventAt ?? '').localeCompare(a.lastEventAt ?? '') || b.reference.localeCompare(a.reference));
  });
  protected readonly loadOptions = computed(() => {
    const words = normalizeForSearch(this.loadQuery()).split(/\s+/).filter(Boolean);
    return this.invoiceableLoads()
      .map((load) => ({ load, client: this.clients.byId(load.clientId)?.name ?? '', route: routeText(load) }))
      .filter((o) => {
        const text = normalizeForSearch(`${o.load.reference} ${o.client} ${o.route}`);
        return words.every((w) => text.includes(w));
      })
      .slice(0, MAX_SUGGESTIONS);
  });
  protected readonly loadReference = (l: Load | string | null) => (typeof l === 'string' ? l : (l?.reference ?? ''));

  protected readonly tractorOptions = computed(() =>
    this.vehicles.tractors().map((t) => ({ id: t.id, plate: t.plate, detail: vehicleDetail(t) })),
  );
  protected readonly trailerOptions = computed(() =>
    this.vehicles
      .vehicles()
      .filter((v) => v.type === 'trailer')
      .map((t) => ({ id: t.id, plate: t.plate, detail: [TRAILER_KIND_LABELS[t.trailerKind ?? 'standard'], t.subcontractor].filter(Boolean).join(' · ') })),
  );

  /** The picked load already has another invoice: allowed (e.g. a credit note), but worth a look. */
  protected readonly loadWarning = computed(() => {
    this.store.items();
    const load = this.value().load;
    if (!this.fromLoad() || !load || typeof load !== 'object') return null;
    const others = this.store.forLoad(load.id, this.id());
    if (others.length) return `Load ${load.reference} is already on invoice ${others.map((i) => i.number).join(', ')}.`;
    if (load.phase !== 'delivered') return `Load ${load.reference} is not unloaded yet (${PHASE_LABELS[load.phase].toLowerCase()}).`;
    return null;
  });

  private filled = false;

  constructor() {
    this.store.load();
    this.clients.load();
    this.vehicles.load();
    this.loads.load();

    effect(() => {
      if (this.filled || this.loading()) return;
      const invoice = this.existing();
      if (this.id() && !invoice) return;
      this.filled = true;
      if (invoice) this.fill(invoice);
    });
  }

  /* ---------------------------------------------------------------- Truck and trailer */

  /** Switches between a vehicle from our list and a temporary one typed by hand. */
  protected setTemporary(which: 'tractor' | 'trailer', temporary: boolean, focus = true): void {
    const c = this.form.controls;
    const [temp, id, plate] = which === 'tractor' ? [c.tractorTemp, c.tractorId, c.tractorPlate] : [c.trailerTemp, c.trailerId, c.trailerPlate];
    temp.setValue(temporary);
    if (temporary) {
      id.setValue('');
      id.clearValidators();
      if (which === 'tractor') plate.addValidators(Validators.required);
    } else {
      plate.setValue('');
      plate.removeValidators(Validators.required);
      if (which === 'tractor') id.setValidators(Validators.required);
    }
    id.updateValueAndValidity();
    plate.updateValueAndValidity();
    // Move focus to the field that just appeared.
    if (focus) setTimeout(() => this.host.nativeElement.querySelector<HTMLElement>(`#${which}-${temporary ? 'plate' : 'select'}`)?.focus());
  }

  /* ---------------------------------------------------------------- Load */

  protected setMode(mode: 'load' | 'manual'): void {
    const load = this.form.controls.load;
    if (mode === 'manual') {
      // Keep the details already filled in, so they can be corrected by hand.
      load.setValue(null);
      load.clearValidators();
    } else {
      load.setValidators([Validators.required, pickedFromList]);
    }
    load.updateValueAndValidity();
    this.form.controls.mode.setValue(mode);
  }

  /** Copies the load's details onto the invoice, and fills in the client and vehicles if they are still empty. */
  protected loadPicked(event: MatAutocompleteSelectedEvent): void {
    const load = event.option.value as Load;
    const details = loadDetails(load, this.loads.events.forLoad(load.id));
    this.form.patchValue({
      loadingPlace: details.loadingPlace,
      loadingDate: details.loadingDate ?? '',
      unloadingPlace: details.unloadingPlace,
      unloadingDate: details.unloadingDate ?? '',
      cargo: details.cargo,
      weightKg: details.weightKg,
    });
    const v = this.form.getRawValue();
    if (!v.client) this.form.controls.client.setValue(this.clients.byId(load.clientId) ?? null);
    if (v.amountEur === null && load.priceEur !== null) this.form.controls.amountEur.setValue(load.priceEur);
    if (!v.tractorTemp && !v.tractorId && load.tractorId && this.vehicles.byId(load.tractorId)) {
      this.form.controls.tractorId.setValue(load.tractorId);
    }
    if (!v.trailerTemp && !v.trailerId && load.trailerId && this.vehicles.byId(load.trailerId)) {
      this.form.controls.trailerId.setValue(load.trailerId);
    }
  }

  /* ---------------------------------------------------------------- Fill and save */

  private fill(invoice: Invoice): void {
    const load = this.loads.byId(invoice.loadId);
    this.form.patchValue({
      client: this.clients.byId(invoice.clientId) ?? null,
      number: invoice.number,
      issueDate: invoice.issueDate,
      paymentDays: invoice.paymentDays,
      trailerId: invoice.trailerId ?? '',
      loadingPlace: invoice.loadingPlace,
      loadingDate: invoice.loadingDate ?? '',
      unloadingPlace: invoice.unloadingPlace,
      unloadingDate: invoice.unloadingDate ?? '',
      cargo: invoice.cargo,
      weightKg: invoice.weightKg,
      amountEur: invoice.amountEur,
      vatPercent: invoice.vatPercent,
      description: invoice.description,
    });
    if (invoice.tractorId) this.form.controls.tractorId.setValue(invoice.tractorId);
    else {
      this.setTemporary('tractor', true, false);
      this.form.controls.tractorPlate.setValue(invoice.tractorPlate);
    }
    if (!invoice.trailerId && invoice.trailerPlate) {
      this.setTemporary('trailer', true, false);
      this.form.controls.trailerPlate.setValue(invoice.trailerPlate);
    }
    if (load) this.form.controls.load.setValue(load);
    else this.setMode('manual');
  }

  protected async save(): Promise<void> {
    this.error.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.host.nativeElement.querySelector<HTMLElement>('input.ng-invalid, mat-select.ng-invalid, textarea.ng-invalid')?.focus();
      return;
    }
    const v = this.form.getRawValue();
    const input: InvoiceInput = {
      number: v.number,
      clientId: (v.client as Client).id,
      issueDate: v.issueDate,
      paymentDays: v.paymentDays!,
      tractorId: v.tractorTemp ? null : v.tractorId || null,
      tractorPlate: v.tractorTemp ? v.tractorPlate : '',
      trailerId: v.trailerTemp ? null : v.trailerId || null,
      trailerPlate: v.trailerTemp ? v.trailerPlate : '',
      loadId: v.mode === 'load' && v.load && typeof v.load === 'object' ? v.load.id : null,
      loadingPlace: v.loadingPlace,
      loadingDate: v.loadingDate || null,
      unloadingPlace: v.unloadingPlace,
      unloadingDate: v.unloadingDate || null,
      cargo: v.cargo,
      weightKg: v.weightKg,
      amountEur: v.amountEur!,
      vatPercent: v.vatPercent,
      description: v.description,
    };

    this.saving.set(true);
    try {
      const id = this.id();
      const saved = id ? await this.store.update(id, input) : await this.store.create(input);
      this.form.markAsPristine();
      this.snackBar.open(id ? 'Invoice saved' : 'Invoice created', undefined, { duration: 2500 });
      await this.router.navigate(['/invoices', saved.id]);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'The invoice could not be saved.');
    } finally {
      this.saving.set(false);
    }
  }
}

function vehicleDetail(v: Vehicle): string {
  return [`${v.make} ${v.model}`.trim(), v.subcontractor].filter(Boolean).join(' · ');
}
