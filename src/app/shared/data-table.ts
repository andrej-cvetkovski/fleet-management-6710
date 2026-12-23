import { InjectionToken, computed, inject, signal } from '@angular/core';
import type { PostgrestError, RealtimeChannel } from '@supabase/supabase-js';
import { SUPABASE, SupabaseLoader } from '../core/supabase/supabase';

export type FetchStatus = 'idle' | 'loading' | 'ready' | 'error';

/** Where a table's rows live. The app uses Supabase; unit tests use an in-memory copy of the seed data. */
export interface TableBackend {
  list<T>(table: string, seed: () => T[]): Promise<T[]>;
  insert<T extends { id: string }>(table: string, row: T): Promise<T>;
  update<T extends { id: string }>(table: string, row: T): Promise<T>;
  remove(table: string, id: string): Promise<void>;
  /** Calls `onChange` whenever anyone changes the table. Returns a function that stops listening. */
  subscribe?(table: string, onChange: () => void): () => void;
}

export const TABLE_BACKEND = new InjectionToken<TableBackend>('TABLE_BACKEND', {
  providedIn: 'root',
  factory: () => new SupabaseBackend(inject(SUPABASE)),
});

/**
 * Base for the feature stores (clients, vehicles, drivers, repairs).
 *
 * Keeps the rows of one table in a signal, loads them once, and writes every change through
 * the backend. Subclasses add their own queries and business rules.
 */
export abstract class DataTable<T extends { id: string }> {
  /** Database table name, e.g. "vehicles". */
  protected abstract readonly table: string;
  /** Used in error messages, e.g. "vehicle list". */
  protected abstract readonly label: string;
  /** Sample rows, used only by the in-memory backend (tests). The database is seeded by supabase/seed.sql. */
  protected abstract seed(): T[];
  /** Reload automatically when someone else changes the table (Supabase Realtime). */
  protected readonly live: boolean = false;

  private readonly backend = inject(TABLE_BACKEND);
  protected readonly _items = signal<T[]>([]);
  private readonly _status = signal<FetchStatus>('idle');
  private readonly _error = signal<string | null>(null);

  readonly items = this._items.asReadonly();
  readonly status = this._status.asReadonly();
  readonly error = this._error.asReadonly();
  readonly loading = computed(() => this._status() === 'loading' || this._status() === 'idle');

  /** Loads once; pass `force` to reload (e.g. the "Try again" button). */
  async load(force = false): Promise<void> {
    if (this._status() === 'loading' || (this._status() === 'ready' && !force)) {
      return;
    }
    this._status.set('loading');
    this._error.set(null);
    try {
      this._items.set(await this.backend.list<T>(this.table, () => this.seed()));
      this._status.set('ready');
      this.listen();
    } catch (e) {
      this._error.set(`The ${this.label} could not be loaded. ${e instanceof Error ? e.message : ''}`.trim());
      this._status.set('error');
    }
  }

  private unsubscribe?: () => void;
  private refreshTimer?: ReturnType<typeof setTimeout>;

  private listen(): void {
    if (!this.live || this.unsubscribe || !this.backend.subscribe) return;
    this.unsubscribe = this.backend.subscribe(this.table, () => {
      // Several changes often arrive together (an update plus its trigger): reload once.
      clearTimeout(this.refreshTimer);
      this.refreshTimer = setTimeout(() => this.refresh(), 300);
    });
  }

  /** Reloads without showing the loading state. */
  private async refresh(): Promise<void> {
    try {
      this._items.set(await this.backend.list<T>(this.table, () => this.seed()));
    } catch {
      // Keep what we have; the next change or a page reload will try again.
    }
  }

  byId(id: string | null | undefined): T | undefined {
    return id ? this._items().find((item) => item.id === id) : undefined;
  }

  protected async insert(item: T): Promise<T> {
    const saved = await this.backend.insert(this.table, item);
    this._items.update((list) => [...list, saved]);
    return saved;
  }

  protected async replace(item: T): Promise<T> {
    if (!this.byId(item.id)) throw new Error('This record no longer exists.');
    const saved = await this.backend.update(this.table, item);
    this._items.update((list) => list.map((existing) => (existing.id === saved.id ? saved : existing)));
    return saved;
  }

  protected async delete(id: string): Promise<void> {
    await this.backend.remove(this.table, id);
    this._items.update((list) => list.filter((item) => item.id !== id));
  }

