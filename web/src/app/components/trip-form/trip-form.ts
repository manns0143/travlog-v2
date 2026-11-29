import { Component, computed, input, linkedSignal, output } from '@angular/core';
import {
  MAX_TRIP_DAYS,
  countryName,
  isCountryCode,
  tripDayCount,
  type CountryCode,
  type IsoDate,
  type Trip,
} from '@travlog/shared';
import { COUNTRY_OPTIONS } from '../../core/countries';
import { targetValue } from '../../core/dom';

export interface TripFormValue {
  destination: CountryCode;
  origin: CountryCode;
  /** undefined = use the default ("Trip to Vietnam") / keep the current name */
  name: string | undefined;
  startDate: IsoDate | null;
  endDate: IsoDate | null;
}

@Component({
  selector: 'tl-trip-form',
  templateUrl: './trip-form.html',
  styleUrl: './trip-form.scss',
})
export class TripForm {
  /** The trip being edited, or null for a new trip. */
  readonly initial = input<Trip | null>(null);
  readonly defaultOrigin = input<CountryCode | null>(null);
  readonly submitLabel = input('Create trip');
  readonly busy = input(false);
  readonly save = output<TripFormValue>();

  protected readonly countries = COUNTRY_OPTIONS;
  protected readonly targetValue = targetValue;

  // Each field starts from the trip being edited (or the defaults) and stays editable
  protected readonly destination = linkedSignal<string>(() => this.initial()?.destination ?? '');
  protected readonly origin = linkedSignal<string>(
    () => this.initial()?.origin ?? this.defaultOrigin() ?? '',
  );
  protected readonly name = linkedSignal(() => this.initial()?.name ?? '');
  protected readonly hasDates = linkedSignal(() => !!this.initial()?.startDate);
  protected readonly startDate = linkedSignal(() => this.initial()?.startDate ?? '');
  protected readonly endDate = linkedSignal(() => this.initial()?.endDate ?? '');

  protected readonly namePlaceholder = computed(() => {
    const code = this.destination();
    return isCountryCode(code) ? `Trip to ${countryName(code)}` : 'Trip name';
  });

  /** The same rules the API checks, shown before saving. */
  protected readonly dateProblem = computed(() => {
    if (!this.hasDates()) return null;
    const start = this.startDate();
    const end = this.endDate();
    if (!start || !end) return 'Pick a start and an end date';
    const days = tripDayCount(start, end);
    if (days < 1) return 'The end date is before the start date';
    if (days > MAX_TRIP_DAYS) return `A trip can be at most ${MAX_TRIP_DAYS} days`;
    return null;
  });

  protected readonly valid = computed(
    () =>
      isCountryCode(this.destination()) &&
      isCountryCode(this.origin()) &&
      this.name().trim().length <= 80 &&
      this.dateProblem() === null,
  );

  protected checked(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
  }

  protected submit(): void {
    if (!this.valid() || this.busy()) return;
    const name = this.name().trim();
    this.save.emit({
      destination: this.destination() as CountryCode,
      origin: this.origin() as CountryCode,
      name: name || undefined,
      startDate: this.hasDates() ? this.startDate() : null,
      endDate: this.hasDates() ? this.endDate() : null,
    });
  }
}
