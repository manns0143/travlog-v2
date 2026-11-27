import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { environment } from '../../../environments/environment';
import { authInterceptor } from './auth.interceptor';
import { AuthService } from './auth.service';

// The token is fetched asynchronously, so let pending promises settle before checking
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('authInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let token: string | null;

  beforeEach(() => {
    token = 'aaa.bbb.ccc';
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { idToken: async () => token } },
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('adds the sign-in token to calls to our API', async () => {
    http.get(`${environment.apiUrl}/me`).subscribe();
    await settle();
    const req = backend.expectOne(`${environment.apiUrl}/me`);
    expect(req.request.headers.get('Authorization')).toBe('Bearer aaa.bbb.ccc');
    req.flush({});
  });

  it('sends no Authorization header when signed out', async () => {
    token = null;
    http.get(`${environment.apiUrl}/me`).subscribe();
    await settle();
    const req = backend.expectOne(`${environment.apiUrl}/me`);
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({});
  });

  it('never sends the token to any other site', async () => {
    http.get('https://example.com/data').subscribe();
    await settle();
    const req = backend.expectOne('https://example.com/data');
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({});
  });
});
