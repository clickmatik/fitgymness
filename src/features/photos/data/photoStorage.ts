import { Directory, File, Paths } from 'expo-file-system';

/**
 * Native: progress photos are copied into the app's own documents folder (never the camera roll,
 * never uploaded). They go with the phone's own backup like any app data.
 */
const dir = () => new Directory(Paths.document, 'progress-photos');

/** Copies a picked image into the app folder; returns the stored file name. */
export async function storePhoto(sourceUri: string, id: string): Promise<string> {
  const folder = dir();
  if (!folder.exists) folder.create({ idempotent: true, intermediates: true });
  const name = `${id}.jpg`;
  await new File(sourceUri).copy(new File(folder, name));
  return name;
}

/** A URI an <Image> can show, or null when the file is missing. */
export function photoUri(fileName: string): string | null {
  const file = new File(dir(), fileName);
  return file.exists ? file.uri : null;
}

export function deletePhotoFile(fileName: string): void {
  try {
    const file = new File(dir(), fileName);
    if (file.exists) file.delete();
  } catch {
    // A missing file is fine: the row is gone either way.
  }
}
