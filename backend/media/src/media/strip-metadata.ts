/**
 * Removes privacy-sensitive metadata (EXIF GPS location, camera serials,
 * timestamps, XMP/IPTC, comments) from uploaded images before they are stored
 * in the public bucket. Phone photos carry the exact GPS position where they
 * were taken, which for a profile photo is usually the user's home.
 *
 * Pixel data is never re-encoded. For JPEG the EXIF orientation is kept (as a
 * minimal one-tag EXIF block) so photos still display the right way up.
 *
 * Unknown or malformed files are returned unchanged; MIME detection has
 * already rejected anything that is not JPEG, PNG or WebP.
 */
export function stripImageMetadata(buf: Buffer, mime: string): Buffer {
  try {
    switch (mime) {
      case 'image/jpeg':
        return stripJpeg(buf);
      case 'image/png':
        return stripPng(buf);
      case 'image/webp':
        return stripWebp(buf);
      default:
        return buf;
    }
  } catch {
    return buf;
  }
}

// ─── JPEG ────────────────────────────────────────────────────────────────────

/** APP0 (JFIF), APP2 (ICC profile) and APP14 (Adobe colour transform) are kept. */
const JPEG_KEEP_APP = new Set([0xe0, 0xe2, 0xee]);

function stripJpeg(buf: Buffer): Buffer {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) {
    return buf;
  }
  const out: Buffer[] = [buf.subarray(0, 2)];
  let orientation: number | null = null;
  let pos = 2;

  while (pos + 4 <= buf.length) {
    if (buf[pos] !== 0xff) {
      return buf; // not a marker: malformed, leave the file alone
    }
    const marker = buf[pos + 1]!;
    if (marker === 0xff) {
      pos += 1; // fill byte
      continue;
    }
    if (marker === 0xda || marker === 0xd9) {
      // Start of scan / end of image: the rest is entropy-coded data.
      break;
    }
    const len = buf.readUInt16BE(pos + 2);
    const end = pos + 2 + len;
    if (len < 2 || end > buf.length) {
      return buf;
    }
    const segment = buf.subarray(pos, end);
    const isApp = marker >= 0xe0 && marker <= 0xef;

    if (marker === 0xe1 && orientation === null) {
      orientation = readExifOrientation(buf.subarray(pos + 4, end));
    }
    if ((isApp && !JPEG_KEEP_APP.has(marker)) || marker === 0xfe) {
      // drop APPn metadata and COM comments
    } else {
      out.push(segment);
    }
    pos = end;
  }

  if (orientation !== null && orientation !== 1) {
    // Re-insert orientation right after SOI (and JFIF, if present).
    const insertAt = out.length > 1 && out[1]![1] === 0xe0 ? 2 : 1;
    out.splice(insertAt, 0, minimalExifOrientation(orientation));
  }
  out.push(buf.subarray(pos));
  return Buffer.concat(out);
}

/** Reads tag 0x0112 from IFD0 of an APP1 "Exif\0\0" payload. */
function readExifOrientation(payload: Buffer): number | null {
  if (payload.length < 14 || payload.toString('latin1', 0, 6) !== 'Exif\0\0') {
    return null;
  }
  const tiff = payload.subarray(6);
  const le = tiff.toString('latin1', 0, 2) === 'II';
  const u16 = (o: number) => (le ? tiff.readUInt16LE(o) : tiff.readUInt16BE(o));
  const u32 = (o: number) => (le ? tiff.readUInt32LE(o) : tiff.readUInt32BE(o));
  const ifd = u32(4);
  if (ifd + 2 > tiff.length) {
    return null;
  }
  const count = u16(ifd);
  for (let i = 0; i < count; i++) {
    const entry = ifd + 2 + i * 12;
    if (entry + 12 > tiff.length) {
      return null;
    }
    if (u16(entry) === 0x0112) {
      const value = u16(entry + 8);
      return value >= 1 && value <= 8 ? value : null;
    }
  }
  return null;
}

/** APP1 segment holding only an IFD0 with the Orientation tag. */
function minimalExifOrientation(orientation: number): Buffer {
  const tiff = Buffer.alloc(26);
  tiff.write('MM', 0, 'latin1');
  tiff.writeUInt16BE(42, 2);
  tiff.writeUInt32BE(8, 4); // IFD0 offset
  tiff.writeUInt16BE(1, 8); // one entry
  tiff.writeUInt16BE(0x0112, 10); // Orientation
  tiff.writeUInt16BE(3, 12); // SHORT
  tiff.writeUInt32BE(1, 14); // count
  tiff.writeUInt16BE(orientation, 18);
  tiff.writeUInt32BE(0, 22); // no next IFD
  const payload = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), tiff]);
  const header = Buffer.alloc(4);
  header.writeUInt16BE(0xffe1, 0);
  header.writeUInt16BE(payload.length + 2, 2);
  return Buffer.concat([header, payload]);
}

// ─── PNG ─────────────────────────────────────────────────────────────────────

const PNG_DROP = new Set(['eXIf', 'tEXt', 'zTXt', 'iTXt', 'tIME']);

function stripPng(buf: Buffer): Buffer {
  const sig = buf.subarray(0, 8);
  if (buf.length < 8 || sig.toString('hex') !== '89504e470d0a1a0a') {
    return buf;
  }
  const out: Buffer[] = [sig];
  let pos = 8;
  while (pos + 12 <= buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('latin1', pos + 4, pos + 8);
    const end = pos + 12 + len;
    if (end > buf.length) {
      return buf;
    }
    if (!PNG_DROP.has(type)) {
      out.push(buf.subarray(pos, end));
    }
    pos = end;
    if (type === 'IEND') {
      break;
    }
  }
  return Buffer.concat(out);
}

// ─── WebP ────────────────────────────────────────────────────────────────────

function stripWebp(buf: Buffer): Buffer {
  if (
    buf.length < 12 ||
    buf.toString('latin1', 0, 4) !== 'RIFF' ||
    buf.toString('latin1', 8, 12) !== 'WEBP'
  ) {
    return buf;
  }
  const chunks: Buffer[] = [];
  let pos = 12;
  while (pos + 8 <= buf.length) {
    const type = buf.toString('latin1', pos, pos + 4);
    const size = buf.readUInt32LE(pos + 4);
    const end = pos + 8 + size + (size % 2); // chunks are padded to even size
    if (end > buf.length + 1) {
      return buf;
    }
    let chunk = buf.subarray(pos, Math.min(end, buf.length));
    if (type === 'EXIF' || type === 'XMP ') {
      pos = end;
      continue;
    }
    if (type === 'VP8X' && size >= 1) {
      chunk = Buffer.from(chunk);
      chunk[8] = chunk[8]! & ~0x0c; // clear the EXIF (0x08) and XMP (0x04) flags
    }
    chunks.push(chunk);
    pos = end;
  }
  const body = Buffer.concat(chunks);
  const header = Buffer.alloc(12);
  header.write('RIFF', 0, 'latin1');
  header.writeUInt32LE(body.length + 4, 4);
  header.write('WEBP', 8, 'latin1');
  return Buffer.concat([header, body]);
}
