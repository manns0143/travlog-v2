import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { geoGraticule10, geoOrthographic, geoPath, type GeoPermissibleObjects } from 'd3-geo';
import { countryName, type CountryCode } from '@travlog/shared';
import { flagEmoji } from '../../core/countries';
import { CountriesGeoService, type CountryShape } from '../../core/globe/countries-geo.service';
import { GLOBE_COLORS, visitedShade, type GlobeSummary } from '../../core/globe/globe-data';
import { countryAt, dragRotation, focusRotation, type Rotation } from '../../core/globe/globe-math';

/** A finger that moves less than this is a tap, not a drag. */
const TAP_SLOP = 6;
const SPHERE: GeoPermissibleObjects = { type: 'Sphere' };

/** The home-screen globe: visited countries in orange, the next trip's country pulsing blue. */
@Component({
  selector: 'tl-globe',
  template: `
    <div class="stage" #stage>
      <canvas #base class="layer" aria-hidden="true"></canvas>
      <canvas
        #pulse
        class="layer touch"
        role="img"
        [attr.aria-label]="caption()"
        (pointerdown)="onDown($event)"
        (pointermove)="onMove($event)"
        (pointerup)="onUp($event)"
        (pointercancel)="onCancel()"
      ></canvas>
      @if (state() === 'loading') {
        <span class="hint">Loading the globe…</span>
      } @else if (state() === 'error') {
        <span class="hint">Couldn’t load the globe.</span>
      }
    </div>
    <p class="caption">{{ caption() }}</p>
  `,
  styleUrl: './globe.scss',
})
export class Globe {
  readonly summary = input.required<GlobeSummary>();
  /** Where to face when there's no upcoming trip (your home country). */
  readonly focus = input<CountryCode | null>(null);
  readonly countryPicked = output<string>();

  private readonly geo = inject(CountriesGeoService);
  private readonly stage = viewChild.required<ElementRef<HTMLDivElement>>('stage');
  private readonly base = viewChild.required<ElementRef<HTMLCanvasElement>>('base');
  private readonly pulse = viewChild.required<ElementRef<HTMLCanvasElement>>('pulse');

  protected readonly state = signal<'loading' | 'ready' | 'error'>('loading');

  protected readonly caption = computed(() => {
    const { visits, next } = this.summary();
    const parts: string[] = [];
    if (visits.size > 0)
      parts.push(`${visits.size} ${visits.size === 1 ? 'country' : 'countries'} visited`);
    if (next) parts.push(`Next: ${flagEmoji(next.country)} ${countryName(next.country)}`);
    return parts.join(' · ') || 'Add a trip, or a country you’ve been to, to colour it in.';
  });

  private shapes: CountryShape[] = [];
  /** Lighter outlines, drawn while a finger is spinning the globe. */
  private lightShapes: CountryShape[] = [];
  private moving = false;
  private readonly projection = geoOrthographic().clipAngle(90).precision(0.5);
  private rotation: Rotation = [-78, -20, 0]; // India-ish, until we know better
  private aimed = false;
  private size = 0;
  private dpr = 1;
  private drawQueued = false;
  private pulseFrame = 0;
  private readonly reducedMotion =
    typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  private drag: { id: number; x: number; y: number; start: Rotation; moved: boolean } | null = null;

  constructor() {
    const destroyRef = inject(DestroyRef);

    afterNextRender(() => {
      const resize = () => this.resize();
      resize();
      if (typeof ResizeObserver !== 'undefined') {
        const observer = new ResizeObserver(resize);
        observer.observe(this.stage().nativeElement);
        destroyRef.onDestroy(() => observer.disconnect());
      }
      void this.load();
    });

    // New trips (or a new home country): re-aim once, and redraw
    effect(() => {
      this.summary();
      this.focus();
      if (this.state() !== 'ready') return;
      this.aim();
      this.queueDraw();
    });

    destroyRef.onDestroy(() => cancelAnimationFrame(this.pulseFrame));
  }

  private async load(): Promise<void> {
    try {
      this.shapes = await this.geo.load();
      // The light version is a nice-to-have: without it, dragging just uses the detailed one
      this.lightShapes = await this.geo.load('110m').catch(() => this.shapes);
      this.state.set('ready');
      this.aim();
      this.queueDraw();
      this.startPulse();
    } catch {
      this.state.set('error');
    }
  }

  /** Face the next trip, else home, else the first visited country. Only once, so we don't fight the finger. */
  private aim(): void {
    if (this.aimed) return;
    const { visits, next } = this.summary();
    const target = next?.country ?? this.focus() ?? [...visits.keys()][0];
    const shape = target ? this.shapes.find((s) => s.id === target) : undefined;
    if (!shape) return;
    this.rotation = focusRotation(shape);
    this.aimed = true;
  }

