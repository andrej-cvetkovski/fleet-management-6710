import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { normalizeForSearch } from '../../../core/data/locations';
import { PageState } from '../../../shared/page-state/page-state';
import { ClientsStore } from '../../clients/clients.store';
import { LoadsStore } from '../../loads/loads.store';
import { Invoice, invoiceTotals } from '../invoice.model';
import { InvoicesStore } from '../invoices.store';

interface InvoiceRow {
  invoice: Invoice;
  client: string;
  loadReference: string;
  total: number;
  searchText: string;
}

/** All invoices, newest first, with a search box. Accountant and admins only. */
@Component({
  selector: 'app-invoice-list',
  imports: [DatePipe, DecimalPipe, RouterLink, MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule, PageState],
  templateUrl: './invoice-list.html',
  styleUrl: './invoice-list.scss',
})
export class InvoiceList {
  private readonly router = inject(Router);
  protected readonly store = inject(InvoicesStore);
  private readonly clients = inject(ClientsStore);
  private readonly loads = inject(LoadsStore);

  protected readonly query = signal('');
  protected readonly loading = computed(() => this.store.loading() || this.clients.loading());

  private readonly rows = computed<InvoiceRow[]>(() =>
    this.store.invoices().map((invoice) => {
      const client = this.clients.byId(invoice.clientId)?.name ?? '';
      const loadReference = this.loads.byId(invoice.loadId)?.reference ?? '';
      return {
        invoice,
        client,
        loadReference,
        total: invoiceTotals(invoice.amountEur, invoice.vatPercent).total,
        searchText: normalizeForSearch(
          [
            invoice.number,
            client,
            loadReference,
            invoice.tractorPlate,
            invoice.trailerPlate,
            invoice.tractorPlate.replace(/\s/g, ''),
            invoice.trailerPlate.replace(/\s/g, ''),
            invoice.loadingPlace,
            invoice.unloadingPlace,
            invoice.cargo,
            invoice.description,
          ].join(' '),
        ),
      };
    }),
  );

  protected readonly filtered = computed(() => {
    const words = normalizeForSearch(this.query()).split(/\s+/).filter(Boolean);
    return this.rows().filter((r) => words.every((w) => r.searchText.includes(w)));
  });

  constructor() {
    this.store.load();
    this.clients.load();
    this.loads.load();
  }

  protected open(row: InvoiceRow): void {
    this.router.navigate(['/invoices', row.invoice.id]);
  }
}
