import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import type { UpdateMeRequest } from '@travlog/shared';
import { MeService } from '../../core/me.service';
import { baseMe } from '../../../testing/fixtures';
import { SetupPage } from './setup';

describe('SetupPage', () => {
  beforeEach(() => {
    // a language with no country, so nothing is pre-selected
    Object.defineProperty(navigator, 'languages', { value: ['en'], configurable: true });
  });

  afterEach(() => {
    delete (navigator as unknown as Record<string, unknown>)['languages'];
  });

  function create() {
    const update = vi.fn(async (patch: UpdateMeRequest) => ({ ...baseMe, ...patch }));
    TestBed.configureTestingModule({
      imports: [SetupPage],
      providers: [
        provideRouter([]),
        { provide: MeService, useValue: { me: signal({ ...baseMe, homeCountry: null }), update } },
      ],
    });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const fixture = TestBed.createComponent(SetupPage);
    return { fixture, update, navigate, el: fixture.nativeElement as HTMLElement };
  }

  it('keeps Continue disabled until a country is chosen', async () => {
    const { fixture, el } = create();
    await fixture.whenStable();
    const button = el.querySelector<HTMLButtonElement>('.button-primary')!;
    expect(button.disabled).toBe(true);
  });

  it('saves the chosen country and opens Trips', async () => {
    const { fixture, el, update, navigate } = create();
    await fixture.whenStable();

    const select = el.querySelector('select')!;
    select.value = 'JP';
    select.dispatchEvent(new Event('change'));
    await fixture.whenStable();

    el.querySelector<HTMLButtonElement>('.button-primary')!.click();

    await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith('/'));
    expect(update).toHaveBeenCalledWith({ homeCountry: 'JP' });
  });
});
