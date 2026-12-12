import { Deflate, Inflate } from "fflate";
import { ecb } from "@noble/ciphers/aes.js";
import { hmac } from "@noble/hashes/hmac.js";
import { pbkdf2 } from "@noble/hashes/pbkdf2.js";
import { sha1 } from "@noble/hashes/legacy.js";
import { CipherError } from "../../cipher/crypto/encoding";
import { randomBytes } from "../../cipher/crypto/secrets";
import { crc32 } from "../../cipher/crypto/zip";

/*
 * Standard ZIP with WinZip AES-256 encryption (AE-2), so 7-Zip, WinZip, Keka and similar tools open the
 * result with just the password. File names are not encrypted: that is how the ZIP format works.
 *
 * Entry layout: salt(16) | password check(2) | AES-256-CTR data | HMAC-SHA1 tag(10). Keys come from
 * PBKDF2-HMAC-SHA1 (1000 iterations, as the format fixes it), 66 bytes = AES key | HMAC key | check.
 * The CTR counter is a little-endian block counter starting at 1 (not what WebCrypto's AES-CTR does),
 * so the keystream is made with AES-ECB over counter blocks. ZipCrypto, the old weak scheme, is refused.
 */

/** Largest total size the page handles, because everything lives in browser memory. */
export const MAX_TOTAL_BYTES = 512 * 1024 * 1024;
export const MAX_ENTRIES = 1000;
export const COMPRESSION_LEVELS = [0, 1, 6, 9] as const;
export type CompressionLevel = (typeof COMPRESSION_LEVELS)[number];

const SALT_LEN = 16;
const PWV_LEN = 2;
const MAC_LEN = 10;
const KEY_LEN = 32;
const ITERATIONS = 1000;
const METHOD_STORE = 0;
const METHOD_DEFLATE = 8;
const METHOD_AES = 99;
const CHUNK = 1024 * 1024;
// 1980-01-01, the earliest valid DOS date, so the archive carries no timestamp of ours.
const DOS_DATE = 0x0021;

const bytes = (b: Uint8Array): BlobPart => b as BlobPart;
const utf8 = (s: string): Uint8Array => new TextEncoder().encode(s);

export interface PackOptions {
  level: CompressionLevel;
  signal?: AbortSignal;
  onProgress?: (done: number, total: number) => void;
}

export interface UnpackedEntry {
  /** The path stored in the archive (shown as text only; never used as a file system path). */
  path: string;
  /** A safe name to save the file under. */
  name: string;
  blob: Blob;
  size: number;
}

function checkAbort(signal?: AbortSignal): void {
  if (signal?.aborted) throw new DOMException("aborted", "AbortError");
}

/** Lets the page paint and react between large chunks. */
const yieldToUi = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

function deriveKeys(password: string, salt: Uint8Array, keyLen = KEY_LEN): { enc: Uint8Array; auth: Uint8Array; check: Uint8Array } {
  const okm = pbkdf2(sha1, utf8(password), salt, { c: ITERATIONS, dkLen: 2 * keyLen + PWV_LEN });
  return { enc: okm.slice(0, keyLen), auth: okm.slice(keyLen, 2 * keyLen), check: okm.slice(2 * keyLen) };
}

/** AES strength code of the extra field -> key length. Archives from other tools may use 128 or 192 bits. */
const STRENGTH_KEY_LEN: Record<number, number> = { 1: 16, 2: 24, 3: 32 };

