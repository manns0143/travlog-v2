import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import type { UpdateMeRequest } from '@travlog/shared';
import { AuthService } from '../../core/auth/auth.service';
import { MeService } from '../../core/me.service';
import { baseMe } from '../../../testing/fixtures';
import { ProfilePage } from './profile';

function create() {
  const update = vi.fn(async (patch: UpdateMeRequest) => ({ ...baseMe, ...patch }));
  const clear = vi.fn();
  const signOut = vi.fn(async () => {});
  TestBed.configureTestingModule({
    imports: [ProfilePage],
    providers: [
      provideRouter([]),
      { provide: MeService, useValue: { me: signal(baseMe), update, clear } },
      { provide: AuthService, useValue: { signOut } },
    ],
  });
  const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
  const fixture = TestBed.createComponent(ProfilePage);
  return { fixture, update, clear, signOut, navigate, el: fixture.nativeElement as HTMLElement };
}

describe('ProfilePage', () => {
  it('shows Save only after a change, and saves trimmed values', async () => {
    const { fixture, el, update } = create();
    await fixture.whenStable();
    expect(el.querySelector('.button-primary')).toBeNull();

    const input = el.querySelector('input')!;
    input.value = '  Mann Shah  ';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    const save = el.querySelector<HTMLButtonElement>('.button-primary');
    expect(save).not.toBeNull();
    save!.click();

    await vi.waitFor(() =>
      expect(update).toHaveBeenCalledWith({ name: 'Mann Shah', homeCountry: 'IN' }),
    );
  });

  it('signs out, forgets the profile and returns to Welcome', async () => {
    const { fixture, el, signOut, clear, navigate } = create();
    await fixture.whenStable();

    el.querySelector<HTMLButtonElement>('button.row-button.danger')!.click();

    await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith('/welcome'));
    expect(signOut).toHaveBeenCalled();
    expect(clear).toHaveBeenCalled();
  });
});
