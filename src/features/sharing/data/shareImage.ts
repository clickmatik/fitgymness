import { File } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { RefObject } from 'react';
import type { ViewInstance } from 'react-native';
import { captureRef } from 'react-native-view-shot';

export type ShareResult = 'shared' | 'unavailable';

/**
 * Native: draws the card into a PNG in the cache folder and opens the system share sheet
 * (Instagram, WhatsApp, save image…). Nothing is uploaded by the app; the user chooses where it goes.
 * The temporary image is removed afterwards.
 */
export async function shareViewAsImage(ref: RefObject<ViewInstance | null>, _fileName: string, dialogTitle: string): Promise<ShareResult> {
  if (!ref.current || !(await Sharing.isAvailableAsync())) return 'unavailable';
  const uri = await captureRef(ref.current as unknown as Parameters<typeof captureRef>[0], { format: 'png', quality: 1, result: 'tmpfile' });
  try {
    await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle });
    return 'shared';
  } finally {
    try {
      new File(uri).delete();
    } catch {
      // The OS clears the cache anyway; never fail the share for this.
    }
  }
}
