/// <reference types="google.maps" />

/** Palette A, exactly as v1: soft land, sky-blue water, white roads, no clutter. */
export const MAP_STYLE: google.maps.MapTypeStyle[] = [
  { elementType: 'geometry', stylers: [{ color: '#F4F3EF' }] },
  { elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#5A5A5E' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#F4F3EF' }, { weight: 3 }] },
  {
    featureType: 'administrative',
    elementType: 'geometry.stroke',
    stylers: [{ color: '#C9C7C0' }],
  },
  { featureType: 'administrative.land_parcel', stylers: [{ visibility: 'off' }] },
  { featureType: 'landscape.man_made', elementType: 'geometry', stylers: [{ color: '#EDEBE5' }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  {
    featureType: 'poi.park',
    elementType: 'geometry',
    stylers: [{ visibility: 'on' }, { color: '#D6EAC9' }],
  },
  { featureType: 'road', elementType: 'geometry.fill', stylers: [{ color: '#FFFFFF' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#E4E1D8' }] },
  { featureType: 'road', elementType: 'labels.text.fill', stylers: [{ color: '#7C7C80' }] },
  { featureType: 'road.highway', elementType: 'geometry.fill', stylers: [{ color: '#F7E7B5' }] },
  { featureType: 'road.highway', elementType: 'geometry.stroke', stylers: [{ color: '#EAD38E' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  { featureType: 'transit.station.airport', stylers: [{ visibility: 'on' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#AAD3EA' }] },
  { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: '#5B8FB0' }] },
];
