export type ShareResult = 'shared' | 'copied' | 'cancelled' | 'failed';

/** True when this device has a share sheet (phones, and some desktop browsers). */
export function canShare(): boolean {
  return typeof navigator.share === 'function';
}

/** Copies exactly this text, nothing more. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** Opens the share sheet with the full message; falls back to copying just the link. Call straight from a tap. */
export async function shareLink(data: {
  title: string;
  text: string;
  url: string;
}): Promise<ShareResult> {
  if (canShare()) {
    try {
      await navigator.share(data);
      return 'shared';
    } catch (err) {
      if ((err as DOMException).name === 'AbortError') return 'cancelled'; // they closed the sheet
    }
  }
  return (await copyText(data.url)) ? 'copied' : 'failed';
}
