import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import type {
  AcceptInviteResponse,
  CreatedInvite,
  InvitePreview,
  InviteRole,
  InviteSummary,
  Trip,
} from '@travlog/shared';
import { environment } from '../../environments/environment';

@Injectable({ providedIn: 'root' })
export class SharingService {
  private readonly http = inject(HttpClient);
  private readonly api = environment.apiUrl;

  private tripUrl(tripId: string): string {
    return `${this.api}/trips/${encodeURIComponent(tripId)}`;
  }

  /** The link to share. The token goes after '#', so it's never sent to any server. */
  inviteLink(token: string): string {
    return `${window.location.origin}/join#${token}`;
  }

  createInvite(tripId: string, role: InviteRole): Promise<CreatedInvite> {
    return firstValueFrom(
      this.http.post<CreatedInvite>(`${this.tripUrl(tripId)}/invites`, { role }),
    );
  }

  listInvites(tripId: string): Promise<InviteSummary[]> {
    return firstValueFrom(this.http.get<InviteSummary[]>(`${this.tripUrl(tripId)}/invites`));
  }

  async revokeInvite(tripId: string, inviteId: string): Promise<void> {
    await firstValueFrom(
      this.http.delete(`${this.tripUrl(tripId)}/invites/${encodeURIComponent(inviteId)}`),
    );
  }

  lookup(token: string): Promise<InvitePreview> {
    return firstValueFrom(this.http.post<InvitePreview>(`${this.api}/invites/lookup`, { token }));
  }

  accept(token: string): Promise<AcceptInviteResponse> {
    return firstValueFrom(
      this.http.post<AcceptInviteResponse>(`${this.api}/invites/accept`, { token }),
    );
  }

  changeRole(tripId: string, userId: string, role: InviteRole): Promise<Trip> {
    return firstValueFrom(
      this.http.patch<Trip>(`${this.tripUrl(tripId)}/members/${encodeURIComponent(userId)}`, {
        role,
      }),
    );
  }

  /** Remove someone (owner), or yourself (= leave the trip). */
  async removeMember(tripId: string, userId: string): Promise<void> {
    await firstValueFrom(
      this.http.delete(`${this.tripUrl(tripId)}/members/${encodeURIComponent(userId)}`),
    );
  }
}
