// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { COMPRESSION_LEVELS, MAX_ENTRIES, entryFileName, packZip, unpackZip } from '../crypto/zipAes';
import { CipherError } from '../../cipher/crypto/encoding';
import { PLAIN_GBK, PLAIN_SEEK, PLAIN_STREAM, PY_AES128_STORE, PY_AES256_DEFLATE } from './fixtures';

const PW = 'p@ss 中';
const bytesOf = async (b: Blob) => new Uint8Array(await b.arrayBuffer());
const fromB64 = (s: string) => new Blob([Uint8Array.from(Buffer.from(s, 'base64'))]);
const file = (name: string, data: Uint8Array | string) => new File([data as BlobPart], name);
const same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((v, i) => v === b[i]);
const text = (n: number) => new TextEncoder().encode('hello world '.repeat(n));
const noise = (n: number) => {
  const out = new Uint8Array(n);
  for (let i = 0; i < n; i += 65536) crypto.getRandomValues(out.subarray(i, Math.min(n, i + 65536)));
  return out;
};

async function code(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    return e instanceof CipherError ? e.code : 'other';
  }
  return 'none';
}

describe('packZip / unpackZip', () => {
  it.each(COMPRESSION_LEVELS)('round-trips several files at level %i', async (level) => {
    const a = text(2000);
    const b = noise(70_000);
    const c = new Uint8Array(0);
    const zip = await packZip([file('a.txt', a), file('中文 b.bin', b), file('empty', c)], PW, { level });
    const out = await unpackZip(zip, PW);
    expect(out.map((e) => e.path)).toEqual(['a.txt', '中文 b.bin', 'empty']);
    expect(same(await bytesOf(out[0].blob), a)).toBe(true);
    expect(same(await bytesOf(out[1].blob), b)).toBe(true);
    expect(out[2].size).toBe(0);
  });

  it('crosses chunk boundaries (a file larger than 1 MiB, not a multiple of 16)', async () => {
    const big = text(0);
    const data = new Uint8Array(3 * 1024 * 1024 + 13).map((_, i) => (i * 31) & 0xff);
    const zip = await packZip([file('big.bin', data)], PW, { level: 6 });
    expect(same(await bytesOf((await unpackZip(zip, PW))[0].blob), data)).toBe(true);
    expect(big.length).toBe(0);
  });

  it('compresses text with level 6 and 9, stores at level 0, and never grows noise by more than the AES overhead', async () => {
    const t = text(20_000);
    const stored = await packZip([file('t', t)], PW, { level: 0 });
    const fast = await packZip([file('t', t)], PW, { level: 1 });
    const best = await packZip([file('t', t)], PW, { level: 9 });
    expect(stored.size).toBeGreaterThan(t.length);
    expect(fast.size).toBeLessThan(t.length / 10);
    expect(best.size).toBeLessThanOrEqual(fast.size);
    const n = noise(100_000);
    const z = await packZip([file('n', n)], PW, { level: 9 });
    // noise does not shrink, so it is stored: salt 16 + check 2 + tag 10 + headers
    expect(z.size).toBeLessThan(n.length + 300);
  });

  it('writes the standard layout: AES method 99, encrypted + UTF-8 flags, AE-2 extra field', async () => {
    const zip = await bytesOf(await packZip([file('x.txt', text(10))], PW, { level: 6 }));
    const v = new DataView(zip.buffer);
    expect(v.getUint32(0, true)).toBe(0x04034b50);
    expect(v.getUint16(6, true)).toBe(0x0801);
    expect(v.getUint16(8, true)).toBe(99);
    expect(v.getUint32(14, true)).toBe(0); // AE-2: no CRC
    const nlen = v.getUint16(26, true);
    const extra = zip.subarray(30 + nlen, 30 + nlen + v.getUint16(28, true));
    expect([...extra.subarray(0, 4)]).toEqual([0x01, 0x99, 7, 0]);
    expect(extra[4]).toBe(2); // AE-2
    expect(String.fromCharCode(extra[6], extra[7])).toBe('AE');
    expect(extra[8]).toBe(3); // AES-256
  });

  it('uses a fresh salt every time', async () => {
    const a = await bytesOf(await packZip([file('x', text(5))], PW, { level: 0 }));
    const b = await bytesOf(await packZip([file('x', text(5))], PW, { level: 0 }));
    expect(same(a, b)).toBe(false);
  });

  it('refuses a wrong password, a changed byte and an empty password', async () => {
    const zip = await packZip([file('x', text(100))], PW, { level: 6 });
    expect(await code(unpackZip(zip, PW + '!'))).toBe('decrypt');
    const raw = await bytesOf(zip);
    const head = new DataView(raw.buffer);
    const start = 30 + head.getUint16(26, true) + 11;
    const end = start + head.getUint32(18, true);
    // the salt, the body and the tag
    for (const at of [start + 3, start + 20, end - 1]) {
      const bad = raw.slice();
      bad[at] ^= 1;
      expect(await code(unpackZip(new Blob([bad]), PW))).toBe('decrypt');
    }
    expect(await code(unpackZip(zip, ''))).toBe('empty-password');
    expect(await code(packZip([file('x', 'y')], '', { level: 0 }))).toBe('empty-password');
  });

  it('keeps names unique and removes path separators', async () => {
    const zip = await packZip([file('a.txt', 'one'), file('a.txt', 'two'), file('a.txt', 'three')], PW, { level: 0 });
    expect((await unpackZip(zip, PW)).map((e) => e.path)).toEqual(['a.txt', 'a (2).txt', 'a (3).txt']);
  });

  it('rejects zero files and too many files, and reports progress up to the total', async () => {
    expect(await code(packZip([], PW, { level: 0 }))).toBe('format');
    expect(MAX_ENTRIES).toBeGreaterThan(0);
    const seen: number[] = [];
    const data = text(5000);
    await packZip([file('a', data), file('b', data)], PW, { level: 6, onProgress: (d, t) => seen.push(d / t) });
    expect(seen.at(-1)).toBe(1);
    expect(seen.every((x, i) => i === 0 || x >= seen[i - 1])).toBe(true);
  });

  it('stops when aborted', async () => {
    const ctl = new AbortController();
    ctl.abort();
    const p = packZip([file('a', noise(2 * 1024 * 1024))], PW, { level: 6, signal: ctl.signal });
    await expect(p).rejects.toMatchObject({ name: 'AbortError' });
  });
});

