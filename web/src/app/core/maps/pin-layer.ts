/// <reference types="google.maps" />
import type { Pin } from '@travlog/shared';
import { clusterByPixels, type ScreenGroup } from './pin-clusters';
import { PIN_STYLE } from './pin-style';

export interface PinLayer {
  setPins(pins: Pin[]): void;
  select(pinId: string | null): void;
  remove(): void;
}

/** All shared pins in ONE overlay, re-clustered every time the map moves or zooms (as v1). */
export function createPinLayer(
  maps: google.maps.MapsLibrary,
  map: google.maps.Map,
  onPick: (pinId: string) => void,
): PinLayer {
  let pins: Pin[] = [];
  let selected: string | null = null;
  const box = document.createElement('div');
  box.className = 'tl-upins';

  function single(pin: Pin, at: ScreenGroup): HTMLButtonElement {
    const style = PIN_STYLE[pin.category];
    const button = document.createElement('button');
    button.type = 'button';
    button.className = pin.id === selected ? 'tl-upin lit' : 'tl-upin';
    button.style.left = `${at.x}px`;
    button.style.top = `${at.y}px`;
    button.style.background = style.color;
    button.innerHTML = style.icon;
    button.setAttribute('aria-label', `${style.label}: ${pin.name}`);
    maps.OverlayView.preventMapHitsAndGesturesFrom(button);
    button.addEventListener('click', () => onPick(pin.id));
    return button;
  }

  function cluster(group: Pin[], at: ScreenGroup): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'tl-cluster';
    button.style.left = `${at.x}px`;
    button.style.top = `${at.y}px`;
    button.style.setProperty('--c', PIN_STYLE[group[0]!.category].color);
    button.textContent = String(group.length);
    button.setAttribute('aria-label', `${group.length} pins`);
    maps.OverlayView.preventMapHitsAndGesturesFrom(button);
    button.addEventListener('click', () => {
      const points = group.map((p) => p.location);
      const first = points[0]!;
      const sameSpot = points.every(
        (p) => Math.abs(p.lat - first.lat) < 1e-5 && Math.abs(p.lng - first.lng) < 1e-5,
      );
      if (sameSpot) {
        map.setCenter(first);
        map.setZoom(Math.min(21, (map.getZoom() ?? 10) + 3));
      } else {
        const bounds = new google.maps.LatLngBounds();
        for (const p of points) bounds.extend(p);
        map.fitBounds(bounds, 60);
      }
    });
    return button;
  }

  class Layer extends maps.OverlayView {
    override onAdd(): void {
      this.getPanes()?.overlayMouseTarget.appendChild(box);
    }

    override onRemove(): void {
      box.remove();
    }

    override draw(): void {
      const projection = this.getProjection();
      if (!projection) return;
      const byId = new Map(pins.map((p) => [p.id, p]));
      const points = pins.flatMap((p) => {
        const px = projection.fromLatLngToDivPixel(p.location);
        return px ? [{ id: p.id, x: px.x, y: px.y }] : [];
      });
      box.replaceChildren(
        ...clusterByPixels(points).map((group) =>
          group.ids.length === 1
            ? single(byId.get(group.ids[0]!)!, group)
            : cluster(
                group.ids.map((id) => byId.get(id)!),
                group,
              ),
        ),
      );
    }
  }

  const layer = new Layer();
  layer.setMap(map);

  return {
    setPins(next) {
      pins = next;
      layer.draw();
    },
    select(pinId) {
      selected = pinId;
      layer.draw();
    },
    remove() {
      layer.setMap(null);
    },
  };
}
