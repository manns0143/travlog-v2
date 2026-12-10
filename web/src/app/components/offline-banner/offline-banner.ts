import { Component, OnDestroy, computed, inject, signal } from '@angular/core';
import { OfflineService, timeAgo } from '../../core/offline/offline.service';
import { OutboxService } from '../../core/offline/outbox.service';

/** "Offline · saved 2 h ago · 3 changes waiting" at the top. */
@Component({
  selector: 'tl-offline-banner',
  template: `
    @if (visible()) {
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
  private readonly outbox = inject(OutboxService);
  private readonly now = signal(Date.now());
  private readonly timer = setInterval(() => this.now.set(Date.now()), 60_000);

  protected readonly visible = computed(() => this.offline.showing() || this.outbox.count() > 0);

  protected readonly text = computed(() => {
    const at = this.offline.savedAt();
    const waiting = this.outbox.count();
    const parts = [
      !this.offline.online() ? 'Offline' : at ? 'Can’t reach Travlog' : 'Sending changes',
    ];
    if (at) parts.push(`saved ${timeAgo(at, this.now())}`);
    if (waiting) parts.push(`${waiting} change${waiting === 1 ? '' : 's'} waiting`);
    return parts.join(' · ');
  });

  ngOnDestroy(): void {
    clearInterval(this.timer);
  }
}
