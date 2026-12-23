import { Injectable, computed } from '@angular/core';
import { isoInDays } from '../../shared/expiry';
import { DataTable } from '../../shared/data-table';

/** The company's own transport licenses. Both always exist; only their expiry dates change. */
export type CompanyDocumentId = 'international_license' | 'domestic_license';

export interface CompanyDocument {
  id: CompanyDocumentId;
  /** "YYYY-MM-DD", or null when not entered. */
  expiry: string | null;
}

export const COMPANY_DOCUMENT_LABELS: Record<CompanyDocumentId, string> = {
  international_license: 'International transport license',
  domestic_license: 'Domestic transport license',
};

const ORDER: CompanyDocumentId[] = ['international_license', 'domestic_license'];

/** Sample dates (tests only; the database is seeded by supabase/seed.sql). */
export function seedCompanyDocuments(): CompanyDocument[] {
  return [
    { id: 'international_license', expiry: isoInDays(410) },
    { id: 'domestic_license', expiry: isoInDays(21) },
  ];
}

/** Everyone can see the company licenses; maintenance and admins change the dates (can_edit_vehicles()). */
@Injectable({ providedIn: 'root' })
export class CompanyDocumentsStore extends DataTable<CompanyDocument> {
  protected readonly table = 'company_documents';
  protected readonly label = 'company licenses';
  protected seed(): CompanyDocument[] {
    return seedCompanyDocuments();
  }

  /** Both licenses, international first, even if a row is missing. */
  readonly documents = computed(() => ORDER.map((id) => this.items().find((d) => d.id === id) ?? { id, expiry: null }));

  async setExpiry(id: CompanyDocumentId, date: string | null): Promise<CompanyDocument> {
    if (date !== null && !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Enter a valid date.');
    return this.replace({ id, expiry: date });
  }
}
