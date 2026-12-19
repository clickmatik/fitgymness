/**
 * Web (preview only): the image is kept as a data URI in this browser's storage.
 * Real phones use the app's documents folder (photoStorage.ts).
 */
const key = (fileName: string) => `fitgymness.photo.${fileName}`;

export async function storePhoto(sourceUri: string, id: string): Promise<string> {
  const blob = await (await fetch(sourceUri)).blob();
  const dataUri = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
  const name = `${id}.jpg`;
  localStorage.setItem(key(name), dataUri);
  return name;
}

export function photoUri(fileName: string): string | null {
  return localStorage.getItem(key(fileName));
}

export function deletePhotoFile(fileName: string): void {
  localStorage.removeItem(key(fileName));
}
