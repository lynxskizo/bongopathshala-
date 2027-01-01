import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

export interface OtaBundleArtifact {
  buffer: Buffer;
  sha256: string;
  size: number;
  fileCount: number;
  builtAtMtimeMs: number;
}

const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let j = 0; j < 8; j++) {
    c = (c & 1) ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[i] = c >>> 0;
}

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function collectFiles(rootDir: string, currentDir: string, out: Array<{ absPath: string; relPosix: string }>): void {
  const entries = fs.readdirSync(currentDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    const absPath = path.join(currentDir, entry.name);
    const relPosix = path.relative(rootDir, absPath).split(path.sep).join('/');
    // Skip chat attachment screenshots and source maps so OTA bundles stay lean & fast
    if (relPosix === 'assets/aistudio' || relPosix.startsWith('assets/aistudio/')) continue;
    if (entry.isDirectory()) {
      collectFiles(rootDir, absPath, out);
    } else if (entry.isFile()) {
      if (relPosix.endsWith('.map')) continue;
      out.push({ absPath, relPosix });
    }
  }
}

/**
 * Pure-Node PKZIP v2.0 builder (Deflate method 8, UTF-8 filenames, exact CRC-32 & sizes,
 * no data descriptors) fully compatible with Android Java ZipInputStream and Python zipfile.
 */
function buildZipFromDirectory(distDir: string): { buffer: Buffer; fileCount: number } {
  const files: Array<{ absPath: string; relPosix: string }> = [];
  collectFiles(distDir, distDir, files);

  const localChunks: Buffer[] = [];
  const centralChunks: Buffer[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBuf = Buffer.from(file.relPosix, 'utf8');
    const raw = fs.readFileSync(file.absPath);
    const uncompressedSize = raw.length;
    const crc = crc32(raw);

    // Use deflate when smaller; otherwise store uncompressed (faster on PNG/WOFF2/MP3)
    const deflated = zlib.deflateRawSync(raw, { level: 6 });
    const useDeflate = deflated.length < raw.length;
    const payload = useDeflate ? deflated : raw;
    const method = useDeflate ? 8 : 0;
    const compressedSize = payload.length;

    // Local file header (30 bytes + name)
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); // signature
    local.writeUInt16LE(20, 4); // version needed (2.0)
    local.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(0, 10); // mod time
    local.writeUInt16LE(0x0021, 12); // mod date (1980-01-01 valid DOS date)
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressedSize, 18);
    local.writeUInt32LE(uncompressedSize, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28); // extra len

    localChunks.push(local, nameBuf, payload);

    // Central directory header (46 bytes + name)
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0); // signature
    central.writeUInt16LE(20, 4); // version made by
    central.writeUInt16LE(20, 6); // version needed
    central.writeUInt16LE(0x0800, 8); // UTF-8 filename flag
    central.writeUInt16LE(method, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0x0021, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compressedSize, 20);
    central.writeUInt32LE(uncompressedSize, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30); // extra len
    central.writeUInt16LE(0, 32); // comment len
    central.writeUInt16LE(0, 34); // disk number start
    central.writeUInt16LE(0, 36); // internal attrs
    central.writeUInt32LE(0, 38); // external attrs
    central.writeUInt32LE(offset, 42); // relative offset of local header

    centralChunks.push(central, nameBuf);
    offset += local.length + nameBuf.length + payload.length;
  }

  const centralDirBuf = Buffer.concat(centralChunks);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); // signature
  eocd.writeUInt16LE(0, 4); // disk #
  eocd.writeUInt16LE(0, 6); // central dir disk #
  eocd.writeUInt16LE(files.length, 8); // entries on this disk
  eocd.writeUInt16LE(files.length, 10); // total entries
  eocd.writeUInt32LE(centralDirBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20); // comment len

  return {
    buffer: Buffer.concat([...localChunks, centralDirBuf, eocd]),
    fileCount: files.length,
  };
}

let cachedArtifact: OtaBundleArtifact | null = null;

/**
 * Returns a cached PKZIP bundle of the built `dist/` folder (with SHA-256 hash),
 * automatically rebuilding the cache if `dist/index.html` changes.
 */
export function getLatestOtaBundle(distDir: string): OtaBundleArtifact | null {
  const indexPath = path.join(distDir, 'index.html');
  if (!fs.existsSync(indexPath)) return null;

  let mtimeMs = 0;
  try {
    mtimeMs = fs.statSync(indexPath).mtimeMs;
  } catch {
    return null;
  }

  if (cachedArtifact && cachedArtifact.builtAtMtimeMs === mtimeMs) {
    return cachedArtifact;
  }

  try {
    const { buffer, fileCount } = buildZipFromDirectory(distDir);
    const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
    cachedArtifact = {
      buffer,
      sha256,
      size: buffer.length,
      fileCount,
      builtAtMtimeMs: mtimeMs,
    };
    return cachedArtifact;
  } catch (err) {
    console.error('Failed to build OTA zip bundle:', err instanceof Error ? err.message : err);
    return null;
  }
}
