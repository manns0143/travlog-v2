import { clusterByPixels } from './pin-clusters';

describe('clusterByPixels', () => {
  it('keeps far-apart pins separate', () => {
    const groups = clusterByPixels([
      { id: 'a', x: 0, y: 0 },
      { id: 'b', x: 100, y: 0 },
    ]);
    expect(groups.map((g) => g.ids)).toEqual([['a'], ['b']]);
  });

  it('merges pins that would overlap, drawing the group at its first pin', () => {
    const groups = clusterByPixels([
      { id: 'a', x: 10, y: 10 },
      { id: 'b', x: 30, y: 25 },
      { id: 'c', x: 200, y: 200 },
    ]);
    expect(groups).toEqual([
      { x: 10, y: 10, ids: ['a', 'b'] },
      { x: 200, y: 200, ids: ['c'] },
    ]);
  });

  it('uses a 40 px radius on both axes', () => {
    expect(
      clusterByPixels([
        { id: 'a', x: 0, y: 0 },
        { id: 'b', x: 39, y: 39 },
      ]),
    ).toHaveLength(1);
    expect(
      clusterByPixels([
        { id: 'a', x: 0, y: 0 },
        { id: 'b', x: 40, y: 0 },
      ]),
    ).toHaveLength(2);
  });
});
