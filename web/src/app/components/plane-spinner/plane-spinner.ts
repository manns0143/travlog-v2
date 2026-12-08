import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  inject,
  viewChild,
} from '@angular/core';
import { geoInterpolate, geoOrthographic, geoPath, type GeoPermissibleObjects } from 'd3-geo';
import { CountriesGeoService, type CountryShape } from '../../core/globe/countries-geo.service';
import { GLOBE_COLORS } from '../../core/globe/globe-data';

const SIZE = 120;
const HOP_MS = 1400;
const SPHERE: GeoPermissibleObjects = { type: 'Sphere' };

/** [longitude, latitude]: India → Vietnam → Japan → Australia → USA → France → UAE → back. */
const STOPS: [number, number][] = [
  [78, 21],
  [106, 16],
  [139, 36],
  [134, -25],
  [-98, 39],
  [2, 47],
  [54, 24],
];

/** v1's plane, pointing up. Built on first use, so importing this file never needs Path2D. */
let plane: Path2D | undefined;
const planePath = (): Path2D =>
  (plane ??= new Path2D(
    'M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z',
  ));

const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

/** While Travlog waits: a plane hopping between countries on a small globe. No words. */
@Component({
  selector: 'tl-plane-spinner',
  template: `<canvas #canvas role="img" aria-label="Loading"></canvas>`,
  styles: `
    :host {
      display: block;
      width: 120px;
      height: 120px;
    }
    canvas {
      display: block;
      width: 120px;
      height: 120px;
    }
  `,
})
export class PlaneSpinner {
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly geo = inject(CountriesGeoService);

  private land: CountryShape[] = [];
  private frame = 0;
  private readonly projection = geoOrthographic()
    .translate([SIZE / 2, SIZE / 2])
    .scale(SIZE / 2 - 2)
    .clipAngle(90);

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const canvas = this.canvas().nativeElement;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = SIZE * dpr;
      canvas.height = SIZE * dpr;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Land is a nice-to-have: water and the plane work without it
      this.geo.load('110m').then(
        (shapes) => (this.land = shapes),
        () => {},
      );

      const still =
        typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (still) {
        this.draw(ctx, 0.5);
        return;
      }
      const tick = (time: number) => {
        this.draw(ctx, time / HOP_MS);
        this.frame = requestAnimationFrame(tick);
      };
      this.frame = requestAnimationFrame(tick);
    });
    destroyRef.onDestroy(() => cancelAnimationFrame(this.frame));
  }

  /** `progress` counts hops: 2.5 = halfway between the 3rd and 4th country. */
  private draw(ctx: CanvasRenderingContext2D, progress: number): void {
    const hop = Math.floor(progress) % STOPS.length;
    const from = STOPS[hop]!;
    const to = STOPS[(hop + 1) % STOPS.length]!;
    const route = geoInterpolate(from, to);
    const t = ease(progress % 1);
    const here = route(t);
    const ahead = route(Math.min(1, t + 0.02));

    // Keep the plane in the middle: the world turns underneath it
    this.projection.rotate([-here[0], -here[1] * 0.6]);
    const path = geoPath(this.projection, ctx);

    ctx.clearRect(0, 0, SIZE, SIZE);
    ctx.beginPath();
    path(SPHERE);
    ctx.fillStyle = GLOBE_COLORS.water;
    ctx.fill();

    if (this.land.length > 0) {
      ctx.beginPath();
      for (const shape of this.land) path(shape);
      ctx.fillStyle = GLOBE_COLORS.land;
      ctx.fill();
      ctx.strokeStyle = GLOBE_COLORS.border;
      ctx.lineWidth = 0.4;
      ctx.stroke();
    }

    // The route flown so far on this hop
    const flown = Array.from({ length: 24 }, (_, i) => route((t * i) / 23));
    ctx.beginPath();
    path({ type: 'LineString', coordinates: flown });
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = GLOBE_COLORS.next;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.setLineDash([]);

    // The plane, pointing along the route
    const p = this.projection(here);
    const q = this.projection(ahead);
    if (p && q) {
      const angle = Math.atan2(q[1] - p[1], q[0] - p[0]) + Math.PI / 2;
      const plane = planePath();
      ctx.save();
      ctx.translate(p[0], p[1]);
      ctx.rotate(angle);
      ctx.scale(0.9, 0.9);
      ctx.translate(-12, -12);
      ctx.fillStyle = GLOBE_COLORS.next;
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.5;
      ctx.stroke(plane);
      ctx.fill(plane);
      ctx.restore();
    }

    // Rim
    ctx.beginPath();
    path(SPHERE);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.08)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}
