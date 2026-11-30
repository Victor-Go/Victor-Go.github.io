import { base32, base58, base64, base64nopad, base64urlnopad, hex } from "@scure/base";
import { randomBytes } from "../cipher/crypto/secrets";

export type Encoding = "hex" | "HEX" | "base64" | "base64nopad" | "base64url" | "base32" | "base58";

const ENCODERS: Record<Encoding, (b: Uint8Array) => string> = {
  hex: (b) => hex.encode(b),
  HEX: (b) => hex.encode(b).toUpperCase(),
  base64: (b) => base64.encode(b),
  base64nopad: (b) => base64nopad.encode(b),
  base64url: (b) => base64urlnopad.encode(b),
  base32: (b) => base32.encode(b),
  base58: (b) => base58.encode(b),
};

export const ENCODINGS = Object.keys(ENCODERS) as Encoding[];

export const BIT_SIZES = [64, 128, 192, 256, 384, 512] as const;
export const MAX_BITS = 8192;
export const MAX_COUNT = 100;
export const MAX_PASSWORD_LENGTH = 256;

export const CHARSETS = {
  lower: "abcdefghijklmnopqrstuvwxyz",
  upper: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  digits: "0123456789",
  symbols: "!@#$%^&*()-_=+[]{};:,.?",
} as const;
export type CharsetId = keyof typeof CHARSETS;

const checkInt = (n: number, min: number, max: number) => {
  if (!Number.isInteger(n) || n < min || n > max) throw new Error("out of range");
};

/** `bits` random bits (a multiple of 8) in the chosen encoding. */
export function randomEncoded(bits: number, encoding: Encoding): string {
  checkInt(bits / 8, 1, MAX_BITS / 8);
  const bytes = randomBytes(bits / 8);
  const out = ENCODERS[encoding](bytes);
  bytes.fill(0);
  return out;
}

/** RFC 9562 version 4 UUID (122 random bits). */
export function uuidV4(): string {
  const b = randomBytes(16);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = hex.encode(b);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Uniform integer in [0, n), n <= 256: bytes above the last full multiple of n are drawn again, so there is no modulo bias. */
function below(n: number): number {
  const limit = 256 - (256 % n);
  for (;;) {
    const [byte] = randomBytes(1);
    if (byte < limit) return byte % n;
  }
}

/** Every character is drawn independently from the chosen sets, so no set is guaranteed to appear. */
export function randomPassword(length: number, sets: readonly CharsetId[]): string {
  checkInt(length, 1, MAX_PASSWORD_LENGTH);
  const alphabet = sets.map((s) => CHARSETS[s]).join("");
  if (!alphabet) throw new Error("empty alphabet");
  return Array.from({ length }, () => alphabet[below(alphabet.length)]).join("");
}

export const passwordBits = (length: number, sets: readonly CharsetId[]): number =>
  Math.floor(length * Math.log2(sets.reduce((n, s) => n + CHARSETS[s].length, 0) || 1));
