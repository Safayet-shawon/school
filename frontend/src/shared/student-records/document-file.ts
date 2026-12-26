import type { DocumentKind, DocumentType, DocumentUpload } from '@/api/types';

export const maxDocumentSize = 5 * 1024 * 1024;

/** The first bytes of each kind of file, because a name or a type can say anything. */
const beginnings: Record<DocumentType, readonly number[]> = {
  'application/pdf': [0x25, 0x50, 0x44, 0x46],
  'image/jpeg': [0xff, 0xd8, 0xff],
  'image/png': [0x89, 0x50, 0x4e, 0x47],
};
export const acceptedFiles = Object.keys(beginnings).join(',');

/** What is wrong with a chosen file, as one of the short codes the API uses. */
export async function fileProblem(file: File): Promise<string | null> {
  if (file.size === 0) return 'document_empty';
  const expected = beginnings[file.type as DocumentType];
  if (!expected) return 'document_type';
  if (file.size > maxDocumentSize) return 'document_size';
  const found = new Uint8Array(await file.slice(0, expected.length).arrayBuffer());
  return expected.every((byte, index) => found[index] === byte) ? null : 'document_type';
}

/** All that leaves this device in the demo: which paper it is, its type and its size. */
export const uploadOf = (kind: DocumentKind, file: File): DocumentUpload => ({
  kind,
  contentType: file.type as DocumentType,
  size: file.size,
});