/** AES-256 in WinZip's CTR mode; the returned function transforms the next piece of the stream. */
function makeCtr(key: Uint8Array): (data: Uint8Array) => Uint8Array {
  let counter = 1;
  let ks = new Uint8Array(0);
  let pos = 0;
  return (data) => {
    const out = new Uint8Array(data.length);
    let i = 0;
    while (i < data.length) {
      if (pos >= ks.length) {
        const blocks = Math.min(4096, Math.ceil((data.length - i) / 16));
        const input = new Uint8Array(blocks * 16);
        const view = new DataView(input.buffer);
        for (let b = 0; b < blocks; b++) view.setUint32(b * 16, counter++, true);
        // A new cipher object each time: the library refuses to reuse one, and expanding the key is cheap next to 64 KiB of blocks.
        ks = ecb(key, { disablePadding: true }).encrypt(input);
        pos = 0;
      }
      const n = Math.min(ks.length - pos, data.length - i);
      for (let j = 0; j < n; j++) out[i + j] = data[i + j] ^ ks[pos + j];
      pos += n;
      i += n;
    }
    return out;
  };
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

async function* chunksOf(blob: Blob, signal?: AbortSignal): AsyncGenerator<Uint8Array> {
  const reader = blob.stream().getReader();
  try {
    for (;;) {
      checkAbort(signal);
      const { done, value } = await reader.read();
      if (done) return;
      yield value;
    }
  } finally {
    reader.releaseLock();
  }
}

/** Compressed pieces of one file (raw deflate) with the CRC-32 of the original, or null when the result is no smaller than the file. */
async function deflateFile(file: Blob, level: number, signal: AbortSignal | undefined, tick: (n: number) => void): Promise<{ chunks: Uint8Array[]; crc: number } | null> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  let crc = 0;
  const d = new Deflate({ level: level as 1 | 6 | 9 });
  d.ondata = (chunk) => {
    chunks.push(chunk);
    size += chunk.length;
  };
  let sinceYield = 0;
  for await (const piece of chunksOf(file, signal)) {
    d.push(piece);
    crc = crc32(piece, crc);
    tick(piece.length);
    sinceYield += piece.length;
    if (sinceYield >= CHUNK) {
      sinceYield = 0;
      await yieldToUi();
    }
  }
  d.push(new Uint8Array(0), true);
  return size < file.size ? { chunks, crc } : null;
}

function uniqueName(name: string, used: Set<string>): string {
  // eslint-disable-next-line no-control-regex
  const base = name.replace(/[\\/\u0000-\u001f\u007f]/g, "_") || "file";
  let candidate = base;
  for (let n = 2; used.has(candidate); n++) {
    const dot = base.lastIndexOf(".");
    candidate = dot > 0 ? `${base.slice(0, dot)} (${n})${base.slice(dot)}` : `${base} (${n})`;
  }
  used.add(candidate);
  return candidate;
}

interface PackedEntry {
  name: Uint8Array;
  size: number;
  /** The real compression method (the header says 99 for an encrypted entry). */
  method: number;
  /** CRC-32 of the original; only plain entries carry it (AE-2 stores none). */
  crc: number;
  parts: BlobPart[];
  /** Bytes of this entry's data inside the archive. */
  storedSize: number;
  offset: number;
}

/**
 * Builds a ZIP. With a password every entry is AES-256 encrypted; with `null` the archive is a plain zip that
 * Windows and macOS open without extra software. `level` 0 stores the files as they are; 1, 6 and 9 trade speed
 * for size. A file that does not get smaller is stored instead, so the result is never bigger than needed.
 */
