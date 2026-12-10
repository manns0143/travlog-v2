/** What GET /health returns. Used by both api and web. */
export interface HealthResponse {
  status: 'ok' | 'degraded';
  db: 'up' | 'down';
  uptimeSec: number;
  version: string;
}

/* ---------- Countries (ISO 3166-1 alpha-2) ---------- */

export const COUNTRY_CODES = [
  'AD',
  'AE',
  'AF',
  'AG',
  'AI',
  'AL',
  'AM',
  'AO',
  'AQ',
  'AR',
  'AS',
  'AT',
  'AU',
  'AW',
  'AX',
  'AZ',
  'BA',
  'BB',
  'BD',
  'BE',
  'BF',
  'BG',
  'BH',
  'BI',
  'BJ',
  'BL',
  'BM',
  'BN',
  'BO',
  'BQ',
  'BR',
  'BS',
  'BT',
  'BV',
  'BW',
  'BY',
  'BZ',
  'CA',
  'CC',
  'CD',
  'CF',
  'CG',
  'CH',
  'CI',
  'CK',
  'CL',
  'CM',
  'CN',
  'CO',
  'CR',
  'CU',
  'CV',
  'CW',
  'CX',
  'CY',
  'CZ',
  'DE',
  'DJ',
  'DK',
  'DM',
  'DO',
  'DZ',
  'EC',
  'EE',
  'EG',
  'EH',
  'ER',
  'ES',
  'ET',
  'FI',
  'FJ',
  'FK',
  'FM',
  'FO',
  'FR',
  'GA',
  'GB',
  'GD',
  'GE',
  'GF',
  'GG',
  'GH',
  'GI',
  'GL',
  'GM',
  'GN',
  'GP',
  'GQ',
  'GR',
  'GS',
  'GT',
  'GU',
  'GW',
  'GY',
  'HK',
  'HM',
  'HN',
  'HR',
  'HT',
  'HU',
  'ID',
  'IE',
  'IL',
  'IM',
  'IN',
  'IO',
  'IQ',
  'IR',
  'IS',
  'IT',
  'JE',
  'JM',
  'JO',
  'JP',
  'KE',
  'KG',
  'KH',
  'KI',
  'KM',
  'KN',
  'KP',
  'KR',
  'KW',
  'KY',
  'KZ',
  'LA',
  'LB',
  'LC',
  'LI',
  'LK',
  'LR',
  'LS',
  'LT',
  'LU',
  'LV',
  'LY',
  'MA',
  'MC',
  'MD',
  'ME',
  'MF',
  'MG',
  'MH',
  'MK',
  'ML',
  'MM',
  'MN',
  'MO',
  'MP',
  'MQ',
  'MR',
  'MS',
  'MT',
  'MU',
  'MV',
  'MW',
  'MX',
  'MY',
  'MZ',
  'NA',
  'NC',
  'NE',
  'NF',
  'NG',
  'NI',
  'NL',
  'NO',
  'NP',
  'NR',
  'NU',
  'NZ',
  'OM',
  'PA',
  'PE',
  'PF',
  'PG',
  'PH',
  'PK',
  'PL',
  'PM',
  'PN',
  'PR',
  'PS',
  'PT',
  'PW',
  'PY',
  'QA',
  'RE',
  'RO',
  'RS',
  'RU',
  'RW',
  'SA',
  'SB',
  'SC',
  'SD',
  'SE',
  'SG',
  'SH',
  'SI',
  'SJ',
  'SK',
  'SL',
  'SM',
  'SN',
  'SO',
  'SR',
  'SS',
  'ST',
  'SV',
  'SX',
  'SY',
  'SZ',
  'TC',
  'TD',
  'TF',
  'TG',
  'TH',
  'TJ',
  'TK',
  'TL',
  'TM',
  'TN',
  'TO',
  'TR',
  'TT',
  'TV',
  'TW',
  'TZ',
  'UA',
  'UG',
  'UM',
  'US',
  'UY',
  'UZ',
  'VA',
  'VC',
  'VE',
  'VG',
  'VI',
  'VN',
  'VU',
  'WF',
  'WS',
  'YE',
  'YT',
  'ZA',
  'ZM',
  'ZW',
] as const;

