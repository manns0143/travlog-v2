import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { App } from './app';
import { environment } from '../environments/environment';

describe('App (health card)', () => {
  let http: HttpTestingController;
  const url = `${environment.apiUrl}/health`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [App],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function text(el: HTMLElement): string {
    return el.textContent ?? '';
  }

  it('shows ok and the version when API and DB are up', async () => {
    const fixture = TestBed.createComponent(App);
    http.expectOne(url).flush({ status: 'ok', db: 'up', uptimeSec: 5, version: 'abc1234' });
    await fixture.whenStable();
    expect(text(fixture.nativeElement)).toContain('ok');
    expect(text(fixture.nativeElement)).toContain('abc1234');
  });

  it('shows degraded when the API returns 503', async () => {
    const fixture = TestBed.createComponent(App);
    http
      .expectOne(url)
      .flush(
        { status: 'degraded', db: 'down', uptimeSec: 5, version: 'abc1234' },
        { status: 503, statusText: 'Service Unavailable' },
      );
    await fixture.whenStable();
    expect(text(fixture.nativeElement)).toContain('degraded');
    expect(text(fixture.nativeElement)).toContain('down');
  });

  it('shows "API unreachable" on a network error', async () => {
    const fixture = TestBed.createComponent(App);
    http.expectOne(url).error(new ProgressEvent('error'));
    await fixture.whenStable();
    expect(text(fixture.nativeElement)).toContain('API unreachable');
  });
});
