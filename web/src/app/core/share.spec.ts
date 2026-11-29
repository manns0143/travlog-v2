import { shareLink } from './share';

const data = { title: 'Join', text: 'Join my trip', url: 'https://example.com/join#abc' };

function stub(name: 'share' | 'clipboard', value: unknown): void {
  Object.defineProperty(navigator, name, { value, configurable: true });
}

describe('shareLink', () => {
  afterEach(() => {
    Reflect.deleteProperty(navigator, 'share');
    Reflect.deleteProperty(navigator, 'clipboard');
  });

  it('opens the share sheet when the device has one', async () => {
    const share = vi.fn(async () => {});
    stub('share', share);
    expect(await shareLink(data)).toBe('shared');
    expect(share).toHaveBeenCalledWith(data);
  });

  it('treats closing the share sheet as "cancelled", not an error', async () => {
    const writeText = vi.fn(async () => {});
    stub(
      'share',
      vi.fn(async () => Promise.reject(new DOMException('closed', 'AbortError'))),
    );
    stub('clipboard', { writeText });
    expect(await shareLink(data)).toBe('cancelled');
    expect(writeText).not.toHaveBeenCalled();
  });

  it('copies the link when there is no share sheet', async () => {
    const writeText = vi.fn(async () => {});
    stub('share', undefined);
    stub('clipboard', { writeText });
    expect(await shareLink(data)).toBe('copied');
    expect(writeText).toHaveBeenCalledWith(data.url);
  });

  it('reports failure when neither sharing nor copying works', async () => {
    stub(
      'share',
      vi.fn(async () => Promise.reject(new DOMException('no', 'NotAllowedError'))),
    );
    stub('clipboard', { writeText: vi.fn(async () => Promise.reject(new Error('denied'))) });
    expect(await shareLink(data)).toBe('failed');
  });
});
