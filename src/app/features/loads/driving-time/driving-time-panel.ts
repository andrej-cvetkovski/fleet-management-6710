import { Component, computed, inject, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { Clock } from '../../../core/clock';
import { NEXT_STOP_LABELS } from '../aetr';
import { formatMinutes } from '../load.model';
import { LoadsStore } from '../loads.store';
import { drivingMeters, drivingSummary } from './driving-time';

/** The driver's AETR driving time: what the next required stop is, and each limit as a bar. */
@Component({
  selector: 'app-driving-time-panel',
  imports: [MatIconModule],
  template: `
    @if (loads.loading() || loads.events.loading()) {
      <p class="muted" role="status">Working out driving time…</p>
    } @else {
      @let s = status();
      <div class="headline" [class]="summary().tone" role="status">
        <mat-icon aria-hidden="true">{{ summary().icon }}</mat-icon>
        <div>
          <strong>{{ headline() }}</strong>
          <div class="muted small">{{ detail() }}</div>
        </div>
      </div>

      <ul class="meters">
        @for (m of meters(); track m.label) {
          <li>
            <div class="meter-text">
              <span>{{ m.label }}</span>
              <span class="muted">{{ m.text }}</span>
            </div>
            <div class="track" aria-hidden="true">
              <span class="fill" [class]="m.tone" [style.width.%]="m.percent"></span>
            </div>
          </li>
        }
      </ul>
      @if (s.extensionsLeft < 2) {
        <p class="muted small">10-hour days left this week: {{ s.extensionsLeft }}</p>
      }
      <p class="muted small note">
        Estimate from the dispatcher's updates, not the tachograph. AETR rules: 4 h 30 of driving, then a 45-minute break
        (or 15 + 30 minutes); 9 h a day (10 h twice a week); 56 h a week; 90 h in two weeks.
      </p>
    }
  `,
  styles: `
    .headline {
      display: flex;
      gap: 12px;
      align-items: flex-start;
      padding: 12px;
      border-radius: 12px;
      background: #eef1f6;
      margin-bottom: 16px;

      mat-icon {
        flex: none;
      }
      &.ok {
        background: #e3f4e8;
        mat-icon { color: #1b6b35; }
      }
      &.due {
        background: #fff1d6;
        mat-icon { color: #8a5300; }
      }
      &.expired {
        background: #fde4e2;
        mat-icon { color: #a3261c; }
      }
    }
    .meters {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      gap: 12px;
    }
    .meter-text {
      display: flex;
      justify-content: space-between;
      gap: 8px;
      font-size: 14px;
      margin-bottom: 4px;
    }
    .track {
      height: 8px;
      border-radius: 4px;
      background: #e6e9ef;
      overflow: hidden;
    }
    .fill {
      display: block;
      height: 100%;
      border-radius: 4px;
      background: #0aac23;
      &.due { background: #fbb315; }
      &.expired { background: #dc3c3d; }
    }
    .note {
      margin-top: 16px;
    }
  `,
})
export class DrivingTimePanel {
  readonly driverId = input.required<string>();

  protected readonly loads = inject(LoadsStore);
  private readonly clock = inject(Clock);

  protected readonly status = computed(() => {
    this.loads.items();
    this.loads.events.items();
    return this.loads.drivingTime(this.driverId(), this.clock.now());
  });
  protected readonly summary = computed(() => drivingSummary(this.status()));
  protected readonly meters = computed(() => drivingMeters(this.status()));

  protected readonly headline = computed(() => {
    const s = this.status();
    const label = NEXT_STOP_LABELS[s.next.kind];
    if (!s.driving && s.breakStillNeededMin > 0) return `On a break for ${formatMinutes(s.restingMin ?? 0)}`;
    if (s.next.inMin <= 0) return `Needs a ${label} now`;
    if (s.driving) return `${capitalize(label)} in ${formatMinutes(s.next.inMin)} of driving`;
    if (!s.hasData) return 'No driving logged';
    return `Not driving · ${formatMinutes(s.next.inMin)} of driving left before the ${label}`;
  });

  protected readonly detail = computed(() => {
    const s = this.status();
    if (!s.driving && s.breakStillNeededMin > 0) {
      return `${formatMinutes(s.breakStillNeededMin)} more for a full break.`;
    }
    if (s.next.inMin <= 0) return `Over by ${formatMinutes(-s.next.inMin)}.`;
    if (!s.hasData) return 'Counted as rested: the full 4 h 30 is available.';
    if (!s.driving && s.restingMin !== null) return `Stopped for ${formatMinutes(s.restingMin)}.`;
    return 'Based on the latest update.';
  });
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
