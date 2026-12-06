import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AuthService } from '../auth/auth.service';
import { LiveService, SOCKET_FACTORY, type TripWatcher } from './live.service';

const TRIP = 'aaaaaaaaaaaaaaaaaaaaaaaa';

/** Just enough of a Socket.IO client: we fire its events by hand. */
class FakeSocket {
  connected = false;
  active = true;
  readonly emitted: unknown[][] = [];
  connects = 0;
  private readonly handlers = new Map<string, ((...args: unknown[]) => void)[]>();

  on(event: string, handler: (...args: unknown[]) => void): this {
    this.handlers.set(event, [...(this.handlers.get(event) ?? []), handler]);
    return this;
  }
  emit(...args: unknown[]): this {
    this.emitted.push(args);
    const reply = args[args.length - 1];
    if (args[0] === 'trip:join' && typeof reply === 'function') reply(this.joinResult);
    return this;
  }
  connect(): this {
    this.connects++;
    return this;
  }
  disconnect(): this {
    this.connected = false;
    return this;
  }
  /** Pretend the server accepted the connection. */
  fireConnect(): void {
    this.connected = true;
    this.handlers.get('connect')?.forEach((h) => h());
  }
  joinResult: unknown = { ok: true };
}

function setup() {
  const socket = new FakeSocket();
  TestBed.configureTestingModule({
    providers: [
      { provide: SOCKET_FACTORY, useValue: () => socket },
      {
        provide: AuthService,
        useValue: { user: signal({ uid: 'u1' }), idToken: async () => 'token' },
      },
    ],
  });
  const live = TestBed.inject(LiveService);
  const watcher = {
    onEvent: vi.fn(),
    onAccessLost: vi.fn(),
    onResync: vi.fn(),
  } satisfies TripWatcher;
  return { socket, live, watcher };
}

const setHidden = (hidden: boolean) => {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
  document.dispatchEvent(new Event('visibilitychange'));
};

describe('LiveService', () => {
  afterEach(() => {
    vi.useRealTimers();
    setHidden(false);
  });

  it('joins the trip on connect, and reloads the screen only after a REconnect', () => {
    const { socket, live, watcher } = setup();
    live.watchTrip(TRIP, watcher);

    socket.fireConnect();
    expect(live.status()).toBe('live');
    expect(socket.emitted.filter(([name]) => name === 'trip:join')).toHaveLength(1);
    expect(watcher.onResync).not.toHaveBeenCalled(); // the page has just loaded

    socket.fireConnect(); // the connection dropped and came back
    expect(watcher.onResync).toHaveBeenCalledTimes(1);
    expect(socket.emitted.filter(([name]) => name === 'trip:join')).toHaveLength(2);
  });

  it('starts a fresh connection when the app comes back after a while', () => {
    vi.useFakeTimers();
    const { socket, live, watcher } = setup();
    live.watchTrip(TRIP, watcher);
    socket.fireConnect();

    setHidden(true);
    vi.advanceTimersByTime(2_000);
    setHidden(false); // a quick glance away: nothing to do
    expect(socket.connects).toBe(0);

    setHidden(true);
    vi.advanceTimersByTime(60_000);
    setHidden(false); // a minute in the background: start fresh
    expect(socket.connects).toBe(1);
    expect(live.status()).toBe('connecting');
  });

  it('tells the page when it may no longer listen to the trip', () => {
    const { socket, live, watcher } = setup();
    socket.joinResult = { ok: false, error: 'trip_not_found' };
    live.watchTrip(TRIP, watcher);
    socket.fireConnect();
    expect(watcher.onAccessLost).toHaveBeenCalled();
  });
});
