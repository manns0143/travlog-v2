import type { TripRole } from '@travlog/shared';

const LABELS: Record<TripRole, string> = {
  owner: 'Owner',
  editor: 'Can edit',
  viewer: 'View only',
};

export function roleLabel(role: TripRole): string {
  return LABELS[role];
}
