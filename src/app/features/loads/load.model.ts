import { Place } from '../../core/data/places';

/**
 * Where a load is in its life. "driving" and "resting" are both shown as "In transit";
 * the difference matters for the driving-time (AETR) estimate.
 */
export type LoadPhase = 'planned' | 'driving' | 'resting' | 'at_border' | 'delivered' | 'cancelled';

/** What the dispatcher records as the load moves (usually after a call with the driver). */
export type RoadEventKind =
  | 'departed'
  | 'position'
  | 'break'
  | 'resumed'
  | 'at_border'
  | 'border_crossed'
  | 'unloaded'
  | 'cancelled';

export type StopKind = 'loading' | 'unloading';

export interface Stop {
  kind: StopKind;
  place: Place;
  /** Street, company or gate; optional. */
  address: string;
  /** Planned date and time (ISO), optional. */
  plannedAt: string | null;
}

export interface Load {
  id: string;
  /** The order number, typed by the dispatcher, e.g. "L-26-0420". Unique. */
  reference: string;
  clientId: string;
  tractorId: string | null;
  trailerId: string | null;
  driverId: string | null;
  cargo: string;
  weightKg: number | null;
  priceEur: number | null;
  /** In driving order. At least one loading and one unloading stop. */
  stops: Stop[];
  notes: string;
  /** Changed only by road events (the database enforces this too). */
  phase: LoadPhase;
  /** Time of the latest road event; null while planned. */
  lastEventAt: string | null;
  createdAt: string;
}

export type LoadInput = Omit<Load, 'id' | 'phase' | 'lastEventAt' | 'createdAt'>;

export interface RoadEvent {
  id: string;
  loadId: string;
  kind: RoadEventKind;
  /** When it happened (may be a little in the past: "he crossed 10 minutes ago"). */
  at: string;
  /** Where the truck was, if known. */
  place: Place | null;
  note: string;
  createdAt: string;
}

export type RoadEventInput = Pick<RoadEvent, 'kind' | 'at' | 'place' | 'note'>;

/** What can be corrected afterwards. A wrong kind is undone and recorded again instead. */
export type RoadEventCorrection = Omit<RoadEventInput, 'kind'>;

/* ------------------------------------------------------------------ Labels */

export const PHASE_LABELS: Record<LoadPhase, string> = {
  planned: 'Planned',
  driving: 'In transit',
  resting: 'In transit',
  at_border: 'At border',
  delivered: 'Unloaded',
  cancelled: 'Cancelled',
};

/** Second line under the status, where it adds something. */
export const PHASE_DETAIL: Partial<Record<LoadPhase, string>> = {
  driving: 'Driving',
  resting: 'On a break',
};

export const EVENT_LABELS: Record<RoadEventKind, string> = {
  departed: 'Loaded and departed',
  position: 'Position update',
  break: 'Break started',
  resumed: 'Driving again',
  at_border: 'Arrived at border',
  border_crossed: 'Crossed the border',
  unloaded: 'Unloaded',
  cancelled: 'Load cancelled',
};

export const EVENT_ICONS: Record<RoadEventKind, string> = {
  departed: 'local_shipping',
  position: 'my_location',
  break: 'coffee',
  resumed: 'play_arrow',
  at_border: 'flag',
  border_crossed: 'outlined_flag',
  unloaded: 'inventory',
  cancelled: 'cancel',
};

export const STOP_LABELS: Record<StopKind, string> = { loading: 'Loading', unloading: 'Unloading' };

/* ------------------------------------------------------------------ Status rules */

/** Which updates are possible in each phase. Mirrored by the trigger in supabase/migrations/0002_loads.sql. */
export const NEXT_EVENTS: Record<LoadPhase, readonly RoadEventKind[]> = {
  planned: ['departed', 'cancelled'],
  driving: ['position', 'break', 'at_border', 'unloaded'],
  resting: ['resumed', 'unloaded'],
  at_border: ['border_crossed'],
  delivered: [],
  cancelled: [],
};

