import { Component, OnInit, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { InviteRole, InviteSummary, Trip, TripMember } from '@travlog/shared';
import { apiErrorMessage, isForbidden } from '../../core/api-error';
import { formatShortDate } from '../../core/dates';
import { targetValue } from '../../core/dom';
import { MeService } from '../../core/me.service';
import { roleLabel } from '../../core/roles';
import { canShare, copyText, shareLink } from '../../core/share';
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
  private readonly meService = inject(MeService);

  protected readonly data = signal<PageData | null>(null);
  protected readonly loadError = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);

  protected readonly inviteRole = signal<InviteRole>('editor');
  /** The link just created, for the role picked above. Cleared when the role changes. */
  protected readonly link = signal<{ url: string; role: InviteRole } | null>(null);
  protected readonly copied = signal(false);
  protected readonly note = signal<string | null>(null);

  /** Only show "Share…" where the device has a share sheet. */
  protected readonly canShare = canShare();
  protected readonly roleLabel = roleLabel;
  protected readonly formatShortDate = formatShortDate;

  private copiedTimer: ReturnType<typeof setTimeout> | undefined;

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

  /** Switching role clears the link, so you never share a link for the wrong role. */
  protected chooseRole(role: InviteRole): void {
    if (role === this.inviteRole()) return;
    this.inviteRole.set(role);
    this.link.set(null);
    this.copied.set(false);
    this.note.set(null);
  }

  protected async createLink(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    this.note.set(null);
    try {
      const invite = await this.sharing.createInvite(this.id(), this.inviteRole());
      this.link.set({ url: this.sharing.inviteLink(invite.token), role: invite.role });
      this.copied.set(false);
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

  /** Copies ONLY the link, ready to paste anywhere. */
  protected async copy(): Promise<void> {
    const link = this.link();
    if (!link) return;
    if (await copyText(link.url)) {
      this.copied.set(true);
      this.note.set(null);
      clearTimeout(this.copiedTimer);
      this.copiedTimer = setTimeout(() => this.copied.set(false), 2000);
    } else {
      this.note.set('Couldn’t copy. Your browser blocked it.');
    }
  }

  /** Opens the share sheet with the full message (WhatsApp, Messages…). */
  protected async share(): Promise<void> {
    const link = this.link();
    const trip = this.data()?.trip;
    if (!link || !trip) return;

    const result = await shareLink({
      title: `Join ${trip.name} on Travlog`,
      text: `Join my trip “${trip.name}” on Travlog`,
      url: link.url,
    });
    if (result === 'copied') this.note.set('Sharing isn’t available here, so the link was copied.');
    if (result === 'failed') this.note.set('Couldn’t share. Try Copy link instead.');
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
