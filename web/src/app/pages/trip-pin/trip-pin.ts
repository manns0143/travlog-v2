import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { PIN_CATEGORIES, type Pin, type PinCategory, type Trip } from '@travlog/shared';
import { apiErrorMessage } from '../../core/api-error';
import { targetValue } from '../../core/dom';
import { PIN_STYLE } from '../../core/maps/pin-style';
import { MeService } from '../../core/me.service';
import { PinsService } from '../../core/pins.service';
import { ToastService } from '../../core/toast.service';
import { TripsService } from '../../core/trips.service';

@Component({
  selector: 'tl-trip-pin',
  imports: [RouterLink],
  templateUrl: './trip-pin.html',
  styleUrl: './trip-pin.scss',
})
export class TripPinPage implements OnInit {
  readonly id = input.required<string>();
  readonly pinId = input.required<string>();

  private readonly trips = inject(TripsService);
  private readonly pinsService = inject(PinsService);
  private readonly meService = inject(MeService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  protected readonly CATEGORIES = PIN_CATEGORIES;
  protected readonly PIN_STYLE = PIN_STYLE;
  protected readonly targetValue = targetValue;

  protected readonly trip = signal<Trip | null>(null);
  protected readonly pin = signal<Pin | null>(null);
  protected readonly loadError = signal<string | null>(null);
  protected readonly editing = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly name = signal('');
  protected readonly category = signal<PinCategory>('sight');
  protected readonly note = signal('');

  protected readonly style = computed(() => PIN_STYLE[this.pin()?.category ?? 'sight']);

  private readonly role = computed(() => this.trip()?.myRole ?? null);

  /** v1's rule: only the person who added it can edit (while they can still edit the trip). */
  protected readonly isMine = computed(() => {
    const role = this.role();
    return (
      this.pin()?.createdBy === this.meService.me()?.id && (role === 'owner' || role === 'editor')
    );
  });

  /** The owner may also delete any pin, to tidy up. */
  protected readonly canDelete = computed(() => this.isMine() || this.role() === 'owner');

  protected readonly addedBy = computed(() => {
    const pin = this.pin();
    if (!pin) return '';
    if (pin.createdBy === this.meService.me()?.id) return 'you';
    return this.trip()?.members.find((m) => m.userId === pin.createdBy)?.name ?? 'a former member';
  });

  /** Opens directions in Google Maps (the app on phones). */
  protected readonly navigateUrl = computed(() => {
    const pin = this.pin();
    if (!pin) return '';
    const { lat, lng } = pin.location;
    const place = pin.placeId ? `&destination_place_id=${encodeURIComponent(pin.placeId)}` : '';
    return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}${place}`;
  });

  async ngOnInit(): Promise<void> {
    try {
      const [trip, pins] = await Promise.all([
        this.trips.get(this.id()),
        this.pinsService.list(this.id()),
      ]);
      this.trip.set(trip);
      const pin = pins.find((p) => p.id === this.pinId()) ?? null;
      if (!pin) this.loadError.set('This pin was deleted.');
      this.pin.set(pin);
    } catch (err) {
      this.loadError.set(apiErrorMessage(err));
    }
  }

  protected startEdit(): void {
    const pin = this.pin();
    if (!pin) return;
    this.name.set(pin.name);
    this.category.set(pin.category);
    this.note.set(pin.note ?? '');
    this.error.set(null);
    this.editing.set(true);
  }

  protected async save(): Promise<void> {
    const name = this.name().trim();
    if (!name || name.length > 80 || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      const updated = await this.pinsService.update(this.id(), this.pinId(), {
        name,
        category: this.category(),
        note: this.note().trim() || null,
      });
      this.pin.set(updated);
      this.editing.set(false);
    } catch (err) {
      this.error.set(apiErrorMessage(err));
    } finally {
      this.busy.set(false);
    }
  }

  protected async remove(): Promise<void> {
    const pin = this.pin();
    if (!pin || !confirm(`Delete “${pin.name}”? It disappears from everyone’s map.`)) return;
    this.busy.set(true);
    try {
      await this.pinsService.remove(this.id(), pin.id);
      const tripId = this.id();
      await this.router.navigate(['/trips', tripId], { replaceUrl: true });
      this.toast.show('Pin deleted', 6000, {
        label: 'Undo',
        run: () => {
          this.pinsService.restore(tripId, pin.id).then(
            () => this.toast.show('Pin restored'),
            (err: unknown) => this.toast.show(apiErrorMessage(err)),
          );
        },
      });
    } catch (err) {
      this.error.set(apiErrorMessage(err));
      this.busy.set(false);
    }
  }
}