export type CountryCode = (typeof COUNTRY_CODES)[number];

const COUNTRY_SET: ReadonlySet<string> = new Set(COUNTRY_CODES);

export function isCountryCode(value: string): value is CountryCode {
  return COUNTRY_SET.has(value);
}

let displayNames: Intl.DisplayNames | undefined;

/** "IN" -> "India", using the browser's / Node's built-in country names. */
export function countryName(code: CountryCode): string {
  displayNames ??= new Intl.DisplayNames(['en'], { type: 'region' });
  return displayNames.of(code) ?? code;
}

/* ---------- Profile ---------- */

/** What GET /me and PATCH /me return. */
export interface Me {
  id: string;
  email: string | null;
  name: string;
  photoUrl: string | null;
  homeCountry: CountryCode | null;
  createdAt: string;
}

/** What PATCH /me accepts. Send only the fields you want to change. */
export interface UpdateMeRequest {
  name?: string;
  homeCountry?: CountryCode;
}

/* ---------- Trips ---------- */

export const TRIP_ROLES = ['owner', 'editor', 'viewer'] as const;
export type TripRole = (typeof TRIP_ROLES)[number];

/** Roles you can invite someone as. There is always exactly one owner. */
export type InviteRole = Exclude<TripRole, 'owner'>;

/** A calendar date, 'YYYY-MM-DD', with no time or time zone. */
export type IsoDate = string;

/** Longest trip we allow, in days. */
export const MAX_TRIP_DAYS = 90;

export interface TripMember {
  userId: string;
  name: string;
  photoUrl: string | null;
  role: TripRole;
  joinedAt: string;
}

/** One row in "Your trips". */
export interface TripSummary {
  id: string;
  name: string;
  origin: CountryCode;
  destination: CountryCode;
  startDate: IsoDate | null;
  endDate: IsoDate | null;
  myRole: TripRole;
  memberCount: number;
}

/** A full trip, as GET /trips/:id returns it. */
export interface Trip extends Omit<TripSummary, 'memberCount'> {
  members: TripMember[];
  createdAt: string;
  updatedAt: string;
}

/** POST /trips. Only the destination is required (e.g. "I've been to Japan" with no details). */
export interface CreateTripRequest {
  destination: CountryCode;
  name?: string;
  /** Defaults to your home country. */
  origin?: CountryCode;
  startDate?: IsoDate | null;
  endDate?: IsoDate | null;
}

/** PATCH /trips/:id. Send only what changes. */
export type UpdateTripRequest = Partial<CreateTripRequest>;

/** True for a real calendar date in 'YYYY-MM-DD' form (rejects 2026-02-30). */
export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** Number of days in a trip, counting both ends: 7 Nov → 13 Nov = 7. */
export function tripDayCount(startDate: IsoDate, endDate: IsoDate): number {
  const ms = Date.parse(`${endDate}T00:00:00Z`) - Date.parse(`${startDate}T00:00:00Z`);
  return Math.round(ms / 86_400_000) + 1;
}

/* ---------- Invites ---------- */

export const INVITE_TTL_DAYS = 7;

export interface CreateInviteRequest {
  role: InviteRole;
}

/** Returned ONCE, when the link is created. The token can never be fetched again. */
export interface CreatedInvite {
  id: string;
  role: InviteRole;
  expiresAt: string;
  token: string;
}

/** An active link, as the owner sees it in the list (no token). */
export interface InviteSummary {
  id: string;
  role: InviteRole;
  expiresAt: string;
  createdAt: string;
}

/** Body for POST /invites/lookup and /invites/accept. */
export interface InviteTokenRequest {
  token: string;
}

/** "Join 'Vietnam 2026' with Alice?" */
export interface InvitePreview {
  tripId: string;
  tripName: string;
  destination: CountryCode;
  startDate: IsoDate | null;
  endDate: IsoDate | null;
  ownerName: string;
  role: InviteRole;
  memberCount: number;
  /** Your role if you're already in this trip, otherwise null. */
  myRole: TripRole | null;
}

