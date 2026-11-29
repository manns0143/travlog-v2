import { COUNTRY_OPTIONS, flagEmoji, guessCountryFromBrowser } from './countries';

function setBrowserLanguages(languages: string[]): void {
  Object.defineProperty(navigator, 'languages', { value: languages, configurable: true });
}

describe('countries', () => {
  afterEach(() => {
    // remove our override so the browser's own value shows through again
    delete (navigator as unknown as Record<string, unknown>)['languages'];
  });

  it('turns a country code into its flag', () => {
    expect(flagEmoji('IN')).toBe('🇮🇳');
    expect(flagEmoji('vn')).toBe('🇻🇳');
  });

  it('lists all 249 countries, sorted by name', () => {
    expect(COUNTRY_OPTIONS).toHaveLength(249);
    expect(COUNTRY_OPTIONS.find((c) => c.code === 'IN')?.name).toBe('India');
    const names = COUNTRY_OPTIONS.map((c) => c.name);
    expect([...names].sort((a, b) => a.localeCompare(b))).toEqual(names);
  });

  it('guesses the country from the browser language, if it has one', () => {
    setBrowserLanguages(['fr', 'en-IN']);
    expect(guessCountryFromBrowser()).toBe('IN');

    setBrowserLanguages(['en']);
    expect(guessCountryFromBrowser()).toBeNull();
  });
});
