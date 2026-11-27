import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';

@Component({
  selector: 'tl-welcome',
  templateUrl: './welcome.html',
  styleUrl: './welcome.scss',
})
export class WelcomePage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async signIn(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.auth.signInWithGoogle();
      await this.router.navigateByUrl('/');
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        // they closed the Google window: not an error
      } else if (code === 'auth/popup-blocked') {
        this.error.set(
          'Your browser blocked the sign-in window. Allow pop-ups for this site and try again.',
        );
      } else {
        this.error.set('Sign-in didn’t work. Please try again.');
      }
    } finally {
      this.busy.set(false);
    }
  }
}
