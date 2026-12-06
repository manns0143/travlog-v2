import { TestBed } from '@angular/core/testing';
import { InstallService } from './install.service';

describe('InstallService', () => {
  beforeEach(() => {
    localStorage.clear();
    // jsdom has no matchMedia
    window.matchMedia = vi.fn(() => ({ matches: false }) as MediaQueryList);
  });

  it('uses the browser’s own install prompt when it offers one', async () => {
    const install = TestBed.inject(InstallService);
    const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt: vi.fn(async () => {}),
      userChoice: Promise.resolve({ outcome: 'accepted' as const }),
    });
    window.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true); // our banner, not Chrome's mini-bar
    expect(install.canPrompt()).toBe(true);
    expect(install.show()).toBe(true);

    expect(await install.prompt()).toBe(true);
    expect(event.prompt).toHaveBeenCalled();
    expect(install.installed()).toBe(true);
    expect(install.show()).toBe(false);
  });

  it('stays hidden for good once dismissed', () => {
    const install = TestBed.inject(InstallService);
    install.dismiss();
    expect(install.show()).toBe(false);
    expect(localStorage.getItem('travlog.noInstall')).toBe('1');
  });
});
