import { Injectable, computed, inject } from '@angular/core';
import { DataTable, newId } from '../../shared/data-table';
import { AetrStatus, aetrStatus, drivingIntervals } from './aetr';
import { ArrivalEstimate, drivingLeft, estimateArrival, isUpdateTooOld } from './arrival';
import { remainingRoadKm } from './distance';
import { EVENT_LABELS, Load, LoadInput, PHASE_AFTER, RoadEvent, RoadEventCorrection, RoadEventInput, applyEvent, canDelete, isActive, needsPlace } from './load.model';
import { seedLoads, seedRoadEvents } from './loads.seed';

/** An update may be entered up to 5 minutes ahead, to allow for clocks that are slightly off. */
const FUTURE_TOLERANCE_MS = 5 * 60_000;

@Injectable({ providedIn: 'root' })
export class RoadEventsStore extends DataTable<RoadEvent> {
  protected readonly table = 'road_events';
  protected readonly label = 'road updates';
  protected override readonly live = true;
  protected seed(): RoadEvent[] {
    return seedRoadEvents();
  }

  /** Each load's updates, oldest first. */
  private readonly byLoad = computed(() => {
    const map = new Map<string, RoadEvent[]>();
    for (const e of this.items()) {
      const list = map.get(e.loadId) ?? [];
      list.push(e);
      map.set(e.loadId, list);
    }
    for (const list of map.values()) list.sort((a, b) => a.at.localeCompare(b.at) || a.createdAt.localeCompare(b.createdAt));
    return map;
  });

  forLoad(loadId: string): RoadEvent[] {
    return this.byLoad().get(loadId) ?? [];
  }

  /** The most recent update of a load that says where the truck was. */
  lastPlaced(loadId: string): RoadEvent | undefined {
    return [...this.forLoad(loadId)].reverse().find((e) => e.place);
  }

  add(event: RoadEvent): Promise<RoadEvent> {
    return this.insert(event);
  }

  /** The updates just before and just after this one, on the same load. */
  neighbours(event: RoadEvent): { previous?: RoadEvent; next?: RoadEvent } {
    const list = this.forLoad(event.loadId);
    const i = list.findIndex((e) => e.id === event.id);
    return { previous: list[i - 1], next: list[i + 1] };
  }

  change(event: RoadEvent): Promise<RoadEvent> {
    return this.replace(event);
  }

  remove(id: string): Promise<void> {
    return this.delete(id);
  }

  /** Forgets the updates of a deleted load; the database has already deleted them. */
  forgetLoad(loadId: string): void {
    this._items.update((list) => list.filter((e) => e.loadId !== loadId));
  }
}

@Injectable({ providedIn: 'root' })
export class LoadsStore extends DataTable<Load> {
  protected readonly table = 'loads';
  protected readonly label = 'load list';
  protected override readonly live = true;
  readonly events = inject(RoadEventsStore);
  protected seed(): Load[] {
    return seedLoads();
  }

  /** On the road first (oldest update first, so the ones needing a call are on top), then planned, then finished. */
  readonly loads = computed(() => {
    const rank = (l: Load) => (isActive(l.phase) ? 0 : l.phase === 'planned' ? 1 : 2);
    const plannedAt = (l: Load) => l.stops[0]?.plannedAt ?? '';
    return [...this.items()].sort((a, b) => {
      const r = rank(a) - rank(b);
      if (r) return r;
      if (rank(a) === 0) return (a.lastEventAt ?? '').localeCompare(b.lastEventAt ?? '');
      if (rank(a) === 1) return plannedAt(a).localeCompare(plannedAt(b));
      return (b.lastEventAt ?? plannedAt(b)).localeCompare(a.lastEventAt ?? plannedAt(a));
    });
  });

  readonly active = computed(() => this.loads().filter((l) => isActive(l.phase)));

  /** Loads and their updates. */
  override async load(force = false): Promise<void> {
    await Promise.all([super.load(force), this.events.load(force)]);
  }

  forClient(clientId: string): Load[] {
    return this.loads().filter((l) => l.clientId === clientId);
  }

  /** The planned or active load that uses this driver / tractor / trailer, if any. */
  currentFor(field: 'driverId' | 'tractorId' | 'trailerId', id: string | null | undefined, exceptLoadId?: string): Load | undefined {
    if (!id) return undefined;
    const open = this.loads().filter((l) => l[field] === id && l.id !== exceptLoadId && (isActive(l.phase) || l.phase === 'planned'));
    return open.find((l) => isActive(l.phase)) ?? open[0];
  }

  findDuplicate(reference: string, exceptId?: string): string | null {
    const ref = reference.trim().toUpperCase();
    const other = this.items().find((l) => l.id !== exceptId && l.reference.toUpperCase() === ref);
    return other ? `Load ${other.reference} already exists.` : null;
  }

  async create(input: LoadInput): Promise<Load> {
    this.check(input);
    return this.insert({ ...normalize(input), id: newId(), phase: 'planned', lastEventAt: null, createdAt: new Date().toISOString() });
  }

  async update(id: string, input: LoadInput): Promise<Load> {
    const existing = this.byId(id);
    if (!existing) throw new Error('This load no longer exists.');
    this.check(input, id);
    return this.replace({ ...existing, ...normalize(input) });
  }

  /** Deletes a load that was never on the road. Invoices made from it keep their copied details. */
  async remove(id: string): Promise<void> {
    const load = this.byId(id);
    if (!load) throw new Error('This load no longer exists.');
    if (!canDelete(load.phase)) throw new Error('Only planned or cancelled loads can be deleted.');
    await this.delete(id);
    this.events.forgetLoad(id);
  }

