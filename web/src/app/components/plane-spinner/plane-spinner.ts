import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  inject,
  viewChild,
} from '@angular/core';
import { geoOrthographic, geoPath, type GeoPermissibleObjects } from 'd3-geo';
import { CountriesGeoService, type CountryShape } from '../../core/globe/countries-geo.service';
import { GLOBE_COLORS } from '../../core/globe/globe-data';

const SIZE = 160;
const C = SIZE / 2;
const R = 42; // globe radius
const RX = R * 1.4; // orbit, across
const RY = RX * 0.34; // orbit, front-to-back (the tilt makes it an ellipse)
const TILT = (-16 * Math.PI) / 180;
const ORBIT_MS = 2800;
const SPIN_DEG_PER_MS = 0.012;
const TRAIL = 0.32; // how much of the orbit the contrail covers
const SPHERE: GeoPermissibleObjects = { type: 'Sphere' };

/** v1's plane, pointing up. Built on first use, so importing this file never needs Path2D. */
let plane: Path2D | undefined;
const planePath = (): Path2D =>
  (plane ??= new Path2D(
    'M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z',
  ));

interface OrbitPoint {
  x: number;
  y: number;
  /** -1 = furthest behind the globe, 1 = nearest */
  depth: number;
}

/** A point on the tilted orbit; angle 0 = the right side, increasing = towards the viewer first. */
function orbit(angle: number): OrbitPoint {
  const ex = RX * Math.cos(angle);
  const ey = RY * Math.sin(angle);
  return {
    x: C + ex * Math.cos(TILT) - ey * Math.sin(TILT),
    y: C + ex * Math.sin(TILT) + ey * Math.cos(TILT),
    depth: Math.sin(angle),
  };
}

/** While Travlog waits: a plane circling a slowly turning globe. No words. */
@Component({
  selector: 'tl-plane-spinner',
  template: `<canvas #canvas role="img" aria-label="Loading"></canvas>`,
  styles: `
    :host {
      display: block;
      width: 160px;
      height: 160px;
    }
    canvas {
      display: block;
      width: 160px;
      height: 160px;
    }
  `,
})
export class PlaneSpinner {
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly geo = inject(CountriesGeoService);

  private land: CountryShape[] = [];
  private frame = 0;
  private readonly projection = geoOrthographic().translate([C, C]).scale(R).clipAngle(90);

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

      // Land is a nice-to-have: the globe and the plane work without it
      this.geo.load('110m').then(
        (shapes) => (this.land = shapes),
        () => {},
      );

