import { Component, OnDestroy, OnInit, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type { Note, Trip } from '@travlog/shared';
import { apiErrorMessage } from '../../core/api-error';
import { applyLiveNotes } from '../../core/live/apply-notes';
import { LiveService } from '../../core/live/live.service';
import { MeService } from '../../core/me.service';
import { NotesService } from '../../core/notes.service';
import { ToastService } from '../../core/toast.service';
import { TripsService } from '../../core/trips.service';

@Component({
  selector: 'tl-trip-notes',
  imports: [RouterLink],
  templateUrl: './trip-notes.html',
  styleUrl: './trip-notes.scss',
})
export class TripNotesPage implements OnInit, OnDestroy {
  readonly id = input.required<string>();

  private readonly trips = inject(TripsService);
  private readonly notesService = inject(NotesService);
  private readonly live = inject(LiveService);
  private readonly meService = inject(MeService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  protected readonly trip = signal<Trip | null>(null);
  protected readonly notes = signal<Note[] | null>(null);
  protected readonly loadError = signal<string | null>(null);
  protected readonly busy = signal(false);

  private stopWatching: (() => void) | null = null;

  protected readonly canEdit = computed(() => {
    const role = this.trip()?.myRole;
    return role === 'owner' || role === 'editor';
  });

  async ngOnInit(): Promise<void> {
    try {
      const [trip, notes] = await Promise.all([
        this.trips.get(this.id()),
        this.notesService.list(this.id()),
      ]);
      this.trip.set(trip);
      this.notes.set(notes);
      this.stopWatching = this.live.watchTrip(trip.id, {
        onEvent: (message) => {
          const next = applyLiveNotes(this.notes() ?? [], message);
          if (next) this.notes.set(next);
          if (message.type === 'trip.deleted') this.lose('This trip was deleted.');
        },
        onAccessLost: () => this.lose('You no longer have access to this trip.'),
        onResync: () => void this.reload(),
      });
    } catch (err) {
      this.loadError.set(apiErrorMessage(err));
    }
  }

  ngOnDestroy(): void {
    this.stopWatching?.();
  }

  private async reload(): Promise<void> {
    try {
      this.notes.set(await this.notesService.list(this.id()));
    } catch {
      // keep what's on screen; the next reconnect tries again
    }
  }

  private lose(message: string): void {
    this.toast.show(message);
    void this.router.navigateByUrl('/', { replaceUrl: true });
  }

  protected progress(note: Note): string {
    if (note.items.length === 0) return 'Empty';
    const done = note.items.filter((i) => i.done).length;
    return `${done} of ${note.items.length} done`;
  }

  protected memberName(userId: string): string {
    if (userId === this.meService.me()?.id) return 'you';
    return this.trip()?.members.find((m) => m.userId === userId)?.name ?? 'a former member';
  }

  protected async newNote(): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    try {
      const note = await this.notesService.create(this.id());
      await this.router.navigate(['/trips', this.id(), 'notes', note.id], {
        queryParams: { fresh: 1 },
      });
    } catch (err) {
      this.toast.show(apiErrorMessage(err));
    } finally {
      this.busy.set(false);
    }
  }
}