export interface AcceptInviteResponse {
  tripId: string;
  role: TripRole;
}

/** PATCH /trips/:id/members/:userId */
export interface UpdateMemberRequest {
  role: InviteRole;
}

/* ---------- Places & maps ---------- */

export interface LatLng {
  lat: number;
  lng: number;
}

/** POST /places/autocomplete */
export interface AutocompleteRequest {
  input: string;
  /** One random id per search session (typing + the final pick). */
  sessionToken: string;
  /** Only suggest places in this country. */
  country?: CountryCode;
  /** Prefer places near here. */
  near?: LatLng;
}

export interface PlaceSuggestion {
  placeId: string;
  /** "Hoan Kiem Lake" */
  name: string;
  /** "Hanoi, Vietnam" */
  secondary: string;
  types: string[];
}

/** GET /places/:placeId */
export interface PlaceLocation {
  placeId: string;
  address: string;
  location: LatLng;
  types: string[];
}

/** GET /maps/key */
export interface MapKeyResponse {
  key: string;
}

/* ---------- Routes, reviews, photos ---------- */

export const ROUTE_MODES = ['walk', 'drive', 'driveTraffic', 'motorbike'] as const;
export type RouteMode = (typeof ROUTE_MODES)[number];

/** POST /routes */
export interface RouteRequest {
  from: LatLng;
  to: LatLng;
  mode: RouteMode;
}

export interface RouteResult {
  mode: RouteMode;
  distanceMeters: number;
  durationSeconds: number;
  /** Google's encoded polyline, for drawing the route on the map. */
  polyline: string | null;
}

export interface PlaceReview {
  author: string;
  authorUri: string | null;
  authorPhotoUri: string | null;
  rating: number;
  text: string;
  /** "2 weeks ago" */
  relativeTime: string;
}

export interface PlacePhotoRef {
  /** Pass to GET /places/photo?name=… to get an image link. */
  name: string;
  width: number;
  height: number;
  /** Google requires showing these with the photo. */
  attributions: { name: string; uri: string | null }[];
}

/** GET /places/:placeId/info */
export interface PlaceInfo {
  placeId: string;
  rating: number | null;
  ratingCount: number;
  openNow: boolean | null;
  /** "Monday: 9:00 AM – 5:00 PM", one line per day */
  hours: string[];
  reviews: PlaceReview[];
  photos: PlacePhotoRef[];
  googleMapsUri: string | null;
}

/** GET /places/photo */
export interface PhotoUrlResponse {
  url: string;
}

/* ---------- Itinerary: days & stops ---------- */

export const STOP_KINDS = ['hotel', 'destination', 'food', 'shop'] as const;
export type StopKind = (typeof STOP_KINDS)[number];

/** How you get TO a stop from the one before it. */
export const LEG_MODES = ['road', 'boat', 'cable', 'flight'] as const;
export type LegMode = (typeof LEG_MODES)[number];

/** Local times as 'HH:MM'. */
export interface FlightInfo {
  number: string | null;
  departs: string | null;
  arrives: string | null;
}

