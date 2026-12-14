/**
 * Webpack alias target for `uint8-util` (which `parse-torrent` uses only to
 * SHA-1 the torrent `info` dictionary).
 *
 * The upstream browser build captures `crypto.subtle` at module load and
 * throws "no web crypto support" when it is missing. `crypto.subtle` only
 * exists in secure contexts (HTTPS or localhost), so adding a `.torrent`
 * file in the WebUI over plain HTTP on a LAN address (the normal Docker /
 * NAS setup, and the Safari case in upstream issues #1309/#1340) silently
 * failed even though the file picker itself worked.
 *
 * This shim delegates to the real SubtleCrypto implementation whenever it
 * exists and falls back to the pure-JS SHA-1 below when it does not, which
 * keeps `parse-torrent` working on insecure origins. Everything else is
 * re-exported unchanged from the upstream browser build.
 */

// @ts-expect-error direct file import so the `uint8-util` webpack alias cannot recurse
import { hash as subtleHash, arr2hex, arr2base } from '../../node_modules/uint8-util/browser.js';

// @ts-expect-error direct file import, see above
export { arr2text, text2arr, arr2base, base2arr, bin2hex, hex2bin, randomBytes, alphabet, arr2hex, hex2arr, concat, equal } from '../../node_modules/uint8-util/browser.js';

function rotateLeft(value: number, bits: number): number {
  return ((value << bits) | (value >>> (32 - bits))) >>> 0;
}

function sha1(data: Uint8Array): Uint8Array {
  const bitLength = data.length * 8;
  const paddedLength = (((data.length + 9) + 63) & ~63);
  const padded = new Uint8Array(paddedLength);
  padded.set(data);
  padded[data.length] = 0x80;
  const view = new DataView(padded.buffer);
  // 64-bit big-endian bit length (messages here are far below 2^32 bits,
  // but write both halves to stay correct for any input size)
  view.setUint32(paddedLength - 8, Math.floor(bitLength / 0x100000000));
  view.setUint32(paddedLength - 4, bitLength >>> 0);

  let h0 = 0x67452301;
  let h1 = 0xefcdab89;
  let h2 = 0x98badcfe;
  let h3 = 0x10325476;
  let h4 = 0xc3d2e1f0;

  const words = new Uint32Array(80);

  for (let chunk = 0; chunk < paddedLength; chunk += 64) {
    for (let i = 0; i < 16; i++) {
      words[i] = view.getUint32(chunk + i * 4);
    }
    for (let i = 16; i < 80; i++) {
      words[i] = rotateLeft(words[i - 3] ^ words[i - 8] ^ words[i - 14] ^ words[i - 16], 1);
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;

    for (let i = 0; i < 80; i++) {
      let f: number;
      let k: number;
      if (i < 20) {
        f = (b & c) | (~b & d);
        k = 0x5a827999;
      } else if (i < 40) {
        f = b ^ c ^ d;
        k = 0x6ed9eba1;
      } else if (i < 60) {
        f = (b & c) | (b & d) | (c & d);
        k = 0x8f1bbcdc;
      } else {
        f = b ^ c ^ d;
        k = 0xca62c1d6;
      }
      const temp = (rotateLeft(a, 5) + f + e + k + words[i]) >>> 0;
      e = d;
      d = c;
      c = rotateLeft(b, 30);
      b = a;
      a = temp;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
  }

  const out = new Uint8Array(20);
  const outView = new DataView(out.buffer);
  outView.setUint32(0, h0);
  outView.setUint32(4, h1);
  outView.setUint32(8, h2);
  outView.setUint32(12, h3);
  outView.setUint32(16, h4);
  return out;
}

export const hash = async (data: Uint8Array | string, format?: string, algo = 'sha-1'): Promise<any> => {
  const subtle = (globalThis.crypto as any)?.subtle || (globalThis.crypto as any)?.webkitSubtle;
  if (subtle) {
    return subtleHash(data, format, algo);
  }
  const normalized = algo.replace('sha-', 'sha');
  if (normalized !== 'sha1') {
    throw new Error(`no web crypto support for ${algo} on insecure origins`);
  }
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  const out = sha1(bytes);
  if (format === 'hex') return arr2hex(out);
  if (format === 'base64') return arr2base(out);
  return out;
};
