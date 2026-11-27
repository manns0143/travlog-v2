import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import type { CountryCode } from '@travlog/shared';
import { COUNTRY_OPTIONS, guessCountryFromBrowser } from '../../core/countries';
import { targetValue } from '../../core/dom';
import { MeService } from '../../core/me.service';

@Component({
  selector: 'tl-setup',
  templateUrl: './setup.html',
  styleUrl: './setup.scss',
})
export class SetupPage {
  private readonly meService = inject(MeService);
  private readonly router = inject(Router);

  protected readonly me = this.meService.me;
  protected readonly countries = COUNTRY_OPTIONS;
  protected readonly country = signal<string>(guessCountryFromBrowser() ?? '');
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly targetValue = targetValue;

  protected async save(): Promise<void> {
    if (!this.country() || this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.meService.update({ homeCountry: this.country() as CountryCode });
      await this.router.navigateByUrl('/');
    } catch {
      this.error.set('Couldn’t save. Check your connection and try again.');
    } finally {
      this.saving.set(false);
    }
  }
}
