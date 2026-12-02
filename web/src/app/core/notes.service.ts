import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import type { Note, UpdateNoteItemRequest } from '@travlog/shared';
import { environment } from '../../environments/environment';

@Injectable({ providedIn: 'root' })
export class NotesService {
  private readonly http = inject(HttpClient);
  private readonly api = environment.apiUrl;

  private url(tripId: string, noteId?: string, itemId?: string): string {
    let url = `${this.api}/trips/${encodeURIComponent(tripId)}/notes`;
    if (noteId) url += `/${encodeURIComponent(noteId)}`;
    if (itemId) url += `/items/${encodeURIComponent(itemId)}`;
    return url;
  }

  list(tripId: string): Promise<Note[]> {
    return firstValueFrom(this.http.get<Note[]>(this.url(tripId)));
  }

  create(tripId: string, title?: string): Promise<Note> {
    return firstValueFrom(this.http.post<Note>(this.url(tripId), title ? { title } : {}));
  }

  rename(tripId: string, noteId: string, title: string): Promise<Note> {
    return firstValueFrom(this.http.patch<Note>(this.url(tripId, noteId), { title }));
  }

  async remove(tripId: string, noteId: string): Promise<void> {
    await firstValueFrom(this.http.delete(this.url(tripId, noteId)));
  }

  addItem(tripId: string, noteId: string, text: string): Promise<Note> {
    return firstValueFrom(this.http.post<Note>(`${this.url(tripId, noteId)}/items`, { text }));
  }

  updateItem(
    tripId: string,
    noteId: string,
    itemId: string,
    body: UpdateNoteItemRequest,
  ): Promise<Note> {
    return firstValueFrom(this.http.patch<Note>(this.url(tripId, noteId, itemId), body));
  }

  removeItem(tripId: string, noteId: string, itemId: string): Promise<Note> {
    return firstValueFrom(this.http.delete<Note>(this.url(tripId, noteId, itemId)));
  }
}
