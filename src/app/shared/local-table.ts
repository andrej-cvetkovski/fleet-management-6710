import { computed, signal } from '@angular/core';

export type LoadStatus = 'idle' | 'loading' | 'ready' | 'error';

const FAKE_LATENCY_MS = 350;

/**
 * Base for the feature stores (clients, vehicles, drivers, repairs).
 *
 * Until Supabase is set up, each table lives in localStorage, starting from made-up seed data,
 * so added and edited records survive a page refresh. Subclasses add their own queries and
 * validation; components only see signals and async methods, so swapping localStorage for
 * Supabase later won't change them.
 */
export abstract class LocalTable<T extends { id: string }> {
  protected abstract readonly storageKey: string;
  protected abstract readonly label: string;
  protected abstract seed(): T[];

  protected readonly _items = signal<T[]>([]);
  private readonly _status = signal<LoadStatus>('idle');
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
    await delay();
    try {
      const raw = localStorage.getItem(this.storageKey);
      this._items.set(raw ? (JSON.parse(raw) as T[]) : this.seed());
      this._status.set('ready');
    } catch {
      this._error.set(`The ${this.label} could not be loaded.`);
      this._status.set('error');
    }
  }

  byId(id: string | null | undefined): T | undefined {
    return id ? this._items().find((item) => item.id === id) : undefined;
  }

  protected async insert(item: T): Promise<T> {
    await delay();
    this._items.update((list) => [...list, item]);
    this.persist();
    return item;
  }

  protected async replace(item: T): Promise<T> {
    await delay();
    if (!this.byId(item.id)) throw new Error('This record no longer exists.');
    this._items.update((list) => list.map((existing) => (existing.id === item.id ? item : existing)));
    this.persist();
    return item;
  }

  protected async delete(id: string): Promise<void> {
    await delay();
    this._items.update((list) => list.filter((item) => item.id !== id));
    this.persist();
  }

  /** Changes several records at once without the fake latency (used for linked updates). */
  protected patchWhere(match: (item: T) => boolean, change: (item: T) => T): void {
    this._items.update((list) => list.map((item) => (match(item) ? change(item) : item)));
    this.persist();
  }

  private persist(): void {
    localStorage.setItem(this.storageKey, JSON.stringify(this._items()));
  }
}

export function newId(): string {
  return crypto.randomUUID();
}

function delay(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, FAKE_LATENCY_MS));
}
