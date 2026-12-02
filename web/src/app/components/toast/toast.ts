import { Component, inject } from '@angular/core';
import { ToastService } from '../../core/toast.service';

@Component({
  selector: 'tl-toast',
  template: `
    @if (toast.current(); as t) {
      <div class="toast" role="status" aria-live="polite">
        <span class="text">{{ t.text }}</span>
        @if (t.action) {
          <button type="button" (click)="toast.act()">{{ t.action.label }}</button>
        }
      </div>
    }
  `,
  styles: `
    .toast {
      position: fixed;
      left: 50%;
      bottom: calc(env(safe-area-inset-bottom) + 20px);
      z-index: 50;
      display: flex;
      align-items: center;
      gap: 14px;
      max-width: calc(100vw - 32px);
      padding: 10px 16px;
      border-radius: 20px;
      background: rgba(28, 28, 30, 0.88);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      color: #fff;
      font-size: 15px;
      transform: translateX(-50%);
      animation: rise 0.25s ease-out;
    }

    .text {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    button {
      flex: none;
      padding: 0;
      border: 0;
      background: none;
      color: #0a84ff;
      font: inherit;
      font-weight: 600;
      cursor: pointer;
    }

    @keyframes rise {
      from {
        opacity: 0;
        transform: translate(-50%, 12px);
      }
    }
  `,
})
export class ToastHost {
  protected readonly toast = inject(ToastService);
}
