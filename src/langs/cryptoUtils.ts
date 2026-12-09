// Pure TypeScript synchronous SHA-256, HMAC-SHA256, Base64/Base64URL, XOR, and JWT utilities
// Works identically in browser and Node without async SubtleCrypto friction.

const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function utf8ToBytes(str: string): Uint8Array {
  return new TextEncoder().encode(str);
}

function bytesToUtf8(bytes: Uint8Array): string {
  return new TextDecoder().decode(bytes);
}

export function sha256Bytes(data: Uint8Array): Uint8Array {
  const bitLen = data.length * 8;
  const padLen = ((data.length + 9 + 63) >> 6) << 6;
  const padded = new Uint8Array(padLen);
  padded.set(data);
  padded[data.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(padLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  for (let offset = 0; offset < padLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^ ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^ (w[i - 15] >>> 3);
      const s1 = ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^ ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g; g = f; f = e; e = (d + temp1) >>> 0;
      d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
  }

  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  outView.setUint32(0, h0, false);
  outView.setUint32(4, h1, false);
  outView.setUint32(8, h2, false);
  outView.setUint32(12, h3, false);
  outView.setUint32(16, h4, false);
  outView.setUint32(20, h5, false);
  outView.setUint32(24, h6, false);
  outView.setUint32(28, h7, false);
  return out;
}

export function bytesToHex(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i++) {
    s += bytes[i].toString(16).padStart(2, '0');
  }
  return s;
}

export function hexToBytes(hex: string): Uint8Array {
  const clean = hex.replace(/[^0-9a-fA-F]/g, '');
  const len = Math.floor(clean.length / 2);
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function sha256(input: string): string {
  return bytesToHex(sha256Bytes(utf8ToBytes(input)));
}

export function hmacSha256(key: string, data: string): string {
  const blockSize = 64;
  let keyBytes = utf8ToBytes(key);
  if (keyBytes.length > blockSize) {
    keyBytes = sha256Bytes(keyBytes);
  }
  const oKeyPad = new Uint8Array(blockSize);
  const iKeyPad = new Uint8Array(blockSize);
  for (let i = 0; i < blockSize; i++) {
    const kb = i < keyBytes.length ? keyBytes[i] : 0;
    oKeyPad[i] = kb ^ 0x5c;
    iKeyPad[i] = kb ^ 0x36;
  }
  const msgBytes = utf8ToBytes(data);
  const inner = new Uint8Array(blockSize + msgBytes.length);
  inner.set(iKeyPad);
  inner.set(msgBytes, blockSize);
  const innerHash = sha256Bytes(inner);

  const outer = new Uint8Array(blockSize + innerHash.length);
  outer.set(oKeyPad);
  outer.set(innerHash, blockSize);
  return bytesToHex(sha256Bytes(outer));
}

export function xorBytes(bytes: Uint8Array, key: Uint8Array): Uint8Array {
  if (key.length === 0) return new Uint8Array(bytes);
  const out = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) {
    out[i] = bytes[i] ^ key[i % key.length];
  }
  return out;
}

const B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function base64EncodeBytes(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const tri = (b0 << 16) | (b1 << 8) | b2;
    out += B64_CHARS[(tri >> 18) & 63];
    out += B64_CHARS[(tri >> 12) & 63];
    out += i + 1 < bytes.length ? B64_CHARS[(tri >> 6) & 63] : '=';
    out += i + 2 < bytes.length ? B64_CHARS[tri & 63] : '=';
  }
  return out;
}

export function base64DecodeBytes(b64: string): Uint8Array {
  const clean = b64.replace(/[\r\n\s]/g, '').replace(/-/g, '+').replace(/_/g, '/');
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(clean)) {
    throw new Error('Invalid base64 input');
  }
  // Padding is only valid when it completes a 4-character group.
  if (clean.includes('=') && clean.length % 4 !== 0) {
    throw new Error('Invalid base64 padding');
  }
  // A single leftover character cannot be completed by padding.
  if (clean.replace(/=+$/, '').length % 4 === 1) {
    throw new Error('Invalid base64 length');
  }
  const padded = clean + '='.repeat((4 - (clean.length % 4)) % 4);
  const len = padded.length;
  let padCount = 0;
  if (padded.endsWith('==')) padCount = 2;
  else if (padded.endsWith('=')) padCount = 1;
  const outLen = Math.max(0, (len / 4) * 3 - padCount);
  const out = new Uint8Array(outLen);
  let ptr = 0;
  for (let i = 0; i < len; i += 4) {
    const c0 = B64_CHARS.indexOf(padded[i]);
    const c1 = B64_CHARS.indexOf(padded[i + 1]);
    const c2 = padded[i + 2] === '=' ? 0 : B64_CHARS.indexOf(padded[i + 2]);
    const c3 = padded[i + 3] === '=' ? 0 : B64_CHARS.indexOf(padded[i + 3]);
    const tri = (c0 << 18) | (c1 << 12) | (c2 << 6) | c3;
    if (ptr < outLen) out[ptr++] = (tri >> 16) & 255;
    if (ptr < outLen) out[ptr++] = (tri >> 8) & 255;
    if (ptr < outLen) out[ptr++] = tri & 255;
  }
  return out;
}

export function base64Encode(str: string): string {
  return base64EncodeBytes(utf8ToBytes(str));
}

export function base64Decode(b64: string): string {
  return bytesToUtf8(base64DecodeBytes(b64));
}

function base64UrlEncode(str: string): string {
  return base64Encode(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function parseJwt<T = Record<string, unknown>>(token: string): {
  header: Record<string, unknown>;
  payload: T;
  signature: string;
} {
  const parts = token.trim().split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed JWT: expected 3 dot-separated segments');
  }
  const decodeSegment = (segment: string, label: string): unknown => {
    try {
      return JSON.parse(base64Decode(segment));
    } catch {
      throw new Error(`Malformed JWT: ${label} is not valid base64-encoded JSON`);
    }
  };
  const header = decodeSegment(parts[0], 'header');
  if (typeof header !== 'object' || header === null || Array.isArray(header)) {
    throw new Error('Malformed JWT: header must be a JSON object');
  }
  const payload = decodeSegment(parts[1], 'payload') as T;
  return { header: header as Record<string, unknown>, payload, signature: parts[2] };
}

export function signJwt(
  header: Record<string, unknown>,
  payload: Record<string, unknown>,
  secret: string,
): string {
  const h = base64UrlEncode(JSON.stringify(header));
  const p = base64UrlEncode(JSON.stringify(payload));
  const sigHex = hmacSha256(secret, `${h}.${p}`);
  const sigB64Url = base64EncodeBytes(hexToBytes(sigHex))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  return `${h}.${p}.${sigB64Url}`;
}

export function verifyJwt(token: string, secret: string): boolean {
  try {
    const parts = token.trim().split('.');
    if (parts.length !== 3) return false;
    const sigHex = hmacSha256(secret, `${parts[0]}.${parts[1]}`);
    const expected = base64EncodeBytes(hexToBytes(sigHex))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    return parts[2] === expected;
  } catch {
    return false;
  }
}

export const xor = xorBytes;
