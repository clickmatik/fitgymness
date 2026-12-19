import type { RefObject } from 'react';
import type { ViewInstance } from 'react-native';
import { captureRef } from 'react-native-view-shot';

export type ShareResult = 'shared' | 'unavailable';

/** Web (preview only): draws the card into a PNG and uses the browser share sheet, or downloads it. */
export async function shareViewAsImage(ref: RefObject<ViewInstance | null>, fileName: string, dialogTitle: string): Promise<ShareResult> {
  if (!ref.current || typeof document === 'undefined') return 'unavailable';
  const dataUri = await captureRef(ref.current as unknown as Parameters<typeof captureRef>[0], { format: 'png', quality: 1, result: 'data-uri' });
  const blob = await (await fetch(dataUri)).blob();
  const file = new File([blob], fileName, { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: dialogTitle });
      return 'shared';
    } catch {
      // Cancelled or refused: fall back to a download.
    }
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return 'shared';
}
