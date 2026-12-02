/**
 * Minimal ZIP reader for the mock API (stored + deflate entries only).
 * Uses the browser's DecompressionStream, so no dependency is needed.
 */
export interface ZipEntry {
  path: string;
  bytes: Uint8Array;
  isSymlink: boolean;
}

export class ZipError extends Error {}

/** Inflates, giving up as soon as the output passes `max` bytes (a ZIP bomb is never fully unpacked). */
async function inflate(data: Uint8Array, max = Infinity): Promise<Uint8Array> {
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  void writer
    .write(data as BufferSource)
    .then(() => writer.close())
    .catch(() => undefined);
  const reader = ds.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (let r = await reader.read(); !r.done; r = await reader.read()) {
    total += r.value.length;
    if (total > max) {
      void reader.cancel().catch(() => undefined);
      throw new ZipError('A file unpacks to more than its size in the archive header');
    }
    chunks.push(r.value);
  }
  const out = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

async function blobBytes(file: Blob): Promise<Uint8Array> {
  if (typeof file.arrayBuffer === 'function') return new Uint8Array(await file.arrayBuffer());
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(new Uint8Array(fr.result as ArrayBuffer));
    fr.onerror = () => reject(fr.error);
    fr.readAsArrayBuffer(file);
  });
}

/** Refused before anything is decompressed, so a small archive cannot unpack into gigabytes. */
export interface ZipLimits {
  maxFiles: number;
  maxFileBytes: number;
  maxTotalBytes: number;
}

export async function readZip(file: Blob, limits?: ZipLimits): Promise<ZipEntry[]> {
  const buf = await blobBytes(file);
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);

  // Find the End Of Central Directory record (signature 0x06054b50).
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new ZipError('Not a valid ZIP archive');

  const count = view.getUint16(eocd + 10, true);
  let total = 0;
  let files = 0;
  let p = view.getUint32(eocd + 16, true);
  const decoder = new TextDecoder();
  const entries: ZipEntry[] = [];

  for (let n = 0; n < count; n++) {
    if (view.getUint32(p, true) !== 0x02014b50) throw new ZipError('Corrupt ZIP central directory');
    const method = view.getUint16(p + 10, true);
    const compSize = view.getUint32(p + 20, true);
    const size = view.getUint32(p + 24, true);
    const nameLen = view.getUint16(p + 28, true);
    const extraLen = view.getUint16(p + 30, true);
    const commentLen = view.getUint16(p + 32, true);
    const externalAttr = view.getUint32(p + 38, true);
    const localOffset = view.getUint32(p + 42, true);
    const path = decoder.decode(buf.subarray(p + 46, p + 46 + nameLen));
    p += 46 + nameLen + extraLen + commentLen;
    if (path.endsWith('/')) continue; // directory entry
    if (limits) {
      files += 1;
      total += size;
      if (files > limits.maxFiles)
        throw new ZipError(`Archive has more than ${limits.maxFiles} files`);
      if (size > limits.maxFileBytes)
        throw new ZipError(`${path} is larger than ${limits.maxFileBytes / 1024 / 1024} MB`);
      if (total > limits.maxTotalBytes)
        throw new ZipError(`Archive unpacks to more than ${limits.maxTotalBytes / 1024 / 1024} MB`);
    }

    const localNameLen = view.getUint16(localOffset + 26, true);
    const localExtraLen = view.getUint16(localOffset + 28, true);
    const start = localOffset + 30 + localNameLen + localExtraLen;
    const raw = buf.subarray(start, start + compSize);
    let bytes: Uint8Array;
    if (method === 0) bytes = raw.slice();
    else if (method === 8) bytes = await inflate(raw, limits ? size : Infinity);
    else throw new ZipError(`Unsupported compression method ${method} for ${path}`);

    // The header's size is what was checked above; a file that inflates past it is refused.
    if (limits && bytes.length !== size)
      throw new ZipError(`${path}: size does not match the archive header`);
    const isSymlink = ((externalAttr >>> 16) & 0o170000) === 0o120000;
    entries.push({ path, bytes, isSymlink });
  }
  return entries;
}

export async function sha256Hex(data: Uint8Array | string): Promise<string> {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  const digest = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
