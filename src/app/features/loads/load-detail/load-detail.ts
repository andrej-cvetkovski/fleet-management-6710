import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { AuthService } from '../../../core/auth/auth.service';
import { Clock } from '../../../core/clock';
import { placeLabel, placeShort } from '../../../core/data/places';
import { formatDateTime, formatWhen } from '../../../shared/datetime';
import { confirmAction } from '../../../shared/confirm-dialog/confirm-dialog';
import { PageState } from '../../../shared/page-state/page-state';
import { ClientsStore } from '../../clients/clients.store';
import { DriversStore, driverName } from '../../drivers/drivers.store';
import { VehiclesStore } from '../../vehicles/vehicles.store';
import { DrivingTimePanel } from '../driving-time/driving-time-panel';
import { PLAN, isUpdateTooOld, minutesLate, stopsText } from '../arrival';
import {
  EVENT_ICONS,
  EVENT_LABELS,
  NEXT_EVENTS,
  PHASE_DETAIL,
  PHASE_LABELS,
  RoadEvent,
  RoadEventKind,
  STOP_LABELS,
  UPDATE_DUE_MIN,
  formatMinutes,
  isActive,
  lastUnloading,
  timeAgo,
  updateState,
} from '../load.model';
import { LoadsStore } from '../loads.store';
import { LoadsMap, MapMarker } from '../loads-map/loads-map';
import { RoadEventDialog, RoadEventDialogData } from '../road-event-dialog/road-event-dialog';

@Component({
  selector: 'app-load-detail',
  imports: [DecimalPipe, RouterLink, MatButtonModule, MatIconModule, PageState, LoadsMap, DrivingTimePanel],
  templateUrl: './load-detail.html',
  styleUrl: './load-detail.scss',
})
export class LoadDetail {
  /** From the route, /loads/:id */
  readonly id = input.required<string>();

  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly router = inject(Router);
  private readonly clock = inject(Clock);
  protected readonly store = inject(LoadsStore);
  protected readonly clients = inject(ClientsStore);
  protected readonly vehicles = inject(VehiclesStore);
  protected readonly drivers = inject(DriversStore);
  protected readonly canEdit = inject(AuthService).canEditLoads;

  protected readonly phaseLabels = PHASE_LABELS;
  protected readonly phaseDetail = PHASE_DETAIL;
  protected readonly eventLabels = EVENT_LABELS;
  protected readonly eventIcons = EVENT_ICONS;
  protected readonly stopLabels = STOP_LABELS;
  protected readonly placeLabel = placeLabel;
  protected readonly placeShort = placeShort;
  protected readonly formatDateTime = formatDateTime;
  protected readonly dueMinutes = UPDATE_DUE_MIN;

  protected readonly loading = computed(() => this.store.loading() || this.store.events.loading());
  protected readonly load = computed(() => {
    this.store.items();
    return this.store.byId(this.id());
  });
  protected readonly client = computed(() => {
    this.clients.items();
    return this.clients.byId(this.load()?.clientId);
  });
  protected readonly tractor = computed(() => {
    this.vehicles.items();
    return this.vehicles.byId(this.load()?.tractorId);
  });
  protected readonly trailer = computed(() => {
    this.vehicles.items();
    return this.vehicles.byId(this.load()?.trailerId);
  });
  protected readonly driver = computed(() => {
    this.drivers.items();
    return this.drivers.byId(this.load()?.driverId);
  });
  protected readonly driverName = computed(() => {
    const d = this.driver();
    return d ? driverName(d) : '';
  });

  /** Oldest first (for the map line); the timeline shows them newest first. */
  protected readonly events = computed(() => this.store.events.forLoad(this.id()));
  protected readonly timeline = computed(() => [...this.events()].reverse());
  protected readonly nextEvents = computed(() => {
    const l = this.load();
    return l ? NEXT_EVENTS[l.phase] : [];
  });

  protected readonly update = computed(() => {
    const l = this.load();
    return l ? updateState(l, this.clock.now()) : 'fresh';
  });
  protected readonly updatedAgo = computed(() => timeAgo(this.load()?.lastEventAt ?? null, this.clock.now()));
  protected readonly isActive = computed(() => !!this.load() && isActive(this.load()!.phase));
  protected readonly lastPlace = computed(() => this.store.events.lastPlaced(this.id())?.place ?? null);

  /** When the truck should arrive, with the driver's breaks and rests. */
  protected readonly arrival = computed(() => {
    const l = this.load();
    if (!l) return null;
    this.store.items();
    this.store.events.items();
    const now = this.clock.now();
    const estimate = this.store.arrival(l, now);
    if (!estimate) return null;
    const late = minutesLate(estimate.arrival, lastUnloading(l)?.plannedAt);
    return {
      when: estimate.drivingMin > 0 ? formatWhen(new Date(estimate.arrival).toISOString(), now) : null,
      place: placeLabel(lastUnloading(l)?.place),
      driving: formatMinutes(estimate.drivingMin),
      stops: stopsText(estimate),
      late: late ? formatMinutes(late) : '',
      weeklyLimitAhead: estimate.weeklyLimitAhead,
    };
  });
  protected readonly updateTooOld = computed(() => {
    const l = this.load();
    return !!l?.driverId && isUpdateTooOld(l, this.clock.now());
  });
  protected readonly planSpeed = PLAN.speedKmh;