export async function packZip(files: File[], password: string | null, opts: PackOptions): Promise<Blob> {
  if (password === "") throw new CipherError("empty-password");
  if (files.length === 0 || files.length > MAX_ENTRIES) throw new CipherError("format");
  const total = files.reduce((n, f) => n + f.size, 0);
  if (total > MAX_TOTAL_BYTES) throw new CipherError("format");
  const encrypted = password !== null;
  const extraLen = encrypted ? 11 : 0;
  let done = 0;
  const tick = (n: number) => {
    done += n;
    opts.onProgress?.(done, total);
  };
  const used = new Set<string>();
  const entries: PackedEntry[] = [];
  let offset = 0;
  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const name = utf8(uniqueName(file.name, used));
    if (name.length > 0xffff) throw new CipherError("format");
    const before = done;
    let method = METHOD_STORE;
    let crc = 0;
    let source: AsyncIterable<Uint8Array> | null = null;
    let deflated: Uint8Array[] | null = null;
    if (opts.level > 0 && file.size > 0) {
      const result = await deflateFile(file, opts.level, opts.signal, tick);
      if (result) {
        method = METHOD_DEFLATE;
        crc = result.crc;
        deflated = result.chunks;
        source = (async function* () {
          yield* result.chunks;
        })();
      } else {
        done = before;
      }
    }
    const parts: BlobPart[] = [];
    let storedSize = 0;
    if (!encrypted) {
      if (deflated) {
        parts.push(...deflated.map(bytes));
        storedSize = deflated.reduce((n, c) => n + c.length, 0);
      } else {
        // Stored plain: the file itself goes into the archive; it is only read once more for its CRC.
        let sinceYield = 0;
        for await (const piece of chunksOf(file, opts.signal)) {
          crc = crc32(piece, crc);
          tick(piece.length);
          sinceYield += piece.length;
          if (sinceYield >= CHUNK) {
            sinceYield = 0;
            await yieldToUi();
          }
        }
        parts.push(file);
        storedSize = file.size;
      }
    } else {
      const salt = randomBytes(SALT_LEN);
      const keys = deriveKeys(password, salt);
      const ctr = makeCtr(keys.enc);
      const mac = hmac.create(sha1, keys.auth);
      parts.push(bytes(salt), bytes(keys.check));
      storedSize = SALT_LEN + PWV_LEN;
      let sinceYield = 0;
      for await (const piece of source ?? chunksOf(file, opts.signal)) {
        const enc = ctr(piece);
        mac.update(enc);
        parts.push(bytes(enc));
        storedSize += enc.length;
        if (method === METHOD_STORE) tick(piece.length);
        sinceYield += piece.length;
        if (sinceYield >= CHUNK) {
          sinceYield = 0;
          checkAbort(opts.signal);
          await yieldToUi();
        }
      }
      parts.push(bytes(mac.digest().slice(0, MAC_LEN)));
      storedSize += MAC_LEN;
      keys.enc.fill(0);
      keys.auth.fill(0);
    }
    if (method === METHOD_DEFLATE) done = before + file.size;
    entries.push({ name, size: file.size, method, crc, parts, storedSize, offset });
    // local header (30) + name + extra field + data
    offset += 30 + name.length + extraLen + storedSize;
    if (offset > 0xfffffff0) throw new CipherError("format");
    opts.onProgress?.(done, total);
  }

  const out: BlobPart[] = [];
  const central: Uint8Array[] = [];
  let centralSize = 0;
  const flags = encrypted ? 0x0801 : 0x0800; // (encrypted +) UTF-8 names
  for (const e of entries) {
    const extra = encrypted ? aesExtra(e.method) : new Uint8Array(0);
    const headerMethod = encrypted ? METHOD_AES : e.method;
    const needed = encrypted ? 51 : 20;
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, needed, true);
    local.setUint16(6, flags, true);
    local.setUint16(8, headerMethod, true);
    local.setUint16(10, 0, true);
    local.setUint16(12, DOS_DATE, true);
    local.setUint32(14, encrypted ? 0 : e.crc, true); // AE-2 stores no CRC
    local.setUint32(18, e.storedSize, true);
    local.setUint32(22, e.size, true);
    local.setUint16(26, e.name.length, true);
    local.setUint16(28, extra.length, true);
    out.push(bytes(new Uint8Array(local.buffer)), bytes(e.name), bytes(extra), ...e.parts);

    const head = new DataView(new ArrayBuffer(46));
    head.setUint32(0, 0x02014b50, true);
    head.setUint16(4, needed, true);
    head.setUint16(6, needed, true);
    head.setUint16(8, flags, true);
    head.setUint16(10, headerMethod, true);
    head.setUint16(12, 0, true);
    head.setUint16(14, DOS_DATE, true);
    head.setUint32(16, encrypted ? 0 : e.crc, true);
    head.setUint32(20, e.storedSize, true);
    head.setUint32(24, e.size, true);
    head.setUint16(28, e.name.length, true);
    head.setUint16(30, extra.length, true);
    head.setUint32(42, e.offset, true);
    const record = new Uint8Array(46 + e.name.length + extra.length);
    record.set(new Uint8Array(head.buffer), 0);
    record.set(e.name, 46);
    record.set(extra, 46 + e.name.length);
    central.push(record);
    centralSize += record.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true);
  out.push(...central.map(bytes), bytes(new Uint8Array(end.buffer)));
  return new Blob(out, { type: "application/zip" });
}

/** WinZip AES extra field: AE-2, vendor "AE", strength 3 (AES-256), then the real compression method. */
function aesExtra(method: number): Uint8Array {
  const extra = new Uint8Array(11);
  const v = new DataView(extra.buffer);
  v.setUint16(0, 0x9901, true);
  v.setUint16(2, 7, true);
  v.setUint16(4, 2, true);
  extra[6] = 0x41;
  extra[7] = 0x45;
  extra[8] = 3;
  v.setUint16(9, method, true);
  return extra;
}

