import { BadRequestException } from '@nestjs/common';

export const MAX_ATTACHMENT_BYTES = 3 * 1024 * 1024;
export const MAX_ATTACHMENTS_PER_TASK = 5;
export const MAX_ATTACHMENT_BASE64_LENGTH =
  Math.ceil(MAX_ATTACHMENT_BYTES / 3) * 4;

type FileType = { extensions: string[]; matches: (head: Buffer) => boolean };

const startsWith =
  (...bytes: number[]) =>
  (head: Buffer) =>
    head.subarray(0, bytes.length).equals(Buffer.from(bytes));
// Legacy Office files are OLE containers, the current ones are zip archives.
const ole = startsWith(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1);
const zip = startsWith(0x50, 0x4b, 0x03, 0x04);

const TYPES: Record<string, FileType> = {
  'image/jpeg': {
    extensions: ['jpg', 'jpeg'],
    matches: startsWith(0xff, 0xd8, 0xff),
  },
  'image/png': {
    extensions: ['png'],
    matches: startsWith(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a),
  },
  'image/webp': {
    extensions: ['webp'],
    matches: (head) =>
      head.toString('latin1', 0, 4) === 'RIFF' &&
      head.toString('latin1', 8, 12) === 'WEBP',
  },
  'application/pdf': {
    extensions: ['pdf'],
    matches: startsWith(0x25, 0x50, 0x44, 0x46, 0x2d),
  },
  'application/msword': { extensions: ['doc'], matches: ole },
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': {
    extensions: ['docx'],
    matches: zip,
  },
  'application/vnd.ms-excel': { extensions: ['xls'], matches: ole },
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': {
    extensions: ['xlsx'],
    matches: zip,
  },
};

export function parseAttachment(fileName: string, dataUrl: string) {
  const prefix = /^data:([^;,]+);base64,/.exec(dataUrl);
  const data = prefix ? dataUrl.slice(prefix[0].length) : '';
  if (
    !prefix ||
    !data ||
    data.length % 4 !== 0 ||
    !/^[A-Za-z0-9+/]*={0,2}$/.test(data)
  ) {
    throw new BadRequestException('File data must be a base64 data URL');
  }

  const mimeType = prefix[1];
  const type = Object.hasOwn(TYPES, mimeType) ? TYPES[mimeType] : undefined;
  const extension = /\.([^.]+)$/.exec(fileName)?.[1].toLowerCase();
  if (!type || !extension || !type.extensions.includes(extension)) {
    throw new BadRequestException(
      'Only JPG, PNG, WEBP, PDF, DOC, DOCX, XLS and XLSX files are allowed',
    );
  }

  const size = Buffer.byteLength(data, 'base64');
  if (size > MAX_ATTACHMENT_BYTES)
    throw new BadRequestException('File is larger than 3 MB');
  if (!type.matches(Buffer.from(data.slice(0, 16), 'base64'))) {
    throw new BadRequestException('File content does not match its type');
  }
  return { mime_type: mimeType, size, data };
}
