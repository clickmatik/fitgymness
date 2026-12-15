export type DeliverResult = 'shared' | 'unavailable';

/** Web: downloads the export as a file through the browser. */
export async function deliverExportFile(fileName: string, contents: string, _dialogTitle: string): Promise<DeliverResult> {
  if (typeof document === 'undefined') return 'unavailable';
  const url = URL.createObjectURL(new Blob([contents], { type: 'application/json' }));
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    // Give the browser a moment to start the download before revoking.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return 'shared';
}