interface CentralEntry {
  path: string;
  flags: number;
  method: number;
  crc: number;
  csize: number;
  usize: number;
  local: number;
  aes: { method: number; keyLen: number } | null;
}

function findAes(extra: Uint8Array): { method: number; keyLen: number } | null {
  const v = new DataView(extra.buffer, extra.byteOffset, extra.byteLength);
  for (let p = 0; p + 4 <= extra.length; ) {
    const id = v.getUint16(p, true);
    const size = v.getUint16(p + 2, true);
    if (p + 4 + size > extra.length) throw new CipherError("file-format");
    if (id === 0x9901) {
      // version (AE-1 or AE-2) | vendor "AE" | strength | real compression method
      const version = v.getUint16(p + 4, true);
      const keyLen = STRENGTH_KEY_LEN[extra[p + 8]];
      if (size !== 7 || (version !== 1 && version !== 2) || extra[p + 6] !== 0x41 || extra[p + 7] !== 0x45 || !keyLen) throw new CipherError("file-format");
      return { method: v.getUint16(p + 9, true), keyLen };
    }
    p += 4 + size;
  }
  return null;
}

/** UTF-8 when the flag says so or the bytes are valid UTF-8 (macOS); otherwise the Windows code page, which on Chinese Windows is GBK. */
function decodeName(raw: Uint8Array, flags: number): string {
  if (flags & 0x0800) return new TextDecoder("utf-8").decode(raw);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(raw);
  } catch {
    // not UTF-8
  }
  try {
    return new TextDecoder("gbk").decode(raw);
  } catch {
    return new TextDecoder("windows-1252").decode(raw);
  }
}

async function readCentral(zip: Blob): Promise<CentralEntry[]> {
  const bad = () => new CipherError("file-format");
  if (zip.size < 22 || zip.size > 0xffffffff) throw bad();
  const tailLen = Math.min(zip.size, 22 + 0xffff);
  const tail = new Uint8Array(await zip.slice(zip.size - tailLen).arrayBuffer());
  const tv = new DataView(tail.buffer);
  let at = -1;
  for (let p = tail.length - 22; p >= 0; p--) {
    if (tv.getUint32(p, true) === 0x06054b50 && p + 22 + tv.getUint16(p + 20, true) === tail.length) {
      at = p;
      break;
    }
  }
  if (at < 0) throw bad();
  const count = tv.getUint16(at + 10, true);
  const cdSize = tv.getUint32(at + 12, true);
  const cdOffset = tv.getUint32(at + 16, true);
  if (count === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff) throw bad(); // ZIP64 is not supported
  if (tv.getUint16(at + 4, true) !== 0 || tv.getUint16(at + 8, true) !== count || cdOffset + cdSize > zip.size) throw bad();
  if (count > MAX_ENTRIES) throw new CipherError("format");
  const cd = new Uint8Array(await zip.slice(cdOffset, cdOffset + cdSize).arrayBuffer());
  const v = new DataView(cd.buffer);
  const entries: CentralEntry[] = [];
  let p = 0;
  for (let i = 0; i < count; i++) {
    if (p + 46 > cd.length || v.getUint32(p, true) !== 0x02014b50) throw bad();
    const flags = v.getUint16(p + 8, true);
    const method = v.getUint16(p + 10, true);
    const nlen = v.getUint16(p + 28, true);
    const elen = v.getUint16(p + 30, true);
    const clen = v.getUint16(p + 32, true);
    if (p + 46 + nlen + elen + clen > cd.length) throw bad();
    const extra = cd.subarray(p + 46 + nlen, p + 46 + nlen + elen);
    entries.push({
      path: decodeName(cd.subarray(p + 46, p + 46 + nlen), flags),
      flags,
      method,
      crc: v.getUint32(p + 16, true),
      csize: v.getUint32(p + 20, true),
      usize: v.getUint32(p + 24, true),
      local: v.getUint32(p + 42, true),
      aes: method === METHOD_AES ? findAes(extra) : null,
    });
    p += 46 + nlen + elen + clen;
  }
  return entries;
}

