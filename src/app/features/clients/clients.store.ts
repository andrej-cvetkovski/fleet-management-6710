import { Injectable, computed } from '@angular/core';
import { LocalTable, newId } from '../../shared/local-table';
import { compact } from '../../shared/validators';
import { Client, ClientInput } from './client.model';
import { SEED_CLIENTS } from './clients.seed';

@Injectable({ providedIn: 'root' })
export class ClientsStore extends LocalTable<Client> {
  protected readonly storageKey = 'fm.clients.v1';
  protected readonly label = 'client list';
  protected seed(): Client[] {
    return structuredClone([...SEED_CLIENTS]);
  }

  /** Sorted by name. */
  readonly clients = computed(() =>
    [...this.items()].sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' })),
  );

  /** Returns a message if another client already has this name or VAT number. */
  findDuplicate(input: Pick<ClientInput, 'name' | 'vatNumber'>, exceptId?: string): string | null {
    const name = input.name.trim().toLowerCase();
    const vat = compact(input.vatNumber);
    for (const c of this.items()) {
      if (c.id === exceptId) continue;
      if (c.name.trim().toLowerCase() === name) {
        return `A client named "${c.name}" already exists.`;
      }
      if (vat && compact(c.vatNumber) === vat) {
        return `VAT number ${vat} already belongs to "${c.name}".`;
      }
    }
    return null;
  }

  async create(input: ClientInput): Promise<Client> {
    const duplicate = this.findDuplicate(input);
    if (duplicate) throw new Error(duplicate);
    return this.insert({ ...normalize(input), id: newId(), createdAt: new Date().toISOString() });
  }

  async update(id: string, input: ClientInput): Promise<Client> {
    const existing = this.byId(id);
    if (!existing) throw new Error('This client no longer exists.');
    const duplicate = this.findDuplicate(input, id);
    if (duplicate) throw new Error(duplicate);
    return this.replace({ ...existing, ...normalize(input) });
  }
}

function normalize(input: ClientInput): ClientInput {
  return {
    ...input,
    name: input.name.trim(),
    street1: input.street1.trim(),
    street2: input.street2.trim(),
    postalCode: input.postalCode.trim(),
    vatNumber: compact(input.vatNumber),
    timocomId: input.timocomId.trim(),
    iban: compact(input.iban),
    swift: compact(input.swift),
    contacts: input.contacts.map((c) => ({
      name: c.name.trim(),
      role: c.role.trim(),
      phone: c.phone.trim(),
      email: c.email.trim().toLowerCase(),
    })),
  };
}
