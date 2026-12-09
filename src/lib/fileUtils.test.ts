// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { readFilesAsAttachments } from './fileUtils';

describe('fileUtils', () => {
  it('reads valid files as base64 attachments and rejects oversized files', async () => {
    const smallFile = new File(['hello jansetu'], 'note.txt', { type: 'text/plain' });
    const hugeBuffer = new Uint8Array(6 * 1024 * 1024);
    const hugeFile = new File([hugeBuffer], 'huge.pdf', { type: 'application/pdf' });

    const { attachments, errors } = await readFilesAsAttachments([smallFile, hugeFile], {
      maxFiles: 5,
    });

    expect(attachments).toHaveLength(1);
    expect(attachments[0].fileName).toBe('note.txt');
    expect(attachments[0].mimeType).toBe('text/plain');
    expect(attachments[0].base64Data).toBe(Buffer.from('hello jansetu').toString('base64'));
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('huge.pdf');
  });

  it('caps uploaded file list to maxFiles', async () => {
    const files = Array.from({ length: 7 }, (_, i) =>
      new File([`file-${i}`], `doc-${i}.txt`, { type: 'text/plain' }),
    );
    const { attachments, errors } = await readFilesAsAttachments(files, { maxFiles: 3 });

    expect(errors).toHaveLength(0);
    expect(attachments).toHaveLength(3);
    expect(attachments.map((f) => f.fileName)).toEqual(['doc-0.txt', 'doc-1.txt', 'doc-2.txt']);
  });
});
