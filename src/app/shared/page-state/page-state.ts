import { Component, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

/**
 * One look for loading, empty, error and not-found states on every screen.
 * Buttons (e.g. "Try again", "Add client") go inside as content.
 */
@Component({
  selector: 'app-page-state',
  imports: [MatIconModule, MatProgressSpinnerModule],
  template: `
    @if (kind() === 'loading') {
      <mat-spinner diameter="36" />
      <p class="muted" role="status">{{ title() || 'Loading…' }}</p>
    } @else {
      <mat-icon class="icon" [class.error]="kind() === 'error'">{{ icon() }}</mat-icon>
      <h2 [attr.role]="kind() === 'error' ? 'alert' : null">{{ title() }}</h2>
      @if (message()) {
        <p class="muted">{{ message() }}</p>
      }
      <div class="actions"><ng-content /></div>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
      padding: 48px 24px;
      text-align: center;
    }
    .icon {
      width: 48px;
      height: 48px;
      font-size: 48px;
      color: var(--mat-sys-outline);
    }
    .icon.error {
      color: var(--mat-sys-error);
    }
    h2 {
      font: var(--mat-sys-title-medium);
    }
    p {
      margin: 0;
      max-width: 420px;
    }
    .actions {
      display: flex;
      gap: 8px;
      margin-top: 8px;
    }
  `,
})
export class PageState {
  readonly kind = input<'loading' | 'empty' | 'error'>('empty');
  readonly icon = input('inbox');
  readonly title = input('');
  readonly message = input('');
}