  protected readonly markers = computed<MapMarker[]>(() => {
    const l = this.load();
    if (!l) return [];
    const stops: MapMarker[] = l.stops.map((s, i) => ({
      id: `stop-${i}`,
      lat: s.place.lat,
      lng: s.place.lng,
      kind: s.kind,
      label: `${i + 1}. ${STOP_LABELS[s.kind]}: ${placeShort(s.place)}${s.plannedAt ? ' · ' + formatDateTime(s.plannedAt) : ''}`,
    }));
    const updates: MapMarker[] = this.events()
      .filter((e) => e.place)
      .map((e) => ({ id: e.id, lat: e.place!.lat, lng: e.place!.lng, kind: 'update', label: `${EVENT_LABELS[e.kind]}: ${placeShort(e.place)} · ${formatDateTime(e.at)}` }));
    const last = this.lastPlace();
    const truck: MapMarker[] =
      last && this.isActive()
        ? [{ id: l.id, lat: last.lat, lng: last.lng, kind: 'truck', label: this.tractor()?.plate ?? l.reference, tooltip: `Last known position: ${placeShort(last)}`, tone: this.update() }]
        : [];
    return [...stops, ...updates, ...truck];
  });

  /** Where the truck has been, in order: loading place, then each update with a place. */
  protected readonly path = computed<[number, number][]>(() => {
    const l = this.load();
    if (!l) return [];
    const start = l.stops[0]?.place;
    const visited = this.events().filter((e) => e.place).map((e) => [e.place!.lat, e.place!.lng] as [number, number]);
    return start && !visited.length ? [] : [...(start ? [[start.lat, start.lng] as [number, number]] : []), ...visited];
  });

  constructor() {
    this.store.load();
    this.clients.load();
    this.vehicles.load();
    this.drivers.load();
  }

  protected when(iso: string): string {
    return formatWhen(iso, this.clock.now());
  }

  protected deleteLoad(): void {
    const load = this.load();
    if (!load) return;
    const driven = load.phase !== 'planned' && load.phase !== 'cancelled';
    const notes = [
      `Are you sure you want to delete ${load.reference}?`,
      isActive(load.phase) ? 'It is on the road now.' : '',
      driven ? 'Its road updates will be deleted too.' : '',
      driven && load.driverId ? `Its driving will no longer count in ${this.driverName() || 'the driver'}'s driving time.` : '',
      'Invoices keep their details. This cannot be undone.',
    ];
    confirmAction(this.dialog, {
      title: `Delete ${load.reference}?`,
      message: notes.filter(Boolean).join(' '),
      confirm: 'Delete load',
    }).subscribe(async (ok) => {
      if (!ok) return;
      try {
        await this.store.remove(load.id);
        this.snackBar.open(`${load.reference} deleted`, undefined, { duration: 2500 });
        await this.router.navigateByUrl('/loads');
      } catch (e) {
        this.snackBar.open(e instanceof Error ? e.message : 'The load could not be deleted.', 'Close');
      }
    });
  }

  /** Changes the time, place or note of an update. */
  protected correct(event: RoadEvent): void {
    const load = this.load();
    if (!load) return;
    this.dialog
      .open<RoadEventDialog, RoadEventDialogData, RoadEvent>(RoadEventDialog, {
        data: { load, kind: event.kind, event },
        width: '640px',
        maxWidth: '95vw',
        autoFocus: 'dialog',
      })
      .afterClosed()
      .subscribe((saved) => {
        if (saved) this.snackBar.open('Update corrected', undefined, { duration: 2500 });
      });
  }

  /** Removes the latest update, e.g. when the wrong kind was recorded. */
  protected undo(event: RoadEvent): void {
    confirmAction(this.dialog, {
      title: `Undo "${EVENT_LABELS[event.kind]}"?`,
      message: 'The update will be removed and the load goes back to the status it had before. The driving time is worked out again.',
      confirm: 'Undo update',
    }).subscribe(async (ok) => {
      if (!ok) return;
      try {
        await this.store.undoLastEvent(event.loadId, event.id);
        this.snackBar.open('Update removed', undefined, { duration: 2500 });
      } catch (e) {
        this.snackBar.open(e instanceof Error ? e.message : 'The update could not be removed.', 'Close');
      }
    });
  }

  protected record(kind: RoadEventKind): void {
    const load = this.load();
    if (!load) return;
    // Suggest a sensible place: the unloading city when unloading, otherwise the last known position.
    const place = kind === 'unloaded' ? lastUnloading(load)?.place : kind === 'departed' ? load.stops[0]?.place : this.lastPlace();
    this.dialog
      .open<RoadEventDialog, RoadEventDialogData, RoadEvent>(RoadEventDialog, {
        data: { load, kind, place: kind === 'break' || kind === 'resumed' ? null : place },
        width: '640px',
        maxWidth: '95vw',
        autoFocus: 'dialog',
      })
      .afterClosed()
      .subscribe((event) => {
        if (event) this.snackBar.open(`${EVENT_LABELS[event.kind]} recorded`, undefined, { duration: 2500 });
      });
  }
}
