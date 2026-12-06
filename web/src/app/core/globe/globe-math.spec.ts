import { geoOrthographic } from 'd3-geo';
import type { CountryShape } from './countries-geo.service';
import { countryAt, dragRotation, focusRotation } from './globe-math';

/** A square "country" from 100°E to 110°E, 10°N to 20°N (roughly Vietnam's area). */
const square: CountryShape = {
  type: 'Feature',
  id: 'VN',
  properties: null,
  geometry: {
    type: 'Polygon',
    coordinates: [
      [
        [100, 10],
        [100, 20],
        [110, 20],
        [110, 10],
        [100, 10],
      ],
    ],
  },
};

describe('globe maths', () => {
  it('spins with the finger, and never tips past 60°', () => {
    expect(dragRotation([0, 0, 0], 100, 0, 100)).toEqual([90, 0, 0]);
    expect(dragRotation([0, 0, 0], 0, -1000, 100)[1]).toBe(60);
    expect(dragRotation([0, 0, 0], 0, 1000, 100)[1]).toBe(-60);
  });

  it('faces a country by putting its middle in the centre', () => {
    const [lng, lat] = focusRotation(square);
    expect(lng).toBeCloseTo(-105, 0);
    expect(lat).toBeCloseTo(-15, 0);
  });

  it('finds the country under a tap, but not on the far side or off the globe', () => {
    const projection = geoOrthographic()
      .translate([150, 150])
      .scale(140)
      .rotate(focusRotation(square));
    expect(countryAt(projection, [square], 150, 150)).toBe('VN'); // the middle of the globe
    expect(countryAt(projection, [square], 2, 2)).toBeNull(); // the corner: off the globe

    // Turned to face the other side of the world: Vietnam is behind
    projection.rotate([75, 0, 0]);
    expect(countryAt(projection, [square], 150, 150)).toBeNull();
  });
});
