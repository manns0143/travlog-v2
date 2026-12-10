export const USAGE_KINDS = [
  'map',
  'autocomplete',
  'details',
  'route',
  'routePro',
  'routeBike',
  'placeInfo',
  'photo',
  'textSearch',
] as const;

export type UsageKind = (typeof USAGE_KINDS)[number];

export interface Limit {
  perUserPerDay: number;
  /** 90% of Google's free monthly amount for that kind of call. */
  globalPerMonth: number;
}

// Google's free calls per month: 10,000 (Essentials), 5,000 (Pro), 1,000 (Enterprise).
// We stop at 90% of each, so the bill stays at zero with room to spare.
export const LIMITS: Record<UsageKind, Limit> = {
  map: { perUserPerDay: 150, globalPerMonth: 9_000 },
  autocomplete: { perUserPerDay: 400, globalPerMonth: 9_000 },
  details: { perUserPerDay: 150, globalPerMonth: 9_000 },
  route: { perUserPerDay: 300, globalPerMonth: 9_000 },
  routePro: { perUserPerDay: 200, globalPerMonth: 4_500 },
  routeBike: { perUserPerDay: 40, globalPerMonth: 900 },
  placeInfo: { perUserPerDay: 25, globalPerMonth: 900 },
  photo: { perUserPerDay: 60, globalPerMonth: 900 },
  // Google's full search is a Pro call: 5,000 free a month
  textSearch: { perUserPerDay: 50, globalPerMonth: 4_500 },
};

/** For messages: "You've used today's ___ allowance". */
export const USAGE_LABELS: Record<UsageKind, string> = {
  map: 'map',
  autocomplete: 'search',
  details: 'place lookup',
  route: 'route',
  routePro: 'traffic route',
  routeBike: 'motorbike route',
  placeInfo: 'reviews and hours',
  photo: 'photo',
  textSearch: 'more results',
};
