import { COUNTRY_CODES, countryName, isCountryCode, type CountryCode } from '@travlog/shared';

export interface CountryOption {
  code: CountryCode;
  name: string;
  flag: string;
}

/** "IN" -> 🇮🇳 (two regional-indicator letters). */
export function flagEmoji(code: string): string {
  return String.fromCodePoint(
    ...[...code.toUpperCase()].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65),
  );
}

/** Every country, sorted by name, with its flag. */
export const COUNTRY_OPTIONS: readonly CountryOption[] = COUNTRY_CODES.map((code) => ({
  code,
  name: countryName(code),
  flag: flagEmoji(code),
})).sort((a, b) => a.name.localeCompare(b.name));

/** Best guess from the browser's language settings, e.g. "en-IN" -> "IN". */
export function guessCountryFromBrowser(): CountryCode | null {
  const tags = navigator.languages?.length ? navigator.languages : [navigator.language];
  for (const tag of tags) {
    try {
      const region = new Intl.Locale(tag).region;
      if (region && isCountryCode(region)) return region;
    } catch {
      // ignore malformed language tags
    }
  }
  return null;
}
