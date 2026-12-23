import { Component, computed, inject, input } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { confirmAction } from '../../../shared/confirm-dialog/confirm-dialog';
import { PageState } from '../../../shared/page-state/page-state';
import { ClientsStore } from '../../clients/clients.store';
import { LoadsStore } from '../../loads/loads.store';
import { invoiceTotals } from '../invoice.model';
import { InvoicesStore } from '../invoices.store';

/** One invoice (/invoices/:id). Accountant and admins only. */
@Component({
  selector: 'app-invoice-detail',
  imports: [DatePipe, DecimalPipe, RouterLink, MatButtonModule, MatIconModule, PageState],
  templateUrl: './invoice-detail.html',
  styleUrl: './invoice-detail.scss',
})
export class InvoiceDetail {
  /** From the route, /invoices/:id */
  readonly id = input.required<string>();

  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly router = inject(Router);
  protected readonly store = inject(InvoicesStore);
  private readonly clients = inject(ClientsStore);
  private readonly loads = inject(LoadsStore);

  protected readonly invoice = computed(() => {
    this.store.items();
    return this.store.byId(this.id());
  });
  protected readonly client = computed(() => {
    this.clients.items();
    return this.clients.byId(this.invoice()?.clientId);
  });
  protected readonly load = computed(() => {
    this.loads.items();
    return this.loads.byId(this.invoice()?.loadId);
  });
  protected readonly totals = computed(() => {
    const i = this.invoice();
    return invoiceTotals(i?.amountEur, i?.vatPercent ?? 0);
  });
  protected readonly loading = computed(() => this.store.loading() || this.clients.loading());

  constructor() {
    this.store.load();
    this.clients.load();
    this.loads.load();
  }

  protected remove(): void {
    const invoice = this.invoice();
    if (!invoice) return;
    confirmAction(this.dialog, {
      title: `Delete invoice ${invoice.number}?`,
      message: 'The invoice will be removed for good. This cannot be undone.',
      confirm: 'Delete',
    }).subscribe(async (ok) => {
      if (!ok) return;
      try {
        await this.store.remove(invoice.id);
        this.snackBar.open('Invoice deleted', undefined, { duration: 2500 });
        await this.router.navigateByUrl('/invoices');
      } catch (e) {
        this.snackBar.open(e instanceof Error ? e.message : 'The invoice could not be deleted.', 'Close');
      }
    });
  }
}
