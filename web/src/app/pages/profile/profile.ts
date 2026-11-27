import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type { CountryCode } from '@travlog/shared';
import { AuthService } from '../../core/auth/auth.service';
import { COUNTRY_OPTIONS } from '../../core/countries';
import { targetValue } from '../../core/dom';
import { MeService } from '../../core/me.service';

@Component({
  selector: 'tl-profile',
  imports: [RouterLink],
  templateUrl: './profile.html',
  styleUrl: './profile.scss',
})
export class ProfilePage {
  private readonly meService = inject(MeService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly me = this.meService.me;
  protected readonly countries = COUNTRY_OPTIONS;
  protected readonly targetValue = targetValue;

  // Editable copies; the guard guarantees the profile is loaded before this page opens
  protected readonly name = signal(this.me()?.name ?? '');
  protected readonly homeCountry = signal<string>(this.me()?.homeCountry ?? '');

  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly initial = computed(() => this.me()?.name.charAt(0).toUpperCase() ?? '?');

  protected readonly valid = computed(() => {
    const name = this.name().trim();
    return name.length >= 1 && name.length <= 60 && this.homeCountry() !== '';
  });

  protected readonly changed = computed(() => {
    const me = this.me();
    return !!me && (this.name().trim() !== me.name || this.homeCountry() !== me.homeCountry);
  });

  protected async save(): Promise<void> {
    if (!this.valid() || !this.changed() || this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      const me = await this.meService.update({
        name: this.name().trim(),
        homeCountry: this.homeCountry() as CountryCode,
      });
      this.name.set(me.name);
    } catch {
      this.error.set('Couldn’t save. Check your connection and try again.');
    } finally {
      this.saving.set(false);
    }
  }

  protected async signOut(): Promise<void> {
    await this.auth.signOut();
    this.meService.clear();
    await this.router.navigateByUrl('/welcome');
  }
}
