import { Component, inject } from '@angular/core';
import { ToastService } from '../../core/toast.service';

@Component({
  selector: 'tl-toast',
  template: `
    @if (toast.message(); as text) {
      <div class="toast" role="status" aria-live="polite">{{ text }}</div>
    }
  `,
  styles: `
    .toast {
      position: fixed;
      left: 50%;
      bottom: calc(env(safe-area-inset-bottom) + 20px);
      z-index: 50;
      max-width: calc(100vw - 32px);
      padding: 10px 16px;
      border-radius: 20px;
      background: rgba(28, 28, 30, 0.88);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      color: #fff;
      font-size: 15px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      transform: translateX(-50%);
      animation: rise 0.25s ease-out;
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
