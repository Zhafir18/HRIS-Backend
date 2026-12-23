import { BadRequestException } from '@nestjs/common';
import { MAX_ATTACHMENT_BYTES, parseAttachment } from './attachment-file';

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const OLE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
const ZIP = [0x50, 0x4b, 0x03, 0x04];
const DOCX =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const XLSX =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const bytes = (head: number[], size = 32) => {
  const buffer = Buffer.alloc(size);
  Buffer.from(head).copy(buffer);
  return buffer;
};
const url = (mime: string, buffer: Buffer) =>
  `data:${mime};base64,${buffer.toString('base64')}`;
const text = (value: string) => [...Buffer.from(value)];

describe('parseAttachment', () => {
  it.each([
    ['a.jpg', 'image/jpeg', [0xff, 0xd8, 0xff]],
    ['a.JPEG', 'image/jpeg', [0xff, 0xd8, 0xff]],
    ['a.png', 'image/png', PNG],
    ['a.webp', 'image/webp', text('RIFF1234WEBP')],
    ['a.pdf', 'application/pdf', text('%PDF-1.7')],
    ['a.doc', 'application/msword', OLE],
    ['a.docx', DOCX, ZIP],
    ['a.xls', 'application/vnd.ms-excel', OLE],
    ['a.xlsx', XLSX, ZIP],
  ])('accepts %s', (name, mime, head) => {
    const buffer = bytes(head);
    expect(parseAttachment(name, url(mime, buffer))).toEqual({
      mime_type: mime,
      size: 32,
      data: buffer.toString('base64'),
    });
  });

  it.each([
    ['another type', 'a.gif', url('image/gif', bytes(text('GIF89a')))],
    ['an SVG', 'a.svg', url('image/svg+xml', bytes(text('<svg>')))],
    ['a wrong extension', 'a.exe', url('image/png', bytes(PNG))],
    ['no extension', 'png', url('image/png', bytes(PNG))],
    [
      'content that is not the declared type',
      'a.png',
      url('image/png', bytes(text('<html>'))),
    ],
    [
      'a RIFF file that is not WEBP',
      'a.webp',
      url('image/webp', bytes(text('RIFF1234WAVE'))),
    ],
    ['a non data URL', 'a.png', bytes(PNG).toString('base64')],
    ['invalid base64', 'a.png', `${url('image/png', bytes(PNG, 30))}!!`],
    ['truncated base64', 'a.png', url('image/png', bytes(PNG)).slice(0, -1)],
    ['an empty file', 'a.png', 'data:image/png;base64,'],
  ])('rejects %s', (_, name, data) => {
    expect(() => parseAttachment(name, data)).toThrow(BadRequestException);
  });

  it('allows exactly 3 MB and rejects one byte more', () => {
    expect(MAX_ATTACHMENT_BYTES).toBe(3 * 1024 * 1024);
    const exact = url('image/png', bytes(PNG, MAX_ATTACHMENT_BYTES));
    expect(parseAttachment('a.png', exact).size).toBe(MAX_ATTACHMENT_BYTES);
    const over = url('image/png', bytes(PNG, MAX_ATTACHMENT_BYTES + 1));
    expect(() => parseAttachment('a.png', over)).toThrow('larger than 3 MB');
  });
});
