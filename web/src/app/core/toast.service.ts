import { Injectable, signal } from '@angular/core';

export interface ToastAction {
  label: string;
  run: () => void;
}

export interface Toast {
  text: string;
  action: ToastAction | null;
}

/** One short message at a time at the bottom of the screen, optionally with a button (e.g. Undo). */
@Injectable({ providedIn: 'root' })
export class ToastService {
  readonly current = signal<Toast | null>(null);
  /** Just the text, for tests and simple checks. */
  readonly message = () => this.current()?.text ?? null;
  private timer: ReturnType<typeof setTimeout> | undefined;

  show(text: string, ms = 3500, action: ToastAction | null = null): void {
    this.current.set({ text, action });
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.current.set(null), ms);
  }

  /** Runs the toast's button and hides it. */
  act(): void {
    const action = this.current()?.action;
    this.dismiss();
    action?.run();
  }

  dismiss(): void {
    clearTimeout(this.timer);
    this.current.set(null);
  }
}
