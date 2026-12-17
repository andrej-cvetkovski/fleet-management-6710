import { Component, ElementRef, computed, effect, inject, input, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';
import { CITIES, City, cityLabel, countryName, findCity, normalizeForSearch } from '../../../core/data/locations';
import { PageState } from '../../../shared/page-state/page-state';
import { formatIban, ibanValidator, phoneValidator, swiftValidator } from '../../../shared/validators';
import { Client, ClientContact, ClientInput } from '../client.model';
import { ClientsStore } from '../clients.store';

type ContactGroup = FormGroup<{
  name: FormControl<string>;
  role: FormControl<string>;
  phone: FormControl<string>;
  email: FormControl<string>;
}>;

/** The city must be picked from the lookup list, not just typed. */
function cityFromList(control: AbstractControl<City | string>): ValidationErrors | null {
  const value = control.value;
  if (value && typeof value === 'object') return null;
  return value ? { notFromList: true } : { required: true };
}

@Component({
  selector: 'app-client-form',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatAutocompleteModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
    PageState,
  ],
  templateUrl: './client-form.html',
  styleUrl: './client-form.scss',
})
export class ClientForm {
  /** From the route: present on /clients/:id/edit, absent on /clients/new. */
  readonly id = input<string>();

  private readonly fb = inject(NonNullableFormBuilder);
  private readonly router = inject(Router);
  private readonly snackBar = inject(MatSnackBar);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly store = inject(ClientsStore);

  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly cityLabel = cityLabel;

  protected readonly form = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(120)]],
    vatNumber: ['', Validators.maxLength(20)],
    timocomId: ['', Validators.pattern(/^\d{3,10}$/)],
    street1: ['', [Validators.required, Validators.maxLength(120)]],
    street2: ['', Validators.maxLength(120)],
    postalCode: ['', Validators.maxLength(12)],
    city: this.fb.control<City | string>('', cityFromList),
    iban: ['', ibanValidator],
    swift: ['', swiftValidator],
    contacts: this.fb.array<ContactGroup>([]),
  });

  protected readonly isEdit = computed(() => !!this.id());
  protected readonly existing = computed<Client | undefined>(() => {
    this.store.clients(); // re-run when the list loads
    const id = this.id();
    return id ? this.store.byId(id) : undefined;
  });

  private readonly cityValue = toSignal(this.form.controls.city.valueChanges, { initialValue: this.form.controls.city.value });
  protected readonly cityOptions = computed(() => {
    const value = this.cityValue();
    const query = typeof value === 'string' ? normalizeForSearch(value.trim()) : '';
    return CITIES.filter((c) => normalizeForSearch(cityLabel(c)).includes(query));
  });
  protected readonly selectedCountry = computed(() => {
    const value = this.cityValue();
    return value && typeof value === 'object' ? countryName(value.countryCode) : '';
  });

  private patched = false;

  constructor() {
    this.store.load();
    // When editing, fill the form once the client is available.
    effect(() => {
      const client = this.existing();
      if (client && !this.patched) {
        this.patched = true;
        this.fill(client);
      }
    });
  }

  protected get contacts() {
    return this.form.controls.contacts;
  }

  protected addContact(contact?: ClientContact): void {
    this.contacts.push(
      this.fb.group({
        name: [contact?.name ?? '', [Validators.required, Validators.maxLength(80)]],
        role: [contact?.role ?? '', Validators.maxLength(40)],
        phone: [contact?.phone ?? '', phoneValidator],
        email: [contact?.email ?? '', Validators.email],
      }),
    );
  }

  protected removeContact(index: number): void {
    this.contacts.removeAt(index);
  }

  protected async save(): Promise<void> {
    this.error.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.host.nativeElement.querySelector<HTMLElement>('input.ng-invalid')?.focus();
      return;
    }

    const v = this.form.getRawValue();
    const input: ClientInput = {
      name: v.name,
      vatNumber: v.vatNumber,
      timocomId: v.timocomId,
      street1: v.street1,
      street2: v.street2,
      postalCode: v.postalCode,
      cityId: (v.city as City).id,
      iban: v.iban,
      swift: v.swift,
      contacts: v.contacts,
    };

    this.saving.set(true);
    try {
      const id = this.id();
      const saved = id ? await this.store.update(id, input) : await this.store.create(input);
      this.form.markAsPristine();
      this.snackBar.open(id ? 'Client saved' : 'Client added', undefined, { duration: 2500 });
      await this.router.navigate(['/clients', saved.id]);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'The client could not be saved.');
    } finally {
      this.saving.set(false);
    }
  }

  private fill(client: Client): void {
    this.form.patchValue({
      name: client.name,
      vatNumber: client.vatNumber,
      timocomId: client.timocomId,
      street1: client.street1,
      street2: client.street2,
      postalCode: client.postalCode,
      city: findCity(client.cityId) ?? '',
      iban: formatIban(client.iban),
      swift: client.swift,
    });
    this.contacts.clear();
    client.contacts.forEach((c) => this.addContact(c));
    this.form.markAsPristine();
  }
}
