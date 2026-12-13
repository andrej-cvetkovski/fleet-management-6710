import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

/** Temporary page for feature areas that are routed but not built yet. Inputs come from route data. */
@Component({
  selector: 'app-coming-soon',
  imports: [RouterLink, MatButtonModule, MatIconModule],
  template: `
    <header class="page-header">
      <div>
        <h1>{{ heading() }}</h1>
        <p>{{ description() }}</p>
      </div>
    </header>

    <section class="panel empty">
      <mat-icon class="empty-icon">{{ icon() }}</mat-icon>
      <h2>Coming soon</h2>
      <p class="muted">This screen is next on the build plan.</p>
      <a mat-stroked-button routerLink="/dashboard">Back to dashboard</a>
    </section>
  `,
  styles: `
    .empty {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
      padding: 64px 24px;
      text-align: center;
    }
    .empty-icon {
      width: 56px;
      height: 56px;
      font-size: 56px;
      color: var(--mat-sys-primary);
      opacity: 0.8;
    }
    h2 {
      font: var(--mat-sys-title-large);
    }
    p {
      margin: 0 0 12px;
    }
  `,
})
export class ComingSoon {
  readonly heading = input('');
  readonly description = input('');
  readonly icon = input('construction');
}
