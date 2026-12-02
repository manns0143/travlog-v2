export interface ScreenPoint {
  id: string;
  x: number;
  y: number;
}

export interface ScreenGroup {
  /** Where the group is drawn: its first point. */
  x: number;
  y: number;
  ids: string[];
}

/**
 * v1's clustering: walk the pins in order; each joins the first group whose anchor
 * is within `radius` pixels on both axes, otherwise it starts a new group.
 * Working in screen pixels means "nearby" = "would overlap", at any zoom.
 */
export function clusterByPixels(points: ScreenPoint[], radius = 40): ScreenGroup[] {
  const groups: ScreenGroup[] = [];
  for (const point of points) {
    const group = groups.find(
      (g) => Math.abs(g.x - point.x) < radius && Math.abs(g.y - point.y) < radius,
    );
    if (group) group.ids.push(point.id);
    else groups.push({ x: point.x, y: point.y, ids: [point.id] });
  }
  return groups;
}
