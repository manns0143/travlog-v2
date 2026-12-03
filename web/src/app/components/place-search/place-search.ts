import { Component, OnDestroy, OnInit, inject, input, output, signal } from '@angular/core';
import type { CountryCode, LatLng, PlaceLocation, PlaceSuggestion } from '@travlog/shared';
import { apiErrorMessage } from '../../core/api-error';
import { targetValue } from '../../core/dom';
import { PlacesService } from '../../core/places.service';

export interface PlacePick {
  suggestion: PlaceSuggestion;
  place: PlaceLocation;
}

const newSession = () => crypto.randomUUID();

/** Search Google places (through our API) and pick one. Used by "Add a stop" and "Add a pin". */
@Component({
  selector: 'tl-place-search',
  templateUrl: './place-search.html',
  styleUrl: './place-search.scss',
})
export class PlaceSearch implements OnInit, OnDestroy {
  /** Only suggest places in this country. */
  readonly country = input<CountryCode | null>(null);
  /** For the placeholder: "Search places in Vietnam". */
  readonly countryName = input('');
  /** Prefer places near here. */
  readonly near = input<LatLng | undefined>(undefined);
  /** Start with this already searched (from the trip search screen). */
  readonly initialQuery = input('');
  readonly picked = output<PlacePick>();

  private readonly places = inject(PlacesService);

  protected readonly query = signal('');
  protected readonly results = signal<PlaceSuggestion[]>([]);
  protected readonly searching = signal(false);
  protected readonly error = signal<string | null>(null);

  /** Typing + the final pick = one Google session; a new search box = a new session. */
  private session = newSession();
  private debounce: ReturnType<typeof setTimeout> | undefined;

  ngOnInit(): void {
    const text = this.initialQuery().trim();
    if (!text) return;
    this.query.set(text);
    if (text.length >= 2) void this.search(text);
  }

  ngOnDestroy(): void {
    clearTimeout(this.debounce);
  }

  /** Search after a short pause in typing, not on every key. */
  protected onType(event: Event): void {
    const text = targetValue(event);
    this.query.set(text);
    this.error.set(null);
    clearTimeout(this.debounce);
    if (text.trim().length < 2) {
      this.results.set([]);
      return;
    }
    this.debounce = setTimeout(() => void this.search(text.trim()), 300);
  }

  private async search(text: string): Promise<void> {
    this.searching.set(true);
    try {
      const country = this.country();
      const results = await this.places.autocomplete({
        input: text,
        sessionToken: this.session,
        ...(country ? { country } : {}),
        near: this.near(),
      });
      // Ignore a late reply to an older search
      if (text === this.query().trim()) this.results.set(results);
    } catch (err) {
      this.error.set(apiErrorMessage(err));
    } finally {
      this.searching.set(false);
    }
  }

  protected async pick(suggestion: PlaceSuggestion): Promise<void> {
    this.error.set(null);
    try {
      const place = await this.places.details(suggestion.placeId, this.session);
      this.session = newSession(); // any next search is a new session
      this.picked.emit({ suggestion, place });
    } catch (err) {
      this.error.set(apiErrorMessage(err));
    }
  }
}
