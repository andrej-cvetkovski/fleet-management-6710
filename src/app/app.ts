import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { MatIconRegistry } from '@angular/material/icon';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  template: '<router-outlet />',
})
export class App {
  constructor() {
    // Use Material Symbols (loaded in index.html) for every <mat-icon>.
    inject(MatIconRegistry).setDefaultFontSetClass('material-symbols-outlined');
  }
}
