import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import type { Me, UpdateMeRequest } from '@travlog/shared';
import { environment } from '../../environments/environment';

@Injectable({ providedIn: 'root' })
export class MeService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/me`;
  private readonly state = signal<Me | null>(null);

  /** The signed-in user's profile, once loaded. */
  readonly me = this.state.asReadonly();

  /** Fetches the profile (the API creates it on the very first visit). */
  async load(): Promise<Me> {
    const me = await firstValueFrom(this.http.get<Me>(this.url));
    this.state.set(me);
    return me;
  }

  async update(patch: UpdateMeRequest): Promise<Me> {
    const me = await firstValueFrom(this.http.patch<Me>(this.url, patch));
    this.state.set(me);
    return me;
  }

  /** Forget the profile (on sign-out). */
  clear(): void {
    this.state.set(null);
  }
}
