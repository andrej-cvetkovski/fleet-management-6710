import { Clipboard } from '@angular/cdk/clipboard';
import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { countryName, findCity } from '../../../core/data/locations';
import { PageState } from '../../../shared/page-state/page-state';
import { formatIban } from '../../../shared/validators';
import { formatDateTime } from '../../../shared/datetime';
import { PHASE_LABELS, routeText } from '../../loads/load.model';
import { LoadsStore } from '../../loads/loads.store';
import { VehiclesStore } from '../../vehicles/vehicles.store';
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
  private readonly loadsStore = inject(LoadsStore);
  private readonly vehicles = inject(VehiclesStore);
  protected readonly phaseLabels = PHASE_LABELS;

  protected readonly client = computed(() => {
    this.store.clients(); // re-run when the list changes
    return this.store.byId(this.id());
  });
  protected readonly city = computed(() => findCity(this.client()?.cityId));
  protected readonly country = computed(() => countryName(this.city()?.countryCode));
  protected readonly iban = computed(() => formatIban(this.client()?.iban ?? ''));
  /** This client's loads: on the road first, then planned, then finished. */
  protected readonly loads = computed(() => {
    this.vehicles.items();
    return this.loadsStore.forClient(this.id()).map((load) => ({
      load,
      route: routeText(load),
      truck: this.vehicles.byId(load.tractorId)?.plate ?? '—',
      when: formatDateTime(load.lastEventAt ?? load.stops[0]?.plannedAt),
    }));
  });

  constructor() {
    this.store.load();
    this.loadsStore.load();
    this.vehicles.load();
  }

  protected copy(label: string, value: string): void {
    const ok = this.clipboard.copy(value);
    this.snackBar.open(ok ? `${label} copied` : `Could not copy ${label}`, undefined, { duration: 2500 });
  }
}
