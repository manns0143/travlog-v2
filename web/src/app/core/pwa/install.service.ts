import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';

/** Chrome/Android's "install this app" event (not in TypeScript's built-in types). */
interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export type Platform = 'ios' | 'android' | 'other';

const DISMISSED_KEY = 'travlog.noInstall';

function detectPlatform(ua: string): Platform {
  if (/iPhone|iPad|iPod/.test(ua)) return 'ios';
  if (/Android/.test(ua)) return 'android';
  return 'other';
}

function runningAsApp(): boolean {
  return (
    matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/** Offers "add to home screen" (as v1): a real prompt where the browser has one, steps elsewhere. */
@Injectable({ providedIn: 'root' })
export class InstallService {
  readonly platform = detectPlatform(navigator.userAgent);
  readonly installed = signal(runningAsApp());
  readonly dismissed = signal(localStorage.getItem(DISMISSED_KEY) === '1');
  /** The browser offered its own install prompt. */
  readonly canPrompt = signal(false);

  /** Show the banner: not installed, not dismissed, and there's a way to install. */
  readonly show = computed(
    () => !this.installed() && !this.dismissed() && (this.canPrompt() || this.platform !== 'other'),
  );

  private promptEvent: InstallPromptEvent | null = null;

  constructor() {
    const onPrompt = (event: Event) => {
      event.preventDefault(); // we show our own banner instead of Chrome's mini-bar
      this.promptEvent = event as InstallPromptEvent;
      this.canPrompt.set(true);
    };
    const onInstalled = () => {
      this.promptEvent = null;
      this.canPrompt.set(false);
      this.installed.set(true);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    inject(DestroyRef).onDestroy(() => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    });
  }

  /** Opens the browser's own prompt. false = there isn't one (show the steps instead). */
  async prompt(): Promise<boolean> {
    const event = this.promptEvent;
    if (!event) return false;
    this.promptEvent = null;
    this.canPrompt.set(false);
    await event.prompt();
    const { outcome } = await event.userChoice;
    if (outcome === 'accepted') this.installed.set(true);
    return true;
  }

  dismiss(): void {
    localStorage.setItem(DISMISSED_KEY, '1');
    this.dismissed.set(true);
  }
}
