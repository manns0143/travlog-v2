import { Component, OnDestroy, computed, inject, signal } from '@angular/core';
import { OfflineService, timeAgo } from '../../core/offline/offline.service';

/** "Offline · saved 2 h ago" at the top while anything shown is a saved copy. */
@Component({
  selector: 'tl-offline-banner',
  template: `
    @if (offline.showing()) {
      <div class="pill" role="status">
        <span class="dot" aria-hidden="true"></span>
        {{ text() }}
      </div>
    }
  `,
  styles: `
    .pill {
      position: fixed;
      top: calc(env(safe-area-inset-top) + 8px);
      left: 50%;
      z-index: 900;
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 5px 12px;
      border-radius: 14px;
      background: rgba(28, 28, 30, 0.86);
      color: #fff;
      font-size: 13px;
      white-space: nowrap;
      transform: translateX(-50%);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      pointer-events: none;
    }

    .dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: #ff9f0a;
    }

    @media print {
      .pill {
        display: none;
      }
    }
  `,
})
export class OfflineBanner implements OnDestroy {
  protected readonly offline = inject(OfflineService);
  private readonly now = signal(Date.now());
  private readonly timer = setInterval(() => this.now.set(Date.now()), 60_000);

  protected readonly text = computed(() => {
    const at = this.offline.savedAt();
    const when = at ? ` · saved ${timeAgo(at, this.now())}` : '';
    return this.offline.online() ? `Can’t reach Travlog${when}` : `Offline${when}`;
  });

  ngOnDestroy(): void {
    clearInterval(this.timer);
  }
}
