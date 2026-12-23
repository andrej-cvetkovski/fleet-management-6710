import { addDays } from '../../shared/expiry';
import { Load, RoadEvent, Stop, firstLoading, lastUnloading } from '../loads/load.model';

export { addDays };

/** The VAT rates the company invoices with. */
export const VAT_RATES = [0, 5, 18] as const;
export type VatRate = (typeof VAT_RATES)[number];

export interface Invoice {
  id: string;
  /** Typed by the accountant, in any format (e.g. "2026-0142", "INV 12/26"). Unique. */
  number: string;
  clientId: string;
  /** "YYYY-MM-DD" */
  issueDate: string;
  /** Days the client has to pay, e.g. 30. */
  paymentDays: number;
  /** The planned payment date: issueDate + paymentDays. Worked out, never typed. */
  dueDate: string;

  /** A tractor from our list, or null for a temporary one typed by hand. */
  tractorId: string | null;
  /** Always filled: the plate at the time of the invoice. */
  tractorPlate: string;
  /** A trailer from our list, or null for a temporary one (or none). */
  trailerId: string | null;
  /** Empty when there is no trailer. */
  trailerPlate: string;

  /** The load this invoice is for; null when the details were entered by hand. */
  loadId: string | null;
  loadingPlace: string;
  /** "YYYY-MM-DD" or null */
  loadingDate: string | null;
  unloadingPlace: string;
  unloadingDate: string | null;
  cargo: string;
  weightKg: number | null;

  /** Net amount, before VAT. */
  amountEur: number;
  vatPercent: VatRate;
  /** Any additional information. */
  description: string;
  createdAt: string;
}

export type InvoiceInput = Omit<Invoice, 'id' | 'dueDate' | 'createdAt'>;

/** The load details copied onto an invoice. */
export type InvoiceLoadDetails = Pick<
  Invoice,
  'loadingPlace' | 'loadingDate' | 'unloadingPlace' | 'unloadingDate' | 'cargo' | 'weightKg'
>;


/** The planned payment date, or null while the date or the days are missing or invalid. */
export function dueDate(issueDate: string | null | undefined, paymentDays: number | null | undefined): string | null {
  if (!issueDate || !/^\d{4}-\d{2}-\d{2}$/.test(issueDate)) return null;
  if (paymentDays === null || paymentDays === undefined || !Number.isInteger(paymentDays) || paymentDays < 0) return null;
  return addDays(issueDate, paymentDays);
}

export interface InvoiceTotals {
  net: number;
  vat: number;
  total: number;
}

/** Net, VAT and total, each rounded to the cent. */
export function invoiceTotals(amountEur: number | null | undefined, vatPercent: number): InvoiceTotals {
  const net = cents(amountEur ?? 0);
  const vat = cents((net * vatPercent) / 100);
  return { net, vat, total: cents(net + vat) };
}

function cents(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/** "Gate 4, Graz, AT" */
export function stopText(stop: Stop | undefined): string {
  if (!stop) return '';
  return [stop.address, `${stop.place.city}, ${stop.place.country}`].filter(Boolean).join(', ');
}

/**
 * What an invoice copies from a load: the first loading and last unloading place, and their dates.
 * The dates are when it really happened (departed / unloaded updates), or the planned dates if not yet.
 */
export function loadDetails(load: Load, events: readonly RoadEvent[]): InvoiceLoadDetails {
  const from = firstLoading(load);
  const to = lastUnloading(load);
  const departed = events.find((e) => e.kind === 'departed');
  const unloaded = [...events].reverse().find((e) => e.kind === 'unloaded');
  return {
    loadingPlace: stopText(from),
    loadingDate: localDate(departed?.at ?? from?.plannedAt),
    unloadingPlace: stopText(to),
    unloadingDate: localDate(unloaded?.at ?? to?.plannedAt),
    cargo: load.cargo,
    weightKg: load.weightKg,
  };
}

/** ISO time -> "YYYY-MM-DD" in local time. */
function localDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
