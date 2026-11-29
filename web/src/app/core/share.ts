export type ShareResult = 'shared' | 'copied' | 'cancelled' | 'failed';

/** Opens the phone's share sheet; falls back to copying the link. Call straight from a tap. */
export async function shareLink(data: {
  title: string;
  text: string;
  url: string;
}): Promise<ShareResult> {
  if (navigator.share) {
    try {
      await navigator.share(data);
      return 'shared';
    } catch (err) {
      if ((err as DOMException).name === 'AbortError') return 'cancelled'; // they closed the sheet
    }
  }
  try {
    await navigator.clipboard.writeText(data.url);
    return 'copied';
  } catch {
    return 'failed';
  }
}
