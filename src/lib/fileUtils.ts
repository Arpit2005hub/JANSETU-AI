import { UploadedAttachment } from '../types/assistant';

export const CLIENT_MAX_FILE_BYTES = 5 * 1024 * 1024;

export async function readFilesAsAttachments(
  fileList: FileList | File[],
  options: { maxFiles?: number; maxBytes?: number } = {},
): Promise<{ attachments: UploadedAttachment[]; errors: string[] }> {
  const { maxFiles = 5, maxBytes = CLIENT_MAX_FILE_BYTES } = options;
  const attachments: UploadedAttachment[] = [];
  const errors: string[] = [];

  for (const file of Array.from(fileList).slice(0, maxFiles)) {
    if (file.size > maxBytes) {
      errors.push(`"${file.name}" exceeds the ${Math.round(maxBytes / (1024 * 1024))} MB file limit.`);
      continue;
    }
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ''));
        reader.onerror = () => reject(new Error(`Unable to read "${file.name}".`));
        reader.readAsDataURL(file);
      });
      const base64Data = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
      attachments.push({
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        base64Data,
        sizeBytes: file.size,
      });
    } catch (err) {
      errors.push(err instanceof Error ? err.message : `Failed reading "${file.name}".`);
    }
  }

  return { attachments, errors };
}

export function downloadBlobFile(
  content: string,
  mimeType: string,
  filename: string,
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}
