/// <reference types="google.maps" />
import type { LatLng } from '@travlog/shared';

/** Puts any HTML element (a pin button, the plane) on the map at a position. */
export function createHtmlMarker(
  maps: google.maps.MapsLibrary,
  map: google.maps.Map,
  position: LatLng,
  element: HTMLElement,
): google.maps.OverlayView {
  class HtmlMarker extends maps.OverlayView {
    override onAdd(): void {
      // Taps on the pin shouldn't also pan or zoom the map
      maps.OverlayView.preventMapHitsAndGesturesFrom(element);
      this.getPanes()?.overlayMouseTarget.appendChild(element);
    }

    override draw(): void {
      const point = this.getProjection()?.fromLatLngToDivPixel(position);
      if (point) {
        element.style.left = `${point.x}px`;
        element.style.top = `${point.y}px`;
      }
    }

    override onRemove(): void {
      element.remove();
    }
  }

  const marker = new HtmlMarker();
  marker.setMap(map);
  return marker;
}
