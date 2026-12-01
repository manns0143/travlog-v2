import type { LegMode, StopKind } from '@travlog/shared';

export const KIND_OPTIONS: { value: StopKind; label: string }[] = [
  { value: 'destination', label: 'Sight' },
  { value: 'food', label: 'Food' },
  { value: 'shop', label: 'Shop' },
  { value: 'hotel', label: 'Hotel' },
];

export const LEG_LABELS: Record<LegMode, string> = {
  road: 'Road',
  boat: 'Boat',
  cable: 'Cable car',
  flight: 'Flight',
};
