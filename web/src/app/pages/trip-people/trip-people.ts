import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { InviteRole, InviteSummary, Trip, TripMember } from '@travlog/shared';
import { apiErrorMessage, isForbidden } from '../../core/api-error';
import { formatShortDate } from '../../core/dates';
import { targetValue } from '../../core/dom';
import { MeService } from '../../core/me.service';
import { roleLabel } from '../../core/roles';
import { shareLink } from '../../core/share';
import { SharingService } from '../../core/sharing.service';
import { TripsService } from '../../core/trips.service';

interface PageData {
  trip: Trip;
  invites: InviteSummary[];
}

@Component({
  selector: 'tl-trip-people',
  imports: [RouterLink],
  templateUrl: './trip-people.html',
  styleUrl: './trip-people.scss',
})
export class TripPeoplePage implements OnInit {
  readonly id = input.required<string>();

  private readonly trips = inject(TripsService);
  private readonly sharing = inject(SharingService);

  protected readonly data = signal<PageData | null>(null);
  protected readonly loadError = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);

  protected readonly inviteRole = signal<InviteRole>('editor');
  protected readonly newLink = signal<{ url: string; role: InviteRole } | null>(null);
  protected readonly shareNote = signal<string | null>(null);

  protected readonly roleLabel = roleLabel;
  protected readonly formatShortDate = formatShortDate;

  private readonly meService = inject(MeService);

  async ngOnInit(): Promise<void> {
    try {
      const [trip, invites] = await Promise.all([
        this.trips.get(this.id()),
        this.sharing.listInvites(this.id()),
      ]);
      this.data.set({ trip, invites });
    } catch (err) {
      this.loadError.set(
        isForbidden(err) ? 'Only the trip’s owner can manage people.' : apiErrorMessage(err),
      );
    }
  }

  protected isMe(member: TripMember): boolean {
    return member.userId === this.meService.me()?.id;
  }

  /** Step 1: create the link (network call). */
  protected async createLink(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    this.shareNote.set(null);
    try {
      const invite = await this.sharing.createInvite(this.id(), this.inviteRole());
      this.newLink.set({ url: this.sharing.inviteLink(invite.token), role: invite.role });
      this.data.update(
        (d) =>
          d && {
            ...d,
            invites: [
              {
                id: invite.id,
                role: invite.role,
                expiresAt: invite.expiresAt,
                createdAt: new Date().toISOString(),
              },
              ...d.invites,
            ],
          },
      );
    } catch (err) {
      this.error.set(apiErrorMessage(err));
    } finally {
      this.busy.set(false);
    }
  }

  /** Step 2: a fresh tap opens the share sheet (iPhones require that). */
  protected async share(): Promise<void> {
    const link = this.newLink();
    const trip = this.data()?.trip;
    if (!link || !trip) return;

    const result = await shareLink({
      title: `Join ${trip.name} on Travlog`,
      text: `Join my trip “${trip.name}” on Travlog`,
      url: link.url,
    });
    if (result === 'copied') this.shareNote.set('Link copied. Paste it in WhatsApp or Messages.');
    if (result === 'failed') this.shareNote.set('Couldn’t share. Copy the link above instead.');
  }

  protected selectAll(event: Event): void {
    (event.target as HTMLInputElement).select();
  }

  protected async changeRole(member: TripMember, event: Event): Promise<void> {
    const role = targetValue(event) as InviteRole;
    this.error.set(null);
    try {
      const trip = await this.sharing.changeRole(this.id(), member.userId, role);
      this.data.update((d) => d && { ...d, trip });
    } catch (err) {
      this.error.set(apiErrorMessage(err));
    }
  }

  protected async remove(member: TripMember): Promise<void> {
    if (!confirm(`Remove ${member.name} from this trip?`)) return;
    this.error.set(null);
    try {
      await this.sharing.removeMember(this.id(), member.userId);
      this.data.update(
        (d) =>
          d && {
            ...d,
            trip: { ...d.trip, members: d.trip.members.filter((m) => m.userId !== member.userId) },
          },
      );
    } catch (err) {
      this.error.set(apiErrorMessage(err));
    }
  }

  protected async revoke(invite: InviteSummary): Promise<void> {
    this.error.set(null);
    try {
      await this.sharing.revokeInvite(this.id(), invite.id);
      this.data.update((d) => d && { ...d, invites: d.invites.filter((i) => i.id !== invite.id) });
    } catch (err) {
      this.error.set(apiErrorMessage(err));
    }
  }
}
