/** The current value of the <input>/<select> that fired an event. */
export function targetValue(event: Event): string {
  return (event.target as HTMLInputElement | HTMLSelectElement).value;
}
