import { base64UrlDecode, base64UrlEncode } from '../base64url';
import { utf8Encode } from '../encryptedStorage';

describe('base64url', () => {
  it('matches RFC 4648 vectors (url alphabet, no padding)', () => {
    const vectors: [string, string][] = [['', ''], ['f', 'Zg'], ['fo', 'Zm8'], ['foo', 'Zm9v'], ['foob', 'Zm9vYg'], ['fooba', 'Zm9vYmE'], ['foobar', 'Zm9vYmFy']];
    for (const [plain, encoded] of vectors) {
      expect(base64UrlEncode(utf8Encode(plain))).toBe(encoded);
      expect(Array.from(base64UrlDecode(encoded)!)).toEqual(Array.from(utf8Encode(plain)));
    }
    expect(base64UrlEncode(Uint8Array.from([0xfb, 0xff]))).toBe('-_8');
  });
  it('round-trips arbitrary bytes and rejects invalid text', () => {
    const bytes = Uint8Array.from({ length: 257 }, (_, i) => (i * 37) % 256);
    expect(Array.from(base64UrlDecode(base64UrlEncode(bytes))!)).toEqual(Array.from(bytes));
    expect(base64UrlDecode('ab+c')).toBeNull();
    expect(base64UrlDecode('abcde')).toBeNull();
  });
});
