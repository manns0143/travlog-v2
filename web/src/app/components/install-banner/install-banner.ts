import { Component, inject, signal } from '@angular/core';
import { InstallService } from '../../core/pwa/install.service';

/** "Add Travlog to your home screen", with the steps for phones that have no prompt (as v1). */
@Component({
  selector: 'tl-install-banner',
  templateUrl: './install-banner.html',
  styleUrl: './install-banner.scss',
})
export class InstallBanner {
  protected readonly install = inject(InstallService);
  protected readonly showSteps = signal(false);

  protected async onInstall(): Promise<void> {
    if (!(await this.install.prompt())) this.showSteps.set(true);
  }
}
