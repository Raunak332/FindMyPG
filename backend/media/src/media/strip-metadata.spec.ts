import { readFileSync } from 'fs';
import { join } from 'path';
import FileType from 'file-type';
import { stripImageMetadata } from './strip-metadata';

const fixture = (name: string) =>
  readFileSync(join(__dirname, '../../test/fixtures', name));

describe('stripImageMetadata', () => {
  it.each([
    ['gps.jpg', 'image/jpeg'],
    ['gps.png', 'image/png'],
    ['gps.webp', 'image/webp'],
  ])('removes EXIF from %s and keeps a valid image', async (file, mime) => {
    const original = fixture(file);
    expect(original.includes('SecretCam')).toBe(true);

    const cleaned = stripImageMetadata(original, mime);

    expect(cleaned.includes('SecretCam')).toBe(false);
    expect(cleaned.length).toBeLessThan(original.length);
    expect((await FileType.fromBuffer(cleaned))?.mime).toBe(mime);
  });

  it('drops JPEG comments but keeps the orientation tag', () => {
    const cleaned = stripImageMetadata(fixture('gps.jpg'), 'image/jpeg');
    expect(cleaned.includes('secret comment')).toBe(false);
    // Minimal big-endian EXIF: tag 0x0112, SHORT, count 1, value 6.
    expect(cleaned.includes(Buffer.from('01120003000000010006', 'hex'))).toBe(true);
  });

  it('returns unknown or malformed input unchanged', () => {
    const junk = Buffer.from('not an image');
    expect(stripImageMetadata(junk, 'image/jpeg')).toBe(junk);
    expect(stripImageMetadata(junk, 'application/pdf')).toBe(junk);
  });
});
