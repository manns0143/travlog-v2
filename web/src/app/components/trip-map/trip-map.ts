/// <reference types="google.maps" />
import {
  Component,
  ElementRef,
  OnDestroy,
  afterNextRender,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import type { DayLines, LatLng, Pin, Stop } from '@travlog/shared';
import { apiErrorMessage } from '../../core/api-error';
import { pinsForDay } from '../../core/maps/day-pins';
import { flightArc } from '../../core/maps/geometry';
import { createHtmlMarker } from '../../core/maps/html-marker';
import { BED_SVG, PLANE_SVG } from '../../core/maps/icons';
import { MapLoaderService, type MapsLibs } from '../../core/maps/map-loader.service';
import { MAP_STYLE } from '../../core/maps/map-style';
import { MyLocationService, type MyPosition } from '../../core/maps/my-location.service';
import { createPinLayer, type PinLayer } from '../../core/maps/pin-layer';
import { ToastService } from '../../core/toast.service';

const BLUE = '#007AFF';

const dashed = (repeat: string): google.maps.IconSequence[] => [
  {
    icon: { path: 'M 0,-1 0,1', strokeColor: BLUE, strokeOpacity: 1, strokeWeight: 3, scale: 3 },
    offset: '0',
    repeat,
  },
];

// A function, because google.maps.SymbolPath only exists once the map script has loaded
const dotted = (repeat: string): google.maps.IconSequence[] => [
  {
    icon: {
      path: google.maps.SymbolPath.CIRCLE,
      scale: 2.2,
      fillColor: BLUE,
      fillOpacity: 1,
      strokeOpacity: 0,
    },
    offset: '0',
    repeat,
  },
];

/** Something drawn on the map that can be removed again. */
interface Drawn {
  setMap(map: google.maps.Map | null): void;
}

@Component({
  selector: 'tl-trip-map',
  template: `
    <div #canvas class="canvas"></div>
    @if (error()) {
      <p class="map-error">{{ error() }}</p>
    }
    @if (ready()) {
      <button
        type="button"
        class="locate"
        [class.on]="following()"
        [class.finding]="myLocation.status() === 'finding'"
        aria-label="My location"
        (click)="locate()"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 4 4 10.5l7 2.5 2.5 7z" /></svg>
      </button>
    }
  `,
  styleUrl: './trip-map.scss',
})
export class TripMap implements OnDestroy {
  /** The day's stops, in order. */
  readonly stops = input<Stop[]>([]);
  /** The day's lines, from GET /lines (null while loading). */
  readonly lines = input<DayLines | null>(null);
  readonly selectedId = input<string | null>(null);
  /** The trip's shared pins (all days). */
  readonly pins = input<Pin[]>([]);
  readonly showPins = input(true);
  readonly selectedPinId = input<string | null>(null);
  /** Frame these points instead of the day's stops (the country page). */
  readonly fitPoints = input<LatLng[] | null>(null);
  /** Space (px) covered by other UI on each side, so pins aren't hidden under it. */
  readonly padding = input<google.maps.Padding>({ top: 40, right: 40, bottom: 40, left: 40 });
  readonly stopSelected = output<string>();
  readonly pinSelected = output<string>();

  private readonly canvas = viewChild.required<ElementRef<HTMLDivElement>>('canvas');
  private readonly loader = inject(MapLoaderService);
  private readonly toast = inject(ToastService);
  protected readonly myLocation = inject(MyLocationService);

  protected readonly error = signal<string | null>(null);
  protected readonly ready = signal(false);
  /** The locate button is blue while the map is centred on you. */
  protected readonly following = signal(false);

  private libs: MapsLibs | null = null;
  private map: google.maps.Map | null = null;
  private pinLayer: PinLayer | null = null;
  private drawn: Drawn[] = [];
  private readonly pinElements = new Map<string, HTMLElement>();

  // My Location
  private meDot: google.maps.OverlayView | null = null;
  private meHalo: google.maps.Circle | null = null;
  private centreOnNextFix = false;

  constructor() {
    afterNextRender(() => void this.init());

    // Redraw the day whenever its stops or lines change
    effect(() => {
      const stops = this.stops();
      const lines = this.lines();
      if (!this.ready()) return;
      untracked(() => this.draw(stops, lines));
    });

    effect(() => {
      const id = this.selectedId();
      if (!this.ready()) return;
      untracked(() => this.highlight(id));
    });

    // Shared pins live in their own layer, independent of the day
    effect(() => {
      const pins = this.showPins() ? this.pins() : [];
      if (!this.ready()) return;
      untracked(() => this.pinLayer?.setPins(pins));
    });

    effect(() => {
      const id = this.selectedPinId();
      if (!this.ready()) return;
      untracked(() => this.pinLayer?.select(id));
    });

    effect(() => {
      const points = this.fitPoints();
      if (!points || !this.ready()) return;
      untracked(() => this.fit(points));
    });

    // My Location: move the blue dot with each new fix
    effect(() => {
      const me = this.myLocation.position();
      if (!this.ready()) return;
      untracked(() => this.drawMe(me));
    });

    // My Location: say why it failed
    effect(() => {
      const message = this.myLocation.error();
      if (!message) return;
      untracked(() => {
        this.following.set(false);
        this.centreOnNextFix = false;
        this.toast.show(message);
      });
    });
  }

  private async init(): Promise<void> {
    try {
      this.libs = await this.loader.load();
      this.map = new this.libs.maps.Map(this.canvas().nativeElement, {
        center: { lat: 20, lng: 0 },
        zoom: 2,
        styles: MAP_STYLE,
        disableDefaultUI: true,
        gestureHandling: 'greedy',
        clickableIcons: false,
        keyboardShortcuts: false,
        backgroundColor: '#F4F3EF',
      });
      this.pinLayer = createPinLayer(this.libs.maps, this.map, (id) => this.pinSelected.emit(id));
      // Moving the map by hand stops "following"
      this.map.addListener('dragstart', () => this.following.set(false));
      this.ready.set(true);
    } catch (err) {
      this.error.set(
        err instanceof HttpErrorResponse && err.status === 429
          ? apiErrorMessage(err)
          : 'Couldn’t load the map. Check your connection.',
      );
    }
  }

  /* ---------- My Location ---------- */

  protected locate(): void {
    const me = this.myLocation.position();
    this.following.set(true);
    if (me) {
      this.centreOn(me);
    } else {
      this.centreOnNextFix = true;
      this.myLocation.start();
    }
  }

  private centreOn(me: MyPosition): void {
    const map = this.map!;
    map.panTo({ lat: me.lat, lng: me.lng });
    if ((map.getZoom() ?? 0) < 15) map.setZoom(15);
  }

  private drawMe(me: MyPosition | null): void {
    const { maps } = this.libs!;
    const map = this.map!;

    this.meDot?.setMap(null);
    this.meDot = null;
    if (!me) {
      this.meHalo?.setMap(null);
      this.meHalo = null;
      return;
    }

    const dot = document.createElement('div');
    dot.className = 'tl-me';
    this.meDot = createHtmlMarker(maps, map, { lat: me.lat, lng: me.lng }, dot);

    if (this.meHalo) {
      this.meHalo.setCenter({ lat: me.lat, lng: me.lng });
      this.meHalo.setRadius(me.accuracy);
    } else {
      this.meHalo = new maps.Circle({
        map,
        center: { lat: me.lat, lng: me.lng },
        radius: me.accuracy,
        fillColor: BLUE,
        fillOpacity: 0.1,
        strokeOpacity: 0,
        clickable: false,
      });
    }

    if (this.centreOnNextFix) {
      this.centreOnNextFix = false;
      this.centreOn(me);
    }
  }

  /* ---------- The day ---------- */

  private line(path: LatLng[] | google.maps.LatLng[], options: google.maps.PolylineOptions): void {
    const polyline = new this.libs!.maps.Polyline({
      path,
      map: this.map,
      clickable: false,
      geodesic: false,
      ...options,
    });
    this.drawn.push(polyline);
  }

  private draw(stops: Stop[], lines: DayLines | null): void {
    const { maps, geometry } = this.libs!;
    const map = this.map!;

    for (const item of this.drawn) item.setMap(null);
    this.drawn = [];
    this.pinElements.clear();

    // Lines first, so pins sit on top
    for (const segment of lines?.segments ?? []) {
      if (segment.type === 'road') {
        if (segment.polyline) {
          const path = geometry.encoding.decodePath(segment.polyline);
          this.line(path, { strokeColor: '#FFFFFF', strokeWeight: 8, strokeOpacity: 1, zIndex: 1 });
          this.line(path, { strokeColor: BLUE, strokeWeight: 4.5, strokeOpacity: 1, zIndex: 2 });
        } else {
          // No route yet (or the limit was reached): dashed straight line, like v1
          this.line(segment.points, {
            strokeColor: BLUE,
            strokeOpacity: 0,
            icons: dashed('12px'),
            zIndex: 2,
          });
        }
      } else if (segment.type === 'boat') {
        this.line([segment.from, segment.to], {
          strokeOpacity: 0,
          icons: dotted('10px'),
          zIndex: 2,
        });
      } else if (segment.type === 'cable') {
        this.line([segment.from, segment.to], {
          strokeColor: BLUE,
          strokeWeight: 2,
          strokeOpacity: 0.9,
          zIndex: 2,
        });
      } else {
        const path = flightArc(segment.from, segment.to);
        this.line(path, { strokeOpacity: 0, icons: dashed('14px'), zIndex: 2 });
        const heading = geometry.spherical.computeHeading(path[30]!, path[34]!);
        const plane = document.createElement('div');
        plane.className = 'tl-plane';
        plane.innerHTML = PLANE_SVG;
        (plane.firstElementChild as HTMLElement).style.transform = `rotate(${heading}deg)`;
        this.drawn.push(createHtmlMarker(maps, map, path[32]!, plane));
      }
    }

    for (const pin of pinsForDay(stops)) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = pin.hotel ? 'tl-pin hotel' : 'tl-pin';
      if (pin.hotel) button.innerHTML = BED_SVG;
      else button.textContent = pin.label;
      button.setAttribute('aria-label', pin.name);
      button.addEventListener('click', () => this.stopSelected.emit(pin.stopIds[0]!));

      for (const id of pin.stopIds) this.pinElements.set(id, button);
      this.drawn.push(createHtmlMarker(maps, map, pin.location, button));
    }

    this.fit(stops.map((s) => s.location));
    this.highlight(this.selectedId());
  }

  private fit(points: LatLng[]): void {
    const map = this.map!;
    if (points.length === 0) return;
    this.following.set(false);
    if (points.length === 1) {
      map.setCenter(points[0]!);
      map.setZoom(15);
      return;
    }
    const bounds = new google.maps.LatLngBounds();
    for (const point of points) bounds.extend(point);
    map.fitBounds(bounds, this.padding());
  }

  private highlight(id: string | null): void {
    for (const element of this.pinElements.values()) element.classList.remove('lit');
    if (id) this.pinElements.get(id)?.classList.add('lit');
  }

  ngOnDestroy(): void {
    for (const item of this.drawn) item.setMap(null);
    this.drawn = [];
    this.pinLayer?.remove();
    // GPS off when leaving the trip page
    this.meDot?.setMap(null);
    this.meHalo?.setMap(null);
    this.myLocation.stop();
  }
}