export interface Stop {
  id: string;
  tripId: string;
  /** null = not scheduled yet */
  date: IsoDate | null;
  order: number;
  name: string;
  placeId: string | null;
  address: string | null;
  location: LatLng;
  kind: StopKind;
  arriveBy: LegMode | null;
  /** Planned time, 'HH:MM' */
  time: string | null;
  flight: FlightInfo | null;
  note: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateStopRequest {
  name: string;
  location: LatLng;
  date?: IsoDate | null;
  placeId?: string | null;
  address?: string | null;
  /** Defaults to 'destination'. */
  kind?: StopKind;
  arriveBy?: LegMode | null;
  time?: string | null;
  flight?: Partial<FlightInfo> | null;
  note?: string | null;
}

export type UpdateStopRequest = Partial<CreateStopRequest>;

/** PUT /trips/:id/stops/order: the full new order for ONE day. */
export interface ReorderStopsRequest {
  date: IsoDate | null;
  stopIds: string[];
}

/** Every day of a trip: ['2026-11-07', '2026-11-08', …]. */
export function tripDates(startDate: IsoDate, endDate: IsoDate): IsoDate[] {
  const days: IsoDate[] = [];
  const start = Date.parse(`${startDate}T00:00:00Z`);
  const count = tripDayCount(startDate, endDate);
  for (let i = 0; i < count; i++) {
    days.push(new Date(start + i * 86_400_000).toISOString().slice(0, 10));
  }
  return days;
}

/* ---------- Drawing a day on the map ---------- */

/** One line on the map. Road lines follow the streets; the rest are drawn straight or as arcs. */
export type LineSegment =
  | {
      type: 'road';
      points: LatLng[];
      /** Google's route, or null = draw a dashed straight line instead */
      polyline: string | null;
    }
  | { type: 'boat' | 'cable' | 'flight'; from: LatLng; to: LatLng };

/** GET /lines/:tripId?date=… */
export interface DayLines {
  date: IsoDate;
  segments: LineSegment[];
}

/* ---------- Live updates ---------- */

/** A trip as everyone sees it: Trip without the viewer's own role. */
export type TripDetails = Omit<Trip, 'myRole'>;

export interface EventActor {
  userId: string;
  name: string;
}

/** Something that just changed in a trip. Carries full objects, so applying it twice is harmless. */
export type TripLiveEvent =
  | { type: 'trip.updated'; trip: TripDetails }
  | { type: 'trip.deleted' }
  | { type: 'members.changed' }
  | { type: 'member.removed'; userId: string }
  | { type: 'stop.upserted'; stop: Stop }
  | { type: 'stop.deleted'; stopId: string }
  | { type: 'stops.replaced'; stops: Stop[] }
  | { type: 'pin.upserted'; pin: Pin }
  | { type: 'pin.deleted'; pinId: string }
  | { type: 'note.upserted'; note: Note }
  | { type: 'note.deleted'; noteId: string };

/** What arrives over the live connection: the event plus who did it and when. */
export type TripLiveMessage = TripLiveEvent & {
  tripId: string;
  by: EventActor;
  at: string;
};

/* ---------- Shared pins ---------- */

export const PIN_CATEGORIES = ['sight', 'food', 'shop', 'hotel'] as const;
export type PinCategory = (typeof PIN_CATEGORIES)[number];

export interface Pin {
  id: string;
  tripId: string;
  name: string;
  note: string | null;
  category: PinCategory;
  placeId: string | null;
  address: string | null;
  location: LatLng;
  /** Only this person can edit it (the owner may also delete it). */
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreatePinRequest {
  name: string;
  location: LatLng;
  /** Defaults to 'sight'. */
  category?: PinCategory;
  note?: string | null;
  placeId?: string | null;
  address?: string | null;
}

/** A pin's place can't move; delete it and add a new one instead. */
export interface UpdatePinRequest {
  name?: string;
  category?: PinCategory;
  note?: string | null;
}

/* ---------- Notes (shared checklists) ---------- */

export interface NoteItem {
  id: string;
  text: string;
  done: boolean;
  createdBy: string;
  createdAt: string;
}

export interface Note {
  id: string;
  tripId: string;
  title: string;
  items: NoteItem[];
  /** Only this person can delete the whole note. */
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateNoteRequest {
  title?: string;
}

export interface UpdateNoteRequest {
  title: string;
}

export interface AddNoteItemRequest {
  text: string;
}

export interface UpdateNoteItemRequest {
  text?: string;
  done?: boolean;
}

/* ---------- Google full search (more results) ---------- */

/** POST /places/search */
export interface PlaceSearchRequest {
  query: string;
  /** The trip's country: added to the search and used as the region. */
  country?: CountryCode;
  /** Prefer places near here. */
  near?: LatLng;
}

/** One place from the full search, already with its position (no details call needed). */
export interface PlaceSearchHit {
  placeId: string;
  name: string;
  address: string;
  location: LatLng;
  types: string[];
}