/** The file name to save an entry under: its last path segment, without anything that could escape a folder. */
export function entryFileName(path: string): string {
  const last = path.split(/[\\/]/).filter((s) => s !== "" && s !== "." && s !== "..").pop() ?? "";
  // eslint-disable-next-line no-control-regex
  const cleaned = last.replace(/[:*?"<>|\u0000-\u001f\u007f]/g, "_").replace(/^[.\s]+|[.\s]+$/g, "").slice(0, 200);
  return cleaned || "file";
}

function inflateRaw(data: Uint8Array, expected: number): Uint8Array {
  const out = new Uint8Array(expected);
  let n = 0;
  let overflow = false;
  const inf = new Inflate((chunk) => {
    if (n + chunk.length > expected) {
      overflow = true;
      return;
    }
    out.set(chunk, n);
    n += chunk.length;
  });
  try {
    inf.push(data, true);
  } catch {
    throw new CipherError("decrypt");
  }
  // A stream that inflates to more or less than its declared size is damaged or a decompression bomb.
  if (overflow || n !== expected) throw new CipherError("decrypt");
  return out;
}

/**
 * Opens a ZIP: AES-256 encrypted entries (needs the password) and plain stored/deflated ones.
 * A wrong password and a damaged archive both give CipherError("decrypt").
 */
export async function unpackZip(zip: Blob, password: string, opts: { signal?: AbortSignal; onProgress?: (done: number, total: number) => void } = {}): Promise<UnpackedEntry[]> {
  const entries = await readCentral(zip);
  // Folders carry no data, and macOS adds a __MACOSX folder of resource-fork copies that are not the user's files.
  const files = entries.filter((e) => !e.path.endsWith("/") && !e.path.startsWith("__MACOSX/"));
  const total = files.reduce((n, e) => n + e.usize, 0);
  if (total > MAX_TOTAL_BYTES) throw new CipherError("format");
  if (files.some((e) => e.flags & 0x0040 || (e.flags & 0x0001 && e.method !== METHOD_AES))) throw new CipherError("file-format");
  if (files.some((e) => e.flags & 0x0001) && password === "") throw new CipherError("empty-password");
  const result: UnpackedEntry[] = [];
  let done = 0;
  for (const e of files) {
    checkAbort(opts.signal);
    const lh = new DataView(await zip.slice(e.local, e.local + 30).arrayBuffer());
    if (lh.byteLength < 30 || lh.getUint32(0, true) !== 0x04034b50) throw new CipherError("file-format");
    const start = e.local + 30 + lh.getUint16(26, true) + lh.getUint16(28, true);
    if (start + e.csize > zip.size) throw new CipherError("file-format");
    let data = new Uint8Array(await zip.slice(start, start + e.csize).arrayBuffer());
    let method = e.method;
    if (e.flags & 0x0001) {
      if (!e.aes) throw new CipherError("file-format");
      const saltLen = e.aes.keyLen / 2;
      if (data.length < saltLen + PWV_LEN + MAC_LEN) throw new CipherError("file-format");
      const keys = deriveKeys(password, data.subarray(0, saltLen), e.aes.keyLen);
      if (!sameBytes(keys.check, data.subarray(saltLen, saltLen + PWV_LEN))) throw new CipherError("decrypt");
      const body = data.subarray(saltLen + PWV_LEN, data.length - MAC_LEN);
      const tag = hmac(sha1, keys.auth, body).slice(0, MAC_LEN);
      if (!sameBytes(tag, data.subarray(data.length - MAC_LEN))) throw new CipherError("decrypt");
      const ctr = makeCtr(keys.enc);
      const plain = new Uint8Array(body.length);
      for (let i = 0; i < body.length; i += CHUNK) {
        plain.set(ctr(body.subarray(i, i + CHUNK)), i);
        checkAbort(opts.signal);
        if (body.length > CHUNK) await yieldToUi();
      }
      keys.enc.fill(0);
      keys.auth.fill(0);
      data = plain;
      method = e.aes.method;
    }
    let content: Uint8Array;
    if (method === METHOD_STORE) {
      if (data.length !== e.usize) throw new CipherError("decrypt");
      content = data;
    } else if (method === METHOD_DEFLATE) {
      content = inflateRaw(data, e.usize);
    } else {
      throw new CipherError("file-format");
    }
    // AE-2 has no CRC; for plain entries the CRC proves the data is intact.
    if (!(e.flags & 0x0001) && crc32(content) !== e.crc) throw new CipherError("decrypt");
    done += e.usize;
    opts.onProgress?.(done, total);
    result.push({ path: e.path, name: entryFileName(e.path), blob: new Blob([bytes(content)]), size: content.length });
  }
  return result;
}
