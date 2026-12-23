import { Component, ElementRef, ViewEncapsulation, afterNextRender, effect, input, output, viewChild } from '@angular/core';
import * as L from 'leaflet';

export type MarkerKind = 'truck' | 'loading' | 'unloading' | 'update';

export interface MapMarker {
  id: string;
  lat: number;
  lng: number;
  kind: MarkerKind;
  /** Shown on the pin (trucks) and in the tooltip. */
  label: string;
  tooltip?: string;
  /** Truck pins: the reminder state colours the pin. */
  tone?: 'fresh' | 'due' | 'overdue';
}

/** Europe, for an empty map. */
const EUROPE: L.LatLngBoundsExpression = [
  [35, -10],
  [60, 35],
];

/**
 * An OpenStreetMap map with truck pins, loading/unloading stops and an optional route line.
 * The same information is always in a table or list next to it, so the map is an extra, not the only way.
 */
@Component({
  selector: 'app-loads-map',
  template: `<div #map class="loads-map" [style.height]="height()" role="region" [attr.aria-label]="ariaLabel()"></div>`,
  styleUrl: './loads-map.scss',
  encapsulation: ViewEncapsulation.None,
})
export class LoadsMap {
  readonly markers = input<MapMarker[]>([]);
  /** Points of the route line, in order. */
  readonly path = input<[number, number][]>([]);
  readonly height = input('360px');
  readonly ariaLabel = input('Map');
  readonly selected = output<string>();

  private readonly element = viewChild.required<ElementRef<HTMLElement>>('map');
  private map?: L.Map;
  private readonly layer = L.layerGroup();

  constructor() {
    afterNextRender(() => {
      this.map = L.map(this.element().nativeElement, { scrollWheelZoom: false, attributionControl: true });
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 18,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }).addTo(this.map);
      this.layer.addTo(this.map);
      this.draw();
    });

    effect(() => {
      this.markers();
      this.path();
      this.draw();
    });
  }

  ngOnDestroy(): void {
    this.map?.remove();
  }

  private draw(): void {
    const map = this.map;
    if (!map) return;
    this.layer.clearLayers();
    const points: L.LatLngExpression[] = [];

    const path = this.path();
    if (path.length > 1) {
      L.polyline(path, { color: '#1f4fa8', weight: 3, opacity: 0.7, dashArray: '6 6' }).addTo(this.layer);
      points.push(...path);
    }

    for (const m of this.markers()) {
      const at: L.LatLngExpression = [m.lat, m.lng];
      points.push(at);
      const marker =
        m.kind === 'truck'
          ? L.marker(at, {
              icon: L.divIcon({
                className: `map-truck ${m.tone ?? 'fresh'}`,
                html: `<span class="material-symbols-outlined" aria-hidden="true">local_shipping</span><span>${escapeHtml(m.label)}</span>`,
                iconSize: undefined,
                iconAnchor: [14, 14],
              }),
              keyboard: true,
              title: m.tooltip ?? m.label,
            })
          : L.circleMarker(at, {
              radius: m.kind === 'update' ? 5 : 8,
              color: '#ffffff',
              weight: 2,
              fillColor: m.kind === 'loading' ? '#1b6b35' : m.kind === 'unloading' ? '#a3261c' : '#1f4fa8',
              fillOpacity: 1,
            });
      marker.bindTooltip(escapeHtml(m.tooltip ?? m.label), { direction: 'top', offset: [0, -8] });
      if (m.kind === 'truck') marker.on('click keypress', () => this.selected.emit(m.id));
      marker.addTo(this.layer);
    }

    if (points.length === 1) map.setView(points[0], 8);
    else if (points.length > 1) map.fitBounds(L.latLngBounds(points), { padding: [32, 32], maxZoom: 9 });
    else map.fitBounds(EUROPE);
  }
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}