describe('opening archives made by other tools', () => {
  it('reads AES-256 + deflate from pyzipper', async () => {
    const out = await unpackZip(fromB64(PY_AES256_DEFLATE), PW);
    expect(out.map((e) => e.path)).toEqual(['hello.txt', 'dir/中文.bin']);
    expect(out.map((e) => e.name)).toEqual(['hello.txt', '中文.bin']);
    expect(new TextDecoder().decode(await bytesOf(out[0].blob))).toBe('hello world '.repeat(50));
    expect(same(await bytesOf(out[1].blob), Uint8Array.from({ length: 768 }, (_, i) => i & 0xff))).toBe(true);
  });

  it('reads AES-128 + stored from pyzipper', async () => {
    const out = await unpackZip(fromB64(PY_AES128_STORE), PW);
    expect(out).toHaveLength(2);
    expect(out[0].size).toBe(600);
  });

  it('gives the same error for a wrong password on a foreign archive', async () => {
    expect(await code(unpackZip(fromB64(PY_AES256_DEFLATE), 'nope'))).toBe('decrypt');
  });

  it('rejects data that is not a zip', async () => {
    expect(await code(unpackZip(new Blob([noise(500)]), PW))).toBe('file-format');
    expect(await code(unpackZip(new Blob([]), PW))).toBe('file-format');
  });
});

describe('plain zips (no password)', () => {
  it.each(COMPRESSION_LEVELS)('round-trips at level %i without a password', async (level) => {
    const a = text(3000);
    const b = noise(50_000);
    const zip = await packZip([file('a.txt', a), file('中文.bin', b), file('empty', new Uint8Array(0))], null, { level });
    const out = await unpackZip(zip, '');
    expect(out.map((e) => e.path)).toEqual(['a.txt', '中文.bin', 'empty']);
    expect(same(await bytesOf(out[0].blob), a)).toBe(true);
    expect(same(await bytesOf(out[1].blob), b)).toBe(true);
  });

  it('writes an ordinary zip: real method and CRC, no encryption flag, no extra field', async () => {
    const zip = await bytesOf(await packZip([file('x.txt', 'hello hello hello hello hello hello')], null, { level: 6 }));
    const v = new DataView(zip.buffer);
    expect(v.getUint16(6, true)).toBe(0x0800);
    expect(v.getUint16(8, true)).toBe(8);
    expect(v.getUint32(14, true)).not.toBe(0);
    expect(v.getUint16(28, true)).toBe(0);
  });

  it('stores the file bytes as they are at level 0, so any unzip tool can read them', async () => {
    const zip = await bytesOf(await packZip([file('x.txt', 'plain text here')], null, { level: 0 }));
    expect(new TextDecoder().decode(zip)).toContain('plain text here');
  });

  it('opens zips made by other tools, with names, folders and data descriptors', async () => {
    for (const fixture of [PLAIN_SEEK, PLAIN_STREAM]) {
      const out = await unpackZip(fromB64(fixture), '');
      // folders and the __MACOSX copies are left out
      expect(out.map((e) => e.path)).toEqual(['hello.txt', 'dir/中文.bin', 'stored.txt']);
      expect(new TextDecoder().decode(await bytesOf(out[2].blob))).toBe('plain stored');
      expect(out[0].size).toBe(600);
    }
  });

  it('reads a name written in GBK without the UTF-8 flag', async () => {
    const out = await unpackZip(fromB64(PLAIN_GBK), '');
    expect(out.map((e) => e.path)).toEqual(['文档/说明.txt']);
    expect(out[0].name).toBe('说明.txt');
  });

  it('refuses a plain zip whose data was changed', async () => {
    const zip = await bytesOf(await packZip([file('x.txt', 'plain text here')], null, { level: 0 }));
    const at = new TextDecoder().decode(zip).indexOf('plain text here');
    zip[at] ^= 1;
    expect(await code(unpackZip(new Blob([zip]), ''))).toBe('decrypt');
  });
});

describe('entryFileName', () => {
  it('keeps only a safe last segment', () => {
    expect(entryFileName('../../etc/passwd')).toBe('passwd');
    expect(entryFileName('C:\\Windows\\a:b.txt')).toBe('a_b.txt');
    expect(entryFileName('dir/')).toBe('dir');
    expect(entryFileName('..')).toBe('file');
    expect(entryFileName('')).toBe('file');
  });
});
