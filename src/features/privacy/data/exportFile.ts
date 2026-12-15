import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

export type DeliverResult = 'shared' | 'unavailable';
export type ExportMime = 'application/json' | 'text/csv';

const UTI: Record<ExportMime, string> = {
  'application/json': 'public.json',
  'text/csv': 'public.comma-separated-values-text',
};

/**
 * Native: writes the export to the app's cache folder and opens the system
 * share sheet (save to Files, AirDrop, email…). The temporary copy is removed
 * afterwards so health data does not linger in the cache.
 */
export async function deliverExportFile(fileName: string, contents: string, dialogTitle: string, mimeType: ExportMime): Promise<DeliverResult> {
  if (!(await Sharing.isAvailableAsync())) return 'unavailable';
  const file = new File(Paths.cache, fileName);
  file.create({ overwrite: true });
  try {
    await file.write(contents);
    await Sharing.shareAsync(file.uri, { mimeType, UTI: UTI[mimeType], dialogTitle });
    return 'shared';
  } finally {
    try {
      file.delete();
    } catch {
      // Cache is cleared by the OS anyway; never fail the export for this.
    }
  }
}