      const still =
        typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (still) {
        this.draw(ctx, 900);
        return;
      }
      const tick = (time: number) => {
        this.draw(ctx, time);
        this.frame = requestAnimationFrame(tick);
      };
      this.frame = requestAnimationFrame(tick);
    });
    destroyRef.onDestroy(() => cancelAnimationFrame(this.frame));
  }

  private draw(ctx: CanvasRenderingContext2D, time: number): void {
    const angle = ((time % ORBIT_MS) / ORBIT_MS) * Math.PI * 2;
    ctx.clearRect(0, 0, SIZE, SIZE);

    // 1. Behind the globe: the far half of the orbit, the trail and the plane when they're there
    this.drawOrbitGuide(ctx, 'back');
    this.drawTrail(ctx, angle, 'back');
    if (orbit(angle).depth < 0) this.drawPlane(ctx, angle);

    // 2. The globe
    this.drawGlobe(ctx, time);

    // 3. In front: the near half, the trail and the plane
    this.drawOrbitGuide(ctx, 'front');
    this.drawTrail(ctx, angle, 'front');
    if (orbit(angle).depth >= 0) this.drawPlane(ctx, angle);
  }

  private drawGlobe(ctx: CanvasRenderingContext2D, time: number): void {
    // Soft glow around it
    const glow = ctx.createRadialGradient(C, C, R * 0.9, C, C, R * 1.45);
    glow.addColorStop(0, 'rgba(0, 122, 255, 0.22)');
    glow.addColorStop(1, 'rgba(0, 122, 255, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(C, C, R * 1.45, 0, Math.PI * 2);
    ctx.fill();

    this.projection.rotate([(-time * SPIN_DEG_PER_MS) % 360, -18]);
    const path = geoPath(this.projection, ctx);

    // Water, lit from the top left
    const water = ctx.createRadialGradient(C - R * 0.4, C - R * 0.45, R * 0.1, C, C, R);
    water.addColorStop(0, '#9fd3ff');
    water.addColorStop(1, GLOBE_COLORS.water);
    ctx.beginPath();
    path(SPHERE);
    ctx.fillStyle = water;
    ctx.fill();

    if (this.land.length > 0) {
      ctx.beginPath();
      for (const shape of this.land) path(shape);
      ctx.fillStyle = GLOBE_COLORS.land;
      ctx.fill();
      ctx.strokeStyle = GLOBE_COLORS.border;
      ctx.lineWidth = 0.35;
      ctx.stroke();
    }

    // Shade the far side, so it reads as a ball
    const shade = ctx.createRadialGradient(C - R * 0.35, C - R * 0.4, R * 0.2, C, C, R * 1.05);
    shade.addColorStop(0, 'rgba(255, 255, 255, 0.18)');
    shade.addColorStop(0.6, 'rgba(0, 0, 0, 0)');
    shade.addColorStop(1, 'rgba(0, 20, 60, 0.28)');
    ctx.beginPath();
    path(SPHERE);
    ctx.fillStyle = shade;
    ctx.fill();
  }

  /** The orbit as a faint dotted ellipse, split into its back and front halves. */
  private drawOrbitGuide(ctx: CanvasRenderingContext2D, half: 'back' | 'front'): void {
    const [from, to] = half === 'back' ? [Math.PI, Math.PI * 2] : [0, Math.PI];
    ctx.beginPath();
    for (let i = 0; i <= 48; i++) {
      const p = orbit(from + ((to - from) * i) / 48);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.setLineDash([1.5, 4]);
    ctx.strokeStyle = half === 'back' ? 'rgba(0, 122, 255, 0.12)' : 'rgba(0, 122, 255, 0.28)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.setLineDash([]);
  }

  /** A contrail behind the plane that fades out; each piece drawn in the pass (back/front) it belongs to. */
  private drawTrail(ctx: CanvasRenderingContext2D, angle: number, half: 'back' | 'front'): void {
    const steps = 28;
    ctx.lineCap = 'round';
    for (let i = 0; i < steps; i++) {
      const a1 = angle - TRAIL * Math.PI * 2 * (i / steps);
      const a2 = angle - TRAIL * Math.PI * 2 * ((i + 1) / steps);
      const p1 = orbit(a1);
      const p2 = orbit(a2);
      if (p1.depth >= 0 !== (half === 'front')) continue;
      const fade = 1 - i / steps;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.strokeStyle = `rgba(0, 122, 255, ${(0.55 * fade * (half === 'back' ? 0.45 : 1)).toFixed(3)})`;
      ctx.lineWidth = 0.6 + 2.2 * fade * (0.75 + 0.25 * p1.depth);
      ctx.stroke();
    }
  }

  private drawPlane(ctx: CanvasRenderingContext2D, angle: number): void {
    const p = orbit(angle);
    const ahead = orbit(angle + 0.04);
    const heading = Math.atan2(ahead.y - p.y, ahead.x - p.x) + Math.PI / 2;
    const scale = 0.7 + 0.35 * ((p.depth + 1) / 2); // nearer = bigger
    const shape = planePath();

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(heading);
    ctx.scale(scale, scale);
    ctx.translate(-12, -12);
    ctx.shadowColor = 'rgba(0, 0, 0, 0.25)';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 1;
    ctx.fillStyle = GLOBE_COLORS.next;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.6;
    ctx.stroke(shape);
    ctx.shadowColor = 'transparent';
    ctx.fill(shape);
    ctx.restore();
  }
}