export const PHASE_AFTER: Record<RoadEventKind, LoadPhase> = {
  departed: 'driving',
  position: 'driving',
  break: 'resting',
  resumed: 'driving',
  at_border: 'at_border',
  border_crossed: 'driving',
  unloaded: 'delivered',
  cancelled: 'cancelled',
};

/** The phase after an update, or an error if the update makes no sense now. */
export function applyEvent(phase: LoadPhase, kind: RoadEventKind): LoadPhase {
  if (!NEXT_EVENTS[phase].includes(kind)) {
    throw new Error(`"${EVENT_LABELS[kind]}" is not possible while the load is ${describePhase(phase)}.`);
  }
  return PHASE_AFTER[kind];
}

export function describePhase(phase: LoadPhase): string {
  return { planned: 'planned', driving: 'driving', resting: 'on a break', at_border: 'at the border', delivered: 'unloaded', cancelled: 'cancelled' }[phase];
}

/** On the road: the dispatcher should keep it up to date. */
export function isActive(phase: LoadPhase): boolean {
  return phase === 'driving' || phase === 'resting' || phase === 'at_border';
}

/**
 * Only loads that were never on the road can be deleted: the updates of a driven load
 * are also its driver's driving time. Mirrored by supabase/migrations/0007_delete_loads.sql.
 */
export function canDelete(phase: LoadPhase): boolean {
  return phase === 'planned' || phase === 'cancelled';
}

/** Is the driver behind the wheel after this update? Used by the AETR estimate. */
export function isDrivingAfter(kind: RoadEventKind): boolean {
  return PHASE_AFTER[kind] === 'driving';
}

/** Updates that need a place (where the truck is). */
export function needsPlace(kind: RoadEventKind): boolean {
  return kind === 'position' || kind === 'at_border' || kind === 'border_crossed';
}

/* ------------------------------------------------------------------ Update reminders */

/** The dispatcher should update an active load every 15 minutes; after 25 it is overdue. */
export const UPDATE_DUE_MIN = 15;
export const UPDATE_OVERDUE_MIN = 25;

export type UpdateState = 'fresh' | 'due' | 'overdue';

export function updateState(load: Pick<Load, 'phase' | 'lastEventAt'>, now: number): UpdateState {
  if (!isActive(load.phase) || !load.lastEventAt) return 'fresh';
  const minutes = (now - Date.parse(load.lastEventAt)) / 60_000;
  return minutes >= UPDATE_OVERDUE_MIN ? 'overdue' : minutes >= UPDATE_DUE_MIN ? 'due' : 'fresh';
}

/* ------------------------------------------------------------------ Route helpers */

export function firstLoading(load: Pick<Load, 'stops'>): Stop | undefined {
  return load.stops.find((s) => s.kind === 'loading');
}

export function lastUnloading(load: Pick<Load, 'stops'>): Stop | undefined {
  return [...load.stops].reverse().find((s) => s.kind === 'unloading');
}

/** "Skopje, MK → Munich, DE" */
export function routeText(load: Pick<Load, 'stops'>): string {
  const from = firstLoading(load)?.place;
  const to = lastUnloading(load)?.place;
  const label = (p?: Place) => (p ? `${p.city}, ${p.country}` : '?');
  return `${label(from)} → ${label(to)}`;
}

/** "5 min ago", "2 h 10 min ago", "3 days ago" */
export function timeAgo(iso: string | null, now: number): string {
  if (!iso) return '–';
  const minutes = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 48 * 60) return `${formatMinutes(minutes)} ago`;
  return `${Math.round(minutes / 1440)} days ago`;
}

/** 75 -> "1 h 15 min", 45 -> "45 min", 120 -> "2 h" */
export function formatMinutes(total: number): string {
  const m = Math.round(Math.abs(total));
  const h = Math.floor(m / 60);
  const rest = m % 60;
  if (!h) return `${rest} min`;
  return rest ? `${h} h ${rest} min` : `${h} h`;
}
