import { Component, OnDestroy, OnInit, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type { Note, NoteItem, Trip } from '@travlog/shared';
import { apiErrorMessage } from '../../core/api-error';
import { targetValue } from '../../core/dom';
import { LiveService } from '../../core/live/live.service';
import { MeService } from '../../core/me.service';
import { NotesService } from '../../core/notes.service';
import { ToastService } from '../../core/toast.service';
import { TripsService } from '../../core/trips.service';

@Component({
  selector: 'tl-trip-note',
  imports: [RouterLink],
  templateUrl: './trip-note.html',
  styleUrl: './trip-note.scss',
})
export class TripNotePage implements OnInit, OnDestroy {
  readonly id = input.required<string>();
  readonly noteId = input.required<string>();
  /** ?fresh=1 right after creating: select the title so it can be typed over */
  readonly fresh = input<string | undefined>();

  private readonly trips = inject(TripsService);
  private readonly notesService = inject(NotesService);
  private readonly live = inject(LiveService);
  private readonly meService = inject(MeService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  protected readonly targetValue = targetValue;

  protected readonly trip = signal<Trip | null>(null);
  protected readonly note = signal<Note | null>(null);
  protected readonly loadError = signal<string | null>(null);
  protected readonly title = signal('');
  protected readonly draft = signal('');

  /** Items typed here that the server hasn't confirmed yet, shown straight away */
  private readonly pending = signal<NoteItem[]>([]);
  protected readonly items = computed(() => [...(this.note()?.items ?? []), ...this.pending()]);
  protected readonly isPending = (item: NoteItem) => item.id.startsWith('temp-');

  private titleFocused = false;
  private stopWatching: (() => void) | null = null;

  protected readonly canEdit = computed(() => {
    const role = this.trip()?.myRole;
    return role === 'owner' || role === 'editor';
  });

  /** v1's rule: only the note's creator deletes it (the owner may too, to tidy up). */
  protected readonly canDelete = computed(() => {
    const note = this.note();
    if (!note) return false;
    const mine = note.createdBy === this.meService.me()?.id && this.canEdit();
    return mine || this.trip()?.myRole === 'owner';
  });

  async ngOnInit(): Promise<void> {
    try {
      const [trip, notes] = await Promise.all([
        this.trips.get(this.id()),
        this.notesService.list(this.id()),
      ]);
      this.trip.set(trip);
      const note = notes.find((n) => n.id === this.noteId()) ?? null;
      if (!note) {
        this.loadError.set('This note was deleted.');
        return;
      }
      this.show(note);
      if (this.fresh())
        setTimeout(() => document.querySelector<HTMLInputElement>('.note-title')?.select(), 0);

      this.stopWatching = this.live.watchTrip(trip.id, {
        onEvent: (message) => {
          if (message.type === 'note.upserted' && message.note.id === this.noteId())
            this.show(message.note);
          if (message.type === 'note.deleted' && message.noteId === this.noteId()) {
            this.leave('This note was deleted.');
          }
          if (message.type === 'trip.deleted') this.leave('This trip was deleted.', true);
        },
        onAccessLost: () => this.leave('You no longer have access to this trip.', true),
        onResync: () => void this.reload(),
      });
    } catch (err) {
      this.loadError.set(apiErrorMessage(err));
    }
  }

  ngOnDestroy(): void {
    this.stopWatching?.();
  }

  /** Shows a newer version of the note, without overwriting a title being typed. */
  private show(note: Note): void {
    this.note.set(note);
    if (!this.titleFocused) this.title.set(note.title);
  }

  private async reload(): Promise<void> {
    try {
      const notes = await this.notesService.list(this.id());
      const fresh = notes.find((n) => n.id === this.noteId());
      if (fresh) this.show(fresh);
      else this.leave('This note was deleted.');
    } catch {
      // keep what's on screen; the next reconnect tries again
    }
  }

  private leave(message: string, toTrips = false): void {
    this.stopWatching?.();
    this.stopWatching = null;
    this.toast.show(message);
    void this.router.navigateByUrl(toTrips ? '/' : `/trips/${this.id()}/notes`, {
      replaceUrl: true,
    });
  }

  protected memberName(userId: string): string {
    if (userId === this.meService.me()?.id) return 'you';
    return this.trip()?.members.find((m) => m.userId === userId)?.name ?? 'a former member';
  }

  protected onTitleFocus(): void {
    this.titleFocused = true;
  }

  protected async saveTitle(): Promise<void> {
    this.titleFocused = false;
    const note = this.note();
    if (!note) return;
    const title = this.title().trim().slice(0, 60) || 'Untitled';
    this.title.set(title);
    if (title === note.title) return;
    try {
      this.show(await this.notesService.rename(this.id(), note.id, title));
    } catch (err) {
      this.toast.show(apiErrorMessage(err));
    }
  }

  protected blur(event: Event): void {
    (event.target as HTMLInputElement).blur();
  }

  protected async add(event: Event): Promise<void> {
    event.preventDefault();
    const note = this.note();
    const text = this.draft().trim().slice(0, 200);
    if (!note || !text) return;
    // Show it at once (faded); the server's reply replaces it
    const temp: NoteItem = {
      id: `temp-${crypto.randomUUID()}`,
      text,
      done: false,
      createdBy: this.meService.me()?.id ?? '',
      createdAt: new Date().toISOString(),
    };
    this.pending.update((list) => [...list, temp]);
    this.draft.set('');
    try {
      const saved = await this.notesService.addItem(this.id(), note.id, text);
      this.pending.update((list) => list.filter((i) => i.id !== temp.id));
      this.show(saved);
    } catch (err) {
      this.pending.update((list) => list.filter((i) => i.id !== temp.id));
      if (!this.draft()) this.draft.set(text); // give the text back so nothing is lost
      this.toast.show(apiErrorMessage(err));
    }
  }

  /** Optimistic: the tick shows at once; if saving fails, it's undone and explained. */
  protected async toggle(item: NoteItem): Promise<void> {
    const note = this.note();
    if (!note || !this.canEdit() || this.isPending(item)) return;
    const done = !item.done;
    this.note.set({
      ...note,
      items: note.items.map((i) => (i.id === item.id ? { ...i, done } : i)),
    });
    try {
      this.show(await this.notesService.updateItem(this.id(), note.id, item.id, { done }));
    } catch (err) {
      this.note.set(note); // put it back
      this.toast.show(apiErrorMessage(err));
    }
  }

  protected async removeItem(item: NoteItem): Promise<void> {
    const note = this.note();
    if (!note || this.isPending(item)) return;
    try {
      this.show(await this.notesService.removeItem(this.id(), note.id, item.id));
    } catch (err) {
      this.toast.show(apiErrorMessage(err));
    }
  }

  protected async deleteNote(): Promise<void> {
    const note = this.note();
    if (!note || !confirm(`Delete “${note.title}” for everyone?`)) return;
    try {
      await this.notesService.remove(this.id(), note.id);
      this.stopWatching?.();
      this.stopWatching = null;
      await this.router.navigateByUrl(`/trips/${this.id()}/notes`, { replaceUrl: true });
      this.toast.show('Note deleted');
    } catch (err) {
      this.toast.show(apiErrorMessage(err));
    }
  }
}
