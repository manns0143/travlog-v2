import type { Page, Route } from '@playwright/test';
import type { World } from './world';

const API = '/e2e-api';

/** Answers the app's API calls from the world, like a tiny server. */
export async function mockApi(page: Page, world: World): Promise<void> {
  // No live sync and no Google Maps in tests: the app must cope without them
  await page.route('**/socket.io/**', (route) => route.abort());
  await page.route('https://maps.googleapis.com/**', (route) => route.abort());

  await page.route(`**${API}/**`, async (route) => {
    if (world.down) return route.abort('internetdisconnected');
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname.slice(url.pathname.indexOf(API) + API.length);
    const method = req.method();
    world.calls.push(`${method} ${path}`);
    const body = req.postDataJSON?.() as Record<string, unknown> | null;
    await answer(route, world, method, path, body);
  });
}

function json(route: Route, data: unknown, status = 200) {
  return route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });
}

async function answer(
  route: Route,
  w: World,
  method: string,
  path: string,
  body: Record<string, unknown> | null,
) {
  const summary = { ...w.trip, memberCount: w.trip.members.length };
  const note = (id: string) => w.notes.find((n) => n.id === id);
  let m: RegExpExecArray | null;

  if (path === '/health') return json(route, { status: 'ok' });
  if (path === '/me') return json(route, w.me);
  if (path === '/trips' && method === 'GET') return json(route, [summary]);
  if (path === '/trips/t1') return json(route, w.trip);
  if (path === '/trips/t1/stops') return json(route, w.stops);
  if (path === '/trips/t1/pins') return json(route, w.pins);
  if (path === '/trips/t1/notes' && method === 'GET') return json(route, w.notes);
  if (path.startsWith('/lines/')) return json(route, { date: w.trip.startDate, segments: [] });
  if (path === '/maps/key') return json(route, { key: 'e2e' });

  if ((m = /^\/trips\/t1\/notes\/([^/]+)\/items$/.exec(path)) && method === 'POST') {
    const n = note(m[1]!)!;
    n.items.push({
      id: `i${n.items.length + 1}`,
      text: String(body?.['text']),
      done: false,
      createdBy: 'u1',
      createdAt: new Date().toISOString(),
    });
    return json(route, n);
  }
  if ((m = /^\/trips\/t1\/notes\/([^/]+)\/items\/([^/]+)$/.exec(path)) && method === 'PATCH') {
    const n = note(m[1]!)!;
    n.items = n.items.map((i) => (i.id === m![2] ? { ...i, ...body } : i));
    return json(route, n);
  }

  if (path === '/places/autocomplete') {
    return json(route, [
      {
        placeId: 'ChIJ_banh_mi_25',
        name: 'Banh Mi 25',
        secondary: 'Hang Ca, Hanoi',
        types: ['restaurant'],
      },
    ]);
  }

  return json(route, { error: 'not_found' }, 404);
}