  /**
   * Records what happened on the road and moves the load to its next phase.
   * The database checks the same rules (supabase/migrations/0002_loads.sql).
   */
  async recordEvent(loadId: string, input: RoadEventInput, now = Date.now()): Promise<RoadEvent> {
    const load = this.byId(loadId);
    if (!load) throw new Error('This load no longer exists.');
    const phase = applyEvent(load.phase, input.kind);
    const at = Date.parse(input.at);
    if (Number.isNaN(at)) throw new Error('Enter when it happened.');
    if (at > now + FUTURE_TOLERANCE_MS) throw new Error('The time is in the future.');
    if (load.lastEventAt && at < Date.parse(load.lastEventAt)) {
      throw new Error('The time is before the previous update.');
    }
    if (needsPlace(input.kind) && !input.place) {
      throw new Error(`"${EVENT_LABELS[input.kind]}" needs the place.`);
    }
    const event = await this.events.add({
      id: newId(),
      loadId,
      kind: input.kind,
      at: new Date(at).toISOString(),
      place: input.place,
      note: input.note.trim(),
      createdAt: new Date(now).toISOString(),
    });
    this.mirrorLoad(loadId, { phase, lastEventAt: event.at });
    return event;
  }

  /**
   * Corrects the time, place or note of an update. It must stay between the updates around it,
   * so the order (and the load's status) never changes.
   * The database checks the same rules (supabase/migrations/0008_correct_road_updates.sql).
   */
  async correctEvent(eventId: string, input: RoadEventCorrection, now = Date.now()): Promise<RoadEvent> {
    const event = this.events.byId(eventId);
    if (!event) throw new Error('This update no longer exists.');
    const { previous, next } = this.events.neighbours(event);
    const at = Date.parse(input.at);
    if (Number.isNaN(at)) throw new Error('Enter when it happened.');
    if (at > now + FUTURE_TOLERANCE_MS) throw new Error('The time is in the future.');
    if (previous && at < Date.parse(previous.at)) throw new Error('The time is before the previous update.');
    if (next && at > Date.parse(next.at)) throw new Error('The time is after the next update.');
    if (needsPlace(event.kind) && !input.place) {
      throw new Error(`"${EVENT_LABELS[event.kind]}" needs the place.`);
    }
    const saved = await this.events.change({ ...event, at: input.at, place: input.place, note: input.note.trim() });
    if (!next) this.mirrorLoad(event.loadId, { lastEventAt: saved.at });
    return saved;
  }

  /** Removes the latest update of a load and puts the load back in the status it had before. */
  async undoLastEvent(loadId: string, eventId: string): Promise<void> {
    const events = this.events.forLoad(loadId);
    const last = events.at(-1);
    if (last?.id !== eventId) throw new Error('Only the latest update can be undone.');
    const before = events.at(-2);
    await this.events.remove(eventId);
    this.mirrorLoad(loadId, { phase: before ? PHASE_AFTER[before.kind] : 'planned', lastEventAt: before?.at ?? null });
  }

  /** The database updates the load with a trigger; this makes the same change here. */
  private mirrorLoad(id: string, change: Partial<Pick<Load, 'phase' | 'lastEventAt'>>): void {
    this._items.update((list) => list.map((l) => (l.id === id ? { ...l, ...change } : l)));
  }

  /** Driving-time estimate for a driver, from the updates of all their loads. */
  drivingTime(driverId: string, now: number): AetrStatus {
    const loads = this.items().filter((l) => l.driverId === driverId && l.phase !== 'planned');
    return aetrStatus(drivingIntervals(loads.map((l) => this.events.forLoad(l.id)), now), now);
  }

  /** When a load on the road should arrive, with the driver's rests; null if it isn't on the road, has no driver of ours, or the last update is too old. */
  arrival(load: Load, now: number): ArrivalEstimate | null {
    if (!isActive(load.phase) || !load.driverId || isUpdateTooOld(load, now)) return null;
    const events = this.events.forLoad(load.id);
    const lastPlaced = this.events.lastPlaced(load.id);
    // No place recorded yet: the truck left from the first stop.
    const position = lastPlaced?.place ?? load.stops[0].place;
    const positionAt = Date.parse(lastPlaced?.at ?? events[0]?.at ?? new Date(now).toISOString());
    const drivenSince = drivingIntervals([events], now).reduce((sum, iv) => sum + Math.max(0, iv.end - Math.max(iv.start, positionAt)), 0) / 60_000;
    const left = drivingLeft(remainingRoadKm(position, load.stops), drivenSince);
    return estimateArrival(left, this.drivingTime(load.driverId, now), load.phase === 'resting', now);
  }

  private check(input: LoadInput, exceptId?: string): void {
    const duplicate = this.findDuplicate(input.reference, exceptId);
    if (duplicate) throw new Error(duplicate);
    if (!input.stops.some((s) => s.kind === 'loading') || !input.stops.some((s) => s.kind === 'unloading')) {
      throw new Error('The route needs at least one loading and one unloading place.');
    }
  }
}

function normalize(input: LoadInput): LoadInput {
  return {
    ...input,
    reference: input.reference.trim().toUpperCase(),
    cargo: input.cargo.trim(),
    notes: input.notes.trim(),
    tractorId: input.tractorId || null,
    trailerId: input.trailerId || null,
    driverId: input.driverId || null,
    stops: input.stops.map((s) => ({ ...s, address: s.address.trim(), plannedAt: s.plannedAt || null })),
  };
}
