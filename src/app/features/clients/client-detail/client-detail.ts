import { Clipboard } from '@angular/cdk/clipboard';
import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { DEMO_LOADS, ETA_LABELS, LOAD_STATUS_LABELS } from '../../../core/data/demo-data';
import { countryName, findCity } from '../../../core/data/locations';
import { PageState } from '../../../shared/page-state/page-state';
import { formatIban } from '../../../shared/validators';
import { ClientsStore } from '../clients.store';

@Component({
  selector: 'app-client-detail',
  imports: [RouterLink, MatButtonModule, MatIconModule, MatTooltipModule, PageState],
  templateUrl: './client-detail.html',
  styleUrl: './client-detail.scss',
})
export class ClientDetail {
  /** From the route, /clients/:id */
  readonly id = input.required<string>();

  private readonly clipboard = inject(Clipboard);
  private readonly snackBar = inject(MatSnackBar);
  protected readonly store = inject(ClientsStore);
  protected readonly statusLabels = LOAD_STATUS_LABELS;
  protected readonly etaLabels = ETA_LABELS;

  protected readonly client = computed(() => {
    this.store.clients(); // re-run when the list changes
    return this.store.byId(this.id());
  });
  protected readonly city = computed(() => findCity(this.client()?.cityId));
  protected readonly country = computed(() => countryName(this.city()?.countryCode));
  protected readonly iban = computed(() => formatIban(this.client()?.iban ?? ''));
  protected readonly loads = computed(() => DEMO_LOADS.filter((l) => l.clientId === this.id()));

  constructor() {
    this.store.load();
  }

  protected copy(label: string, value: string): void {
    const ok = this.clipboard.copy(value);
    this.snackBar.open(ok ? `${label} copied` : `Could not copy ${label}`, undefined, { duration: 2500 });
  }
}
