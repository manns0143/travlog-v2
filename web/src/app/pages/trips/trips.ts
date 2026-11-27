import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MeService } from '../../core/me.service';

@Component({
  selector: 'tl-trips',
  imports: [RouterLink],
  templateUrl: './trips.html',
  styleUrl: './trips.scss',
})
export class TripsPage {
  protected readonly me = inject(MeService).me;
  protected readonly initial = computed(() => this.me()?.name.charAt(0).toUpperCase() ?? '?');
}
