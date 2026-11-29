/** Express types a URL parameter as string | string[] | undefined; routes always give a string. */
export function param(value: string | string[] | undefined): string {
  return typeof value === 'string' ? value : '';
}