  /** Changes every matching row (used for linked updates such as uncoupling trailers). */
  protected async patchWhere(match: (item: T) => boolean, change: (item: T) => T): Promise<void> {
    for (const item of this._items().filter(match)) {
      await this.replace(change(item));
    }
  }
}

export function newId(): string {
  return crypto.randomUUID();
}

/* ---------------------------------------------------------------- Supabase */

/** Talks to Supabase (Postgres via PostgREST). Converts camelCase fields to snake_case columns and back. */
export class SupabaseBackend implements TableBackend {
  constructor(private readonly client: SupabaseLoader) {}

  async list<T>(table: string): Promise<T[]> {
    const { data, error } = await (await this.client()).from(table).select('*');
    if (error) throw toError(error);
    return (data ?? []).map((row) => fromRow<T>(row));
  }

  async insert<T extends { id: string }>(table: string, row: T): Promise<T> {
    const { data, error } = await (await this.client()).from(table).insert(toRow(row)).select().single();
    if (error) throw toError(error);
    return fromRow<T>(data);
  }

  async update<T extends { id: string }>(table: string, row: T): Promise<T> {
    const { id, ...rest } = toRow(row);
    const { data, error } = await (await this.client()).from(table).update(rest).eq('id', id).select().single();
    if (error) throw toError(error);
    return fromRow<T>(data);
  }

  async remove(table: string, id: string): Promise<void> {
    const { error } = await (await this.client()).from(table).delete().eq('id', id);
    if (error) throw toError(error);
  }

  subscribe(table: string, onChange: () => void): () => void {
    let channel: RealtimeChannel | undefined;
    let stopped = false;
    this.client().then((db) => {
      if (stopped) return;
      channel = db
        .channel(`table-${table}`)
        .on('postgres_changes', { event: '*', schema: 'public', table }, () => onChange())
        .subscribe();
    });
    return () => {
      stopped = true;
      channel?.unsubscribe();
    };
  }
}

/** "odometerKm" -> "odometer_km". Only top-level keys: JSON columns (client contacts) keep their own keys. */
export function toRow(obj: object): Record<string, unknown> {
  return Object.fromEntries(Object.entries(obj).map(([k, v]) => [k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`), v]));
}

/** "odometer_km" -> "odometerKm" */
export function fromRow<T>(row: Record<string, unknown>): T {
  return Object.fromEntries(Object.entries(row).map(([k, v]) => [k.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase()), v])) as T;
}

function toError(error: PostgrestError): Error {
  switch (error.code) {
    case '23505':
      return new Error('This conflicts with an existing record (duplicate).');
    case '23503':
      return new Error('This record is linked to something that no longer exists.');
    case '42501':
      return new Error('You are not allowed to do this. Try signing in again.');
    default:
      return new Error(error.message);
  }
}

/* ---------------------------------------------------------------- In memory (tests) */

/** Keeps each table in memory, starting from the seed data. Used by unit tests, so they run offline. */
export class MemoryBackend implements TableBackend {
  private readonly tables = new Map<string, { id: string }[]>();

  async list<T>(table: string, seed: () => T[]): Promise<T[]> {
    if (!this.tables.has(table)) this.tables.set(table, structuredClone(seed()) as { id: string }[]);
    return structuredClone(this.tables.get(table)!) as T[];
  }

  async insert<T extends { id: string }>(table: string, row: T): Promise<T> {
    this.rows(table).push(structuredClone(row));
    return structuredClone(row);
  }

  async update<T extends { id: string }>(table: string, row: T): Promise<T> {
    const rows = this.rows(table);
    const i = rows.findIndex((r) => r.id === row.id);
    if (i < 0) throw new Error('This record no longer exists.');
    rows[i] = structuredClone(row);
    return structuredClone(row);
  }

  async remove(table: string, id: string): Promise<void> {
    this.tables.set(table, this.rows(table).filter((r) => r.id !== id));
  }

  protected rows(table: string): { id: string }[] {
    if (!this.tables.has(table)) this.tables.set(table, []);
    return this.tables.get(table)!;
  }
}

/** Test helper: `providers: [provideMemoryBackend()]` */
export function provideMemoryBackend() {
  return { provide: TABLE_BACKEND, useFactory: () => new MemoryBackend() };
}
