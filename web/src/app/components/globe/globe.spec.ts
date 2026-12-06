import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CountriesGeoService, type CountryShape } from '../../core/globe/countries-geo.service';
import type { GlobeSummary } from '../../core/globe/globe-data';
import { Globe } from './globe';

/** A big square "Vietnam" around 0°,0°, so the middle of the globe is inside it. */
const VN: CountryShape = {
  type: 'Feature',
  id: 'VN',
  properties: null,
  geometry: {
    type: 'Polygon',
    coordinates: [
      [
        [-30, -30],
        [-30, 30],
        [30, 30],
        [30, -30],
        [-30, -30],
      ],
    ],
  },
};

@Component({
  imports: [Globe],
  template: `<tl-globe [summary]="summary()" (countryPicked)="picked.push($event)" />`,
})
class Host {
  readonly summary = signal<GlobeSummary>({
    visits: new Map([['VN', 2]]),
    next: { tripId: 't', country: 'TH', startDate: '2027-01-10' },
  });
  readonly picked: string[] = [];
}

async function setup() {
  // jsdom can't lay out or draw: give the globe a 300×300 box, no-op drawing and instant frames
  HTMLCanvasElement.prototype.getContext = vi.fn(() => null) as never;
  Element.prototype.getBoundingClientRect = () =>
    ({ left: 0, top: 0, width: 300, height: 300 }) as DOMRect;
  vi.stubGlobal('requestAnimationFrame', () => 0);
  vi.stubGlobal('cancelAnimationFrame', () => {});

  TestBed.configureTestingModule({
    imports: [Host],
    providers: [{ provide: CountriesGeoService, useValue: { load: async () => [VN] } }],
  });
  const fixture = TestBed.createComponent(Host);
  fixture.detectChanges();
  await vi.waitFor(async () => {
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Loading the globe');
  });
  const canvas = fixture.nativeElement.querySelector('canvas.touch') as HTMLCanvasElement;
  const pointer = (type: string, x: number, y: number) =>
    canvas.dispatchEvent(
      new PointerEvent(type, { pointerId: 1, clientX: x, clientY: y, bubbles: true }),
    );
  return { fixture, host: fixture.componentInstance, pointer };
}

describe('Globe', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('says how many countries you’ve been to, and where you’re going next', async () => {
    const { fixture } = await setup();
    expect(fixture.nativeElement.textContent).toContain('1 country visited');
    expect(fixture.nativeElement.textContent).toContain('Next: 🇹🇭 Thailand');
  });

  it('opens a country on a tap, but not at the end of a drag', async () => {
    const { host, pointer } = await setup();

    // The globe faces Thailand (next trip), which isn't in our test shapes: drag Vietnam into view first
    pointer('pointerdown', 150, 150);
    pointer('pointermove', 270, 150);
    pointer('pointerup', 270, 150);
    expect(host.picked).toEqual([]); // a drag, not a tap

    // Now find where Vietnam is by tapping the middle and the sides
    for (const x of [150, 60, 240]) {
      pointer('pointerdown', x, 150);
      pointer('pointerup', x, 150);
    }
    expect(host.picked.length).toBeGreaterThan(0);
    expect(new Set(host.picked)).toEqual(new Set(['VN']));
  });
});
