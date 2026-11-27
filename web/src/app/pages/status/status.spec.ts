import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../environments/environment';
import { StatusPage } from './status';

describe('StatusPage', () => {
  let http: HttpTestingController;
  const url = `${environment.apiUrl}/health`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [StatusPage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  const text = (el: HTMLElement) => el.textContent ?? '';

  it('shows ok and the version when API and DB are up', async () => {
    const fixture = TestBed.createComponent(StatusPage);
    http.expectOne(url).flush({ status: 'ok', db: 'up', uptimeSec: 5, version: 'abc1234' });
    await fixture.whenStable();
    expect(text(fixture.nativeElement)).toContain('ok');
    expect(text(fixture.nativeElement)).toContain('abc1234');
  });

  it('shows degraded when the API returns 503', async () => {
    const fixture = TestBed.createComponent(StatusPage);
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
    const fixture = TestBed.createComponent(StatusPage);
    http.expectOne(url).error(new ProgressEvent('error'));
    await fixture.whenStable();
    expect(text(fixture.nativeElement)).toContain('API unreachable');
  });
});