  private resize(): void {
    const box = this.stage().nativeElement.getBoundingClientRect();
    const size = Math.floor(Math.min(box.width, box.height));
    if (size <= 0) return;
    this.size = size;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2); // sharper than 2x costs speed, not looks
    for (const canvas of [this.base().nativeElement, this.pulse().nativeElement]) {
      canvas.width = size * this.dpr;
      canvas.height = size * this.dpr;
      canvas.style.width = `${size}px`;
      canvas.style.height = `${size}px`;
    }
    this.projection.fitExtent(
      [
        [4, 4],
        [size - 4, size - 4],
      ],
      SPHERE,
    );
    this.queueDraw();
  }

  /** At most one redraw per screen frame, however fast the finger moves. */
  private queueDraw(): void {
    if (this.drawQueued || this.state() !== 'ready') return;
    this.drawQueued = true;
    requestAnimationFrame(() => {
      this.drawQueued = false;
      this.drawBase();
    });
  }

  private drawBase(): void {
    const ctx = this.base().nativeElement.getContext('2d');
    if (!ctx || this.size === 0) return;
    this.projection.rotate(this.rotation);
    const path = geoPath(this.projection, ctx);
    const { visits } = this.summary();

    const shapes = this.moving && this.lightShapes.length > 0 ? this.lightShapes : this.shapes;

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.size, this.size);

    // Water
    ctx.beginPath();
    path(SPHERE);
    ctx.fillStyle = GLOBE_COLORS.water;
    ctx.fill();

    // A faint grid, so the globe reads as round
    ctx.beginPath();
    path(geoGraticule10());
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 0.5;
    ctx.stroke();

    // Land, then visited countries on top
    ctx.beginPath();
    for (const shape of shapes) path(shape);
    ctx.fillStyle = GLOBE_COLORS.land;
    ctx.fill();

    for (const shape of shapes) {
      const shade = shape.id ? visitedShade(visits.get(shape.id as CountryCode) ?? 0) : null;
      if (!shade) continue;
      ctx.beginPath();
      path(shape);
      ctx.fillStyle = shade;
      ctx.fill();
    }

    // Borders
    ctx.beginPath();
    for (const shape of shapes) path(shape);
    ctx.strokeStyle = GLOBE_COLORS.border;
    ctx.lineWidth = 0.6;
    ctx.stroke();

    // Rim
    ctx.beginPath();
    path(SPHERE);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.08)';
    ctx.lineWidth = 1;
    ctx.stroke();

    if (this.reducedMotion) this.drawPulse(1);
  }

  /** The next trip's country outline, on its own layer so the globe isn't redrawn every frame. */
  private drawPulse(strength: number): void {
    const ctx = this.pulse().nativeElement.getContext('2d');
    if (!ctx || this.size === 0) return;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.size, this.size);

    const next = this.summary().next;
    const shape = next ? this.shapes.find((s) => s.id === next.country) : undefined;
    if (!shape) return;

    const path = geoPath(this.projection, ctx);
    ctx.beginPath();
    path(shape);
    ctx.strokeStyle = GLOBE_COLORS.next;
    ctx.globalAlpha = 0.35 + 0.65 * strength;
    ctx.lineWidth = 1.5 + 2 * strength;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  private startPulse(): void {
    if (this.reducedMotion) {
      this.drawPulse(1);
      return;
    }
    const tick = (time: number) => {
      // A slow breath: about 1.6 seconds in and out
      this.drawPulse((Math.sin(time / 260) + 1) / 2);
      this.pulseFrame = requestAnimationFrame(tick);
    };
    this.pulseFrame = requestAnimationFrame(tick);
  }

  /* ---------- Finger ---------- */

  protected onDown(event: PointerEvent): void {
    if (this.state() !== 'ready' || this.drag) return;
    (event.target as HTMLElement).setPointerCapture?.(event.pointerId);
    this.drag = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      start: this.rotation,
      moved: false,
    };
  }

  protected onMove(event: PointerEvent): void {
    const drag = this.drag;
    if (!drag || drag.id !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < TAP_SLOP) return;
    drag.moved = true;
    this.moving = true;
    this.rotation = dragRotation(drag.start, dx, dy, this.projection.scale());
    this.queueDraw();
  }

  protected onUp(event: PointerEvent): void {
    const drag = this.drag;
    this.drag = null;
    if (!drag || drag.id !== event.pointerId) return;

    if (drag.moved) {
      // Finger lifted: draw the detailed outline again
      this.moving = false;
      this.queueDraw();
      return;
    }

    // A tap: which country is under the finger?
    const box = this.pulse().nativeElement.getBoundingClientRect();
    this.projection.rotate(this.rotation);
    const code = countryAt(
      this.projection,
      this.shapes,
      event.clientX - box.left,
      event.clientY - box.top,
    );
    if (code) this.countryPicked.emit(code);
  }

  protected onCancel(): void {
    this.drag = null;
    if (this.moving) {
      this.moving = false;
      this.queueDraw();
    }
  }
}
