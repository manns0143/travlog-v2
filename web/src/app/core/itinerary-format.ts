import type { IsoDate, Stop } from '@travlog/shared';

const chipFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});
const titleFormat = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});

const asUtc = (date: IsoDate) => new Date(`${date}T00:00:00Z`);

/** "7 Nov" */
export function dayChipLabel(date: IsoDate): string {
  return chipFormat.format(asUtc(date));
}

/** "Sat 7 Nov" */
export function dayTitle(date: IsoDate): string {
  return titleFormat.format(asUtc(date)).replace(',', '');
}

/** The grey line under a stop: how you get there, then the note. */
export function stopMeta(stop: Stop): string {
  const parts: string[] = [];
  if (stop.arriveBy === 'flight') {
    const f = stop.flight;
    const times = f?.departs && f.arrives ? `${f.departs} → ${f.arrives}` : null;
    parts.push(['Flight', f?.number, times].filter(Boolean).join(' '));
  } else if (stop.arriveBy === 'boat') {
    parts.push('By boat');
  } else if (stop.arriveBy === 'cable') {
    parts.push('Cable car');
  }
  if (stop.note) parts.push(stop.note);
  return parts.join(' · ');
}
