/**
 * Isomorphic RENZU Transport Payload Shield
 *
 * Transforms JSON API request/response payloads into an opaque, nonce-salted
 * hexadecimal envelope (`{ _rz, _h, _v }`) when `X-Renzu-Shield: 1` is active,
 * preventing casual plaintext inspection in browser DevTools Network/Console tabs.
 *
 * Note: Real cryptographic confidentiality and authentication are enforced by
 * HTTPS/TLS, server-side scrypt password hashing, and HMAC-SHA256 HttpOnly cookies.
 */

export interface ShieldedEnvelope {
  _v: 2;
  _rz: string;
  _h: string;
}

const SHIELD_SEED = 0x5f3759df;

function getRandomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
    return bytes;
  }
  for (let i = 0; i < length; i++) {
    bytes[i] = Math.floor(Math.random() * 256);
  }
  return bytes;
}

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function hexToBytes(hex: string): Uint8Array | null {
  if (!hex || hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) return null;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function fnv1a64Hex(bytes: Uint8Array, salt: number): string {
  let h1 = (0x811c9dc5 ^ salt) >>> 0;
  let h2 = (0x01000193 ^ (salt >>> 3)) >>> 0;
  for (let i = 0; i < bytes.length; i++) {
    h1 ^= bytes[i];
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= bytes[i] ^ ((i * 31) & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  const h3 = Math.imul(h1 ^ (h2 >>> 13), 0xc2b2ae35) >>> 0;
  const h4 = Math.imul(h2 ^ (h1 >>> 11), 0x27d4eb2f) >>> 0;
  return (
    h1.toString(16).padStart(8, '0') +
    h2.toString(16).padStart(8, '0') +
    h3.toString(16).padStart(8, '0') +
    h4.toString(16).padStart(8, '0')
  );
}

function deriveStreamByte(nonce: Uint8Array, index: number): number {
  const n0 = nonce[index & 7];
  const n1 = nonce[(index + 3) & 7];
  const n2 = nonce[(index + 5) & 7];
  let state = (SHIELD_SEED ^ ((n0 << 24) | (n1 << 16) | (n2 << 8) | (index & 0xff))) >>> 0;
  state = Math.imul(state ^ (state >>> 15), 0x2c1b3c6d) >>> 0;
  state = Math.imul(state ^ (state >>> 12), 0x297a2d39) >>> 0;
  state = (state ^ (state >>> 15)) >>> 0;
  return (state ^ (index * 17)) & 0xff;
}

export function isShieldedEnvelope(value: unknown): value is ShieldedEnvelope {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const obj = value as Record<string, unknown>;
  return (
    obj._v === 2 &&
    typeof obj._rz === 'string' &&
    typeof obj._h === 'string' &&
    obj._rz.length >= 16 &&
    obj._h.length === 32
  );
}

export function encodeShieldedPayload(data: unknown): ShieldedEnvelope {
  const json = JSON.stringify(data ?? null);
  const plain = new TextEncoder().encode(json);
  const nonce = getRandomBytes(8);
  const packed = new Uint8Array(8 + plain.length);
  packed.set(nonce, 0);
  for (let i = 0; i < plain.length; i++) {
    packed[8 + i] = plain[i] ^ deriveStreamByte(nonce, i);
  }
  const digest = fnv1a64Hex(packed, SHIELD_SEED);
  return {
    _v: 2,
    _rz: bytesToHex(packed),
    _h: digest,
  };
}

export function decodeShieldedPayload<T = unknown>(envelope: unknown): T | null {
  if (!isShieldedEnvelope(envelope)) return null;
  const packed = hexToBytes(envelope._rz);
  if (!packed || packed.length < 8) return null;
  const expectedDigest = fnv1a64Hex(packed, SHIELD_SEED);
  if (expectedDigest !== envelope._h.toLowerCase()) return null;

  const nonce = packed.subarray(0, 8);
  const plain = new Uint8Array(packed.length - 8);
  for (let i = 0; i < plain.length; i++) {
    plain[i] = packed[8 + i] ^ deriveStreamByte(nonce, i);
  }
  try {
    const json = new TextDecoder().decode(plain);
    return JSON.parse(json) as T;
  } catch {
    return null;
  }
}
