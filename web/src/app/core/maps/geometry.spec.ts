import { flightArc } from './geometry';

describe('flightArc', () => {
  const hanoi = { lat: 21.22, lng: 105.81 };
  const phuQuoc = { lat: 10.17, lng: 103.99 };

  it('starts and ends exactly at the two airports, with 65 points', () => {
    const arc = flightArc(hanoi, phuQuoc);
    expect(arc).toHaveLength(65);
    expect(arc[0]).toEqual(hanoi);
    expect(arc[64]!.lat).toBeCloseTo(phuQuoc.lat, 10);
    expect(arc[64]!.lng).toBeCloseTo(phuQuoc.lng, 10);
  });

  it('curves away from the straight line', () => {
    const arc = flightArc(hanoi, phuQuoc);
    const straightMid = { lat: (hanoi.lat + phuQuoc.lat) / 2, lng: (hanoi.lng + phuQuoc.lng) / 2 };
    const distance = Math.hypot(arc[32]!.lat - straightMid.lat, arc[32]!.lng - straightMid.lng);
    expect(distance).toBeGreaterThan(0.5);
  });
});
