import { TestBed } from '@angular/core/testing';
import { baseTrip } from '../../../testing/fixtures';
import { TripForm, type TripFormValue } from './trip-form';

function create(inputs: Record<string, unknown> = {}) {
  TestBed.configureTestingModule({ imports: [TripForm] });
  const fixture = TestBed.createComponent(TripForm);
  for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);

  const emitted: TripFormValue[] = [];
  fixture.componentInstance.save.subscribe((value) => emitted.push(value));
  return { fixture, el: fixture.nativeElement as HTMLElement, emitted };
}

function choose(select: HTMLSelectElement, value: string): void {
  select.value = value;
  select.dispatchEvent(new Event('change'));
}

function type(input: HTMLInputElement, value: string): void {
  input.value = value;
  input.dispatchEvent(new Event('input'));
}

const submitButton = (el: HTMLElement) => el.querySelector<HTMLButtonElement>('.button-primary')!;
const destinationSelect = (el: HTMLElement) => el.querySelectorAll('select')[0]!;
const dateInputs = (el: HTMLElement) => el.querySelectorAll<HTMLInputElement>('input[type=date]');

describe('TripForm', () => {
  it('needs a destination, then submits with sensible defaults', async () => {
    const { fixture, el, emitted } = create({ defaultOrigin: 'IN' });
    await fixture.whenStable();
    expect(submitButton(el).disabled).toBe(true);

    choose(destinationSelect(el), 'VN');
    await fixture.whenStable();
    expect(submitButton(el).disabled).toBe(false);

    submitButton(el).click();
    expect(emitted).toEqual([
      { destination: 'VN', origin: 'IN', name: undefined, startDate: null, endDate: null },
    ]);
  });

  it('suggests "Trip to <country>" as the name', async () => {
    const { fixture, el } = create({ defaultOrigin: 'IN' });
    await fixture.whenStable();
    choose(destinationSelect(el), 'VN');
    await fixture.whenStable();
    expect(el.querySelector<HTMLInputElement>('input.full')!.placeholder).toBe('Trip to Vietnam');
  });

  it('checks the dates before allowing a save', async () => {
    const { fixture, el, emitted } = create({ defaultOrigin: 'IN' });
    await fixture.whenStable();
    choose(destinationSelect(el), 'VN');
    el.querySelector<HTMLInputElement>('input.switch')!.click(); // "I know the dates"
    await fixture.whenStable();

    const [start, end] = dateInputs(el);
    type(start!, '2026-11-13');
    type(end!, '2026-11-07');
    await fixture.whenStable();
    expect(el.textContent).toContain('The end date is before the start date');
    expect(submitButton(el).disabled).toBe(true);

    type(end!, '2026-11-20');
    await fixture.whenStable();
    submitButton(el).click();
    expect(emitted[0]).toMatchObject({ startDate: '2026-11-13', endDate: '2026-11-20' });
  });

  it('starts from the trip when editing', async () => {
    const { fixture, el, emitted } = create({ initial: baseTrip, submitLabel: 'Save' });
    await fixture.whenStable();

    expect(el.querySelector<HTMLInputElement>('input.full')!.value).toBe('Vietnam 2026');
    expect(el.querySelector<HTMLInputElement>('input.switch')!.checked).toBe(true);
    expect(submitButton(el).textContent).toContain('Save');

    submitButton(el).click();
    expect(emitted[0]).toEqual({
      destination: 'VN',
      origin: 'IN',
      name: 'Vietnam 2026',
      startDate: '2026-11-07',
      endDate: '2026-11-13',
    });
  });
});
