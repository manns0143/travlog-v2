import { TestBed } from '@angular/core/testing';
import { SwUpdate, type VersionEvent } from '@angular/service-worker';
import { Subject } from 'rxjs';
import { ToastService } from '../toast.service';
import { AppUpdateService } from './app-update.service';

describe('AppUpdateService', () => {
  it('offers a reload when a new version is ready', () => {
    const versionUpdates = new Subject<VersionEvent>();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: SwUpdate,
          useValue: {
            isEnabled: true,
            versionUpdates,
            unrecoverable: new Subject(),
            checkForUpdate: async () => false,
          },
        },
      ],
    });
    TestBed.inject(AppUpdateService).start();

    versionUpdates.next({ type: 'VERSION_DETECTED', version: { hash: 'b' } });
    expect(TestBed.inject(ToastService).message()).toBeNull(); // still downloading

    versionUpdates.next({
      type: 'VERSION_READY',
      currentVersion: { hash: 'a' },
      latestVersion: { hash: 'b' },
    });
    const toast = TestBed.inject(ToastService).current();
    expect(toast?.text).toContain('new version');
    expect(toast?.action?.label).toBe('Reload');
  });
});
