import { Injectable, computed, inject } from '@angular/core';
import { DataTable, newId } from '../../shared/data-table';
import { normalizePlate } from '../vehicles/vehicle.model';
import { VehiclesStore } from '../vehicles/vehicles.store';
import { Invoice, InvoiceInput, VAT_RATES, dueDate } from './invoice.model';
import { seedInvoices } from './invoices.seed';

/** Invoices: the accountant and admins only (the database enforces this: can_use_invoices()). */
@Injectable({ providedIn: 'root' })
export class InvoicesStore extends DataTable<Invoice> {
  protected readonly table = 'invoices';
  protected readonly label = 'invoices';
  private readonly vehicles = inject(VehiclesStore);
  protected seed(): Invoice[] {
    return seedInvoices();
  }

  /** Newest first (by invoice date, then number). */
  readonly invoices = computed(() =>
    [...this.items()].sort((a, b) => b.issueDate.localeCompare(a.issueDate) || b.number.localeCompare(a.number, 'en', { numeric: true })),
  );

  forLoad(loadId: string | null | undefined, exceptId?: string): Invoice[] {
    return loadId ? this.items().filter((i) => i.loadId === loadId && i.id !== exceptId) : [];
  }

  findDuplicate(number: string, exceptId?: string): string | null {
    const n = number.trim().toUpperCase();
    const other = this.items().find((i) => i.id !== exceptId && i.number.toUpperCase() === n);
    return other ? `Invoice ${other.number} already exists.` : null;
  }

  async create(input: InvoiceInput): Promise<Invoice> {
    const invoice = this.build(input);
    return this.insert({ ...invoice, id: newId(), createdAt: new Date().toISOString() });
  }

  async update(id: string, input: InvoiceInput): Promise<Invoice> {
    const existing = this.byId(id);
    if (!existing) throw new Error('This invoice no longer exists.');
    return this.replace({ ...existing, ...this.build(input, id) });
  }

  remove(id: string): Promise<void> {
    return this.delete(id);
  }

  /** Checks the input and returns the invoice fields to save, with the plates and the payment date filled in. */
  private build(input: InvoiceInput, exceptId?: string): Omit<Invoice, 'id' | 'createdAt'> {
    const v = normalize(input);
    if (!v.number) throw new Error('Enter the invoice number.');
    const duplicate = this.findDuplicate(v.number, exceptId);
    if (duplicate) throw new Error(duplicate);
    if (!v.clientId) throw new Error('Pick the client.');

    const due = dueDate(v.issueDate, v.paymentDays);
    if (!due) throw new Error('Enter the invoice date and the payment days.');
    if (v.paymentDays > 365) throw new Error('Payment days can be at most 365.');

    // A vehicle from the list stores its current plate; a temporary one needs the typed plate.
    const tractor = this.vehicles.byId(v.tractorId);
    if (v.tractorId && !tractor) throw new Error('The truck is no longer in the vehicle list.');
    const tractorPlate = tractor?.plate ?? v.tractorPlate;
    if (!tractorPlate) throw new Error('Pick the truck, or type the plate of a temporary one.');
    const trailer = this.vehicles.byId(v.trailerId);
    if (v.trailerId && !trailer) throw new Error('The trailer is no longer in the vehicle list.');
    const trailerPlate = trailer?.plate ?? v.trailerPlate;

    if (!v.loadingPlace || !v.unloadingPlace) throw new Error('Enter the loading and unloading place.');
    if (!Number.isFinite(v.amountEur) || v.amountEur < 0) throw new Error('Enter the amount.');
    if (!VAT_RATES.includes(v.vatPercent)) throw new Error('VAT must be 0%, 5% or 18%.');

    return { ...v, tractorPlate, trailerPlate, dueDate: due };
  }
}

function normalize(input: InvoiceInput): InvoiceInput {
  return {
    ...input,
    number: input.number.trim(),
    tractorId: input.tractorId || null,
    tractorPlate: input.tractorId ? '' : normalizePlate(input.tractorPlate),
    trailerId: input.trailerId || null,
    trailerPlate: input.trailerId ? '' : normalizePlate(input.trailerPlate),
    loadId: input.loadId || null,
    loadingPlace: input.loadingPlace.trim(),
    loadingDate: input.loadingDate || null,
    unloadingPlace: input.unloadingPlace.trim(),
    unloadingDate: input.unloadingDate || null,
    cargo: input.cargo.trim(),
    description: input.description.trim(),
  };
}
