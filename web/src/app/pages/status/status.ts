import { Component, inject, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import type { HealthResponse } from '@travlog/shared';
import { environment } from '../../../environments/environment';

type ApiState =
  { kind: 'loading' } | { kind: 'ok'; health: HealthResponse } | { kind: 'error'; message: string };

@Component({
  selector: 'tl-status',
  imports: [RouterLink],
  templateUrl: './status.html',
  styleUrl: './status.scss',
})
export class StatusPage {
  private readonly http = inject(HttpClient);

  protected readonly apiUrl = environment.apiUrl;
  protected readonly state = signal<ApiState>({ kind: 'loading' });

  constructor() {
    this.check();
  }

  protected check(): void {
    this.state.set({ kind: 'loading' });
    this.http.get<HealthResponse>(`${this.apiUrl}/health`).subscribe({
      next: (health) => this.state.set({ kind: 'ok', health }),
      error: (err: HttpErrorResponse) => {
        // 503 = API is up but the database isn't; the body still has the details
        if (err.status === 503 && err.error) {
          this.state.set({ kind: 'ok', health: err.error as HealthResponse });
        } else {
          this.state.set({
            kind: 'error',
            message: err.status === 0 ? 'API unreachable' : `HTTP ${err.status}`,
          });
        }
      },
    });
  }
}
