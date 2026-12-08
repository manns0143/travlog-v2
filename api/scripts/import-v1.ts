// Imports the v1 Vietnam trip into v2, THROUGH the API, as you.
//
//   TOKEN=… node api/scripts/import-v1.ts ~/Downloads/v1-export.json --dry-run
//   TOKEN=… node api/scripts/import-v1.ts ~/Downloads/v1-export.json
//
// Options: --api=http://localhost:3000 (default: the live API)   --name="Vietnam 2026"
import { readFileSync } from 'node:fs';
import { convertV1, type V1Export } from '../src/import/v1-convert.ts';

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--'));
const flag = (name: string) =>
  args
    .find((a) => a.startsWith(`--${name}=`))
    ?.split('=')
    .slice(1)
    .join('=');
const dryRun = args.includes('--dry-run');
const api = flag('api') ?? 'https://travlog-api.onrender.com';
const name = flag('name') ?? 'Vietnam 2026';
const token = process.env['TOKEN'];

if (!file)
  throw new Error('Usage: TOKEN=… node api/scripts/import-v1.ts <export.json> [--dry-run]');
if (!token && !dryRun) throw new Error('Set TOKEN first (see the instructions).');

const plan = convertV1(JSON.parse(readFileSync(file, 'utf8')) as V1Export);
const items = plan.notes.reduce((sum, n) => sum + n.items.length, 0);
console.log(
  `${name}: ${plan.startDate} → ${plan.endDate} · ${plan.stops.length} stops · ` +
    `${plan.pins.length} pins · ${plan.notes.length} notes (${items} items)`,
);

if (dryRun) {
  for (const s of plan.stops) {
    const how = s.arriveBy ? ` [${s.arriveBy}]` : '';
    console.log(`  ${s.date} ${s.time ?? '     '} ${s.name}${how}${s.note ? ` — ${s.note}` : ''}`);
  }
  console.log('Dry run: nothing was created.');
  process.exit(0);
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${api}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${await res.text()}`);
  return (await res.json()) as T;
}

const trip = await call<{ id: string }>('POST', '/trips', {
  destination: 'VN',
  name,
  startDate: plan.startDate,
  endDate: plan.endDate,
});
console.log(`Trip created: ${trip.id}`);

for (const stop of plan.stops) await call('POST', `/trips/${trip.id}/stops`, stop);
console.log(`✓ ${plan.stops.length} stops`);

for (const pin of plan.pins) await call('POST', `/trips/${trip.id}/pins`, pin);
console.log(`✓ ${plan.pins.length} pins`);

for (const note of plan.notes) {
  const created = await call<{ id: string }>('POST', `/trips/${trip.id}/notes`, {
    title: note.title,
  });
  for (const item of note.items) {
    const after = await call<{ items: { id: string }[] }>(
      'POST',
      `/trips/${trip.id}/notes/${created.id}/items`,
      {
        text: item.text,
      },
    );
    if (item.done) {
      const added = after.items[after.items.length - 1]!;
      await call('PATCH', `/trips/${trip.id}/notes/${created.id}/items/${added.id}`, {
        done: true,
      });
    }
  }
}
console.log(`✓ ${plan.notes.length} notes`);
console.log(`Done. Open: https://travlog-web.onrender.com/trips/${trip.id}`);
