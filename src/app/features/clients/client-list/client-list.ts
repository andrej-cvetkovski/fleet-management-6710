import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { isActive } from '../../loads/load.model';
import { LoadsStore } from '../../loads/loads.store';
import { COUNTRIES, countryName, findCity, normalizeForSearch } from '../../../core/data/locations';
import { PageState } from '../../../shared/page-state/page-state';
import { Client } from '../client.model';
import { ClientsStore } from '../clients.store';

interface ClientRow {
  client: Client;
  city: string;
  countryCode: string;
  country: string;
  phone: string;
  email: string;
  activeLoads: number;
  searchText: string;
}

@Component({
  selector: 'app-client-list',
  imports: [
    RouterLink,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    PageState,
  ],
  templateUrl: './client-list.html',
  styleUrl: './client-list.scss',
})
export class ClientList {
  private readonly router = inject(Router);
  protected readonly store = inject(ClientsStore);
  private readonly loads = inject(LoadsStore);

  protected readonly query = signal('');
  protected readonly countryFilter = signal('');

  private readonly rows = computed<ClientRow[]>(() =>
    this.store.clients().map((client) => {
      const city = findCity(client.cityId);
      const contact = client.contacts[0];
      const country = countryName(city?.countryCode);
      return {
        client,
        city: city?.name ?? '',
        countryCode: city?.countryCode ?? '',
        country,
        phone: contact?.phone ?? '',
        email: contact?.email ?? '',
        activeLoads: this.loads.forClient(client.id).filter((l) => isActive(l.phase)).length,
        searchText: normalizeForSearch(
          [client.name, client.vatNumber, client.timocomId, city?.name, country, ...client.contacts.flatMap((c) => [c.name, c.phone, c.email])].join(' '),
        ),
      };
    }),
  );

  /** Only countries that have at least one client. */
  protected readonly countries = computed(() => {
    const used = new Set(this.rows().map((r) => r.countryCode));
    return COUNTRIES.filter((c) => used.has(c.code));
  });

  protected readonly filtered = computed(() => {
    const words = normalizeForSearch(this.query()).split(/\s+/).filter(Boolean);
    const country = this.countryFilter();
    return this.rows().filter(
      (r) => (!country || r.countryCode === country) && words.every((w) => r.searchText.includes(w)),
    );
  });

  protected readonly hasFilters = computed(() => this.query().trim() !== '' || this.countryFilter() !== '');

  constructor() {
    this.store.load();
    this.loads.load();
  }

  protected clearFilters(): void {
    this.query.set('');
    this.countryFilter.set('');
  }

  protected open(row: ClientRow): void {
    this.router.navigate(['/clients', row.client.id]);
  }
}
