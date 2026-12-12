export interface ZipFileEntry {
  path: string;
  content: string | Uint8Array;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function writeUint16LE(view: DataView, offset: number, value: number) {
  view.setUint16(offset, value & 0xffff, true);
}

function writeUint32LE(view: DataView, offset: number, value: number) {
  view.setUint32(offset, value >>> 0, true);
}

/**
 * Pure TypeScript ZIP (STORE / method 0) archive generator.
 * Produces standard PKZIP files readable by Python zipfile, macOS, Windows, and unzip.
 */
export function buildZipArchive(entries: ZipFileEntry[]): Uint8Array {
  const encoder = new TextEncoder();
  const localChunks: Uint8Array[] = [];
  const centralChunks: Uint8Array[] = [];
  let localOffset = 0;

  for (const entry of entries) {
    const cleanPath = entry.path.replace(/^\/+/, '');
    const nameBytes = encoder.encode(cleanPath);
    const dataBytes =
      typeof entry.content === 'string' ? encoder.encode(entry.content) : entry.content;
    const checksum = crc32(dataBytes);
    const size = dataBytes.length;

    // Local file header (30 bytes + filename)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lView = new DataView(localHeader.buffer);
    writeUint32LE(lView, 0, 0x04034b50); // PK\x03\x04
    writeUint16LE(lView, 4, 20); // Version needed: 2.0
    writeUint16LE(lView, 6, 0x0800); // UTF-8 filename flag
    writeUint16LE(lView, 8, 0); // Compression: 0 (STORE)
    writeUint16LE(lView, 10, 0); // Mod time
    writeUint16LE(lView, 12, 0x5421); // Mod date
    writeUint32LE(lView, 14, checksum);
    writeUint32LE(lView, 18, size);
    writeUint32LE(lView, 22, size);
    writeUint16LE(lView, 26, nameBytes.length);
    writeUint16LE(lView, 28, 0); // Extra field length
    localHeader.set(nameBytes, 30);

    localChunks.push(localHeader, dataBytes);

    // Central directory header (46 bytes + filename)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cView = new DataView(centralHeader.buffer);
    writeUint32LE(cView, 0, 0x02014b50); // PK\x01\x02
    writeUint16LE(cView, 4, 20); // Version made by
    writeUint16LE(cView, 6, 20); // Version needed
    writeUint16LE(cView, 8, 0x0800); // UTF-8 filename flag
    writeUint16LE(cView, 10, 0); // Compression: 0 (STORE)
    writeUint16LE(cView, 12, 0); // Mod time
    writeUint16LE(cView, 14, 0x5421); // Mod date
    writeUint32LE(cView, 16, checksum);
    writeUint32LE(cView, 20, size);
    writeUint32LE(cView, 24, size);
    writeUint16LE(cView, 28, nameBytes.length);
    writeUint16LE(cView, 30, 0); // Extra field length
    writeUint16LE(cView, 32, 0); // Comment length
    writeUint16LE(cView, 34, 0); // Disk number start
    writeUint16LE(cView, 36, 0); // Internal attrs
    writeUint32LE(cView, 38, 0); // External attrs
    writeUint32LE(cView, 42, localOffset); // Relative offset of local header
    centralHeader.set(nameBytes, 46);

    centralChunks.push(centralHeader);
    localOffset += localHeader.length + dataBytes.length;
  }

  const centralSize = centralChunks.reduce((sum, c) => sum + c.length, 0);

  // End of central directory record (22 bytes)
  const eocd = new Uint8Array(22);
  const eView = new DataView(eocd.buffer);
  writeUint32LE(eView, 0, 0x06054b50); // PK\x05\x06
  writeUint16LE(eView, 4, 0); // Disk number
  writeUint16LE(eView, 6, 0); // Start disk
  writeUint16LE(eView, 8, entries.length); // Entries on disk
  writeUint16LE(eView, 10, entries.length); // Total entries
  writeUint32LE(eView, 12, centralSize); // Size of central directory
  writeUint32LE(eView, 16, localOffset); // Offset of start of central directory
  writeUint16LE(eView, 20, 0); // Comment length

  const totalLength = localOffset + centralSize + eocd.length;
  const output = new Uint8Array(totalLength);
  let cursor = 0;
  for (const chunk of localChunks) {
    output.set(chunk, cursor);
    cursor += chunk.length;
  }
  for (const chunk of centralChunks) {
    output.set(chunk, cursor);
    cursor += chunk.length;
  }
  output.set(eocd, cursor);

  return output;
}
