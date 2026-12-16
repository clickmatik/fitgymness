/**
 * Encrypted key-value storage for the auth session (tokens).
 *
 * Values are encrypted with AES-256-GCM before they reach the app's local
 * storage; the key lives in the OS keychain/keystore, never next to the data.
 * Each value is bound to its storage name (GCM additional data), so a ciphertext
 * cannot be swapped to another name. Pure: platform pieces are injected, so the
 * logic is unit-tested with Node's WebCrypto.
 *
 * Failure policy (fail closed, never lose the user in a loop):
 * - a value that cannot be decrypted (key lost after a restore to a new phone,
 *   tampering) is deleted and reported as "no session": the user signs in again;
 * - a plaintext value written by an older app version is returned once and
 *   re-written encrypted (no sign-out on update);
 * - if encryption is unavailable, nothing is persisted in plaintext: the session
 *   stays in memory only.
 */

export const ENCRYPTED_PREFIX = 'enc:v1:';

/** Synchronous plain store for the ciphertext (expo-sqlite localStorage in the app). */
export interface PlainStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** Secret store for the encryption key (OS keychain / keystore). */
export interface KeyStore {
  get(name: string): Promise<string | null>;
  set(name: string, value: string): Promise<void>;
}

/** AES-GCM primitives. Keys and ciphertexts are base64 strings. */
export interface Cipher {
  generateKey(): Promise<string>;
  encrypt(plaintext: Uint8Array, keyBase64: string, additionalData: Uint8Array): Promise<string>;
  decrypt(sealedBase64: string, keyBase64: string, additionalData: Uint8Array): Promise<Uint8Array>;
}

export interface SessionStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

export const SESSION_KEY_NAME = 'fitgymness.session-key.v1';

export function createEncryptedStorage(deps: { plain: PlainStore; keys: KeyStore; cipher: Cipher }): SessionStorage {
  const { plain, keys, cipher } = deps;
  let keyPromise: Promise<string> | null = null;

  /** One key per install; concurrent callers share the same promise (no double generation). */
  const getKey = (): Promise<string> => {
    if (!keyPromise) {
      keyPromise = (async () => {
        const existing = await keys.get(SESSION_KEY_NAME);
        if (existing) return existing;
        const created = await cipher.generateKey();
        await keys.set(SESSION_KEY_NAME, created);
        return created;
      })();
      keyPromise.catch(() => {
        keyPromise = null; // retry next time
      });
    }
    return keyPromise;
  };

  const write = async (name: string, value: string): Promise<void> => {
    try {
      const sealed = await cipher.encrypt(utf8Encode(value), await getKey(), utf8Encode(name));
      plain.setItem(name, ENCRYPTED_PREFIX + sealed);
    } catch {
      // Fail closed: never fall back to plaintext. Drop any older copy too.
      plain.removeItem(name);
    }
  };

  return {
    async getItem(name) {
      const stored = plain.getItem(name);
      if (stored == null) return null;
      if (!stored.startsWith(ENCRYPTED_PREFIX)) {
        // Written by an older version in plaintext: migrate in place.
        await write(name, stored);
        return stored;
      }
      try {
        const bytes = await cipher.decrypt(stored.slice(ENCRYPTED_PREFIX.length), await getKey(), utf8Encode(name));
        return utf8Decode(bytes);
      } catch {
        plain.removeItem(name);
        return null;
      }
    },
    setItem: write,
    async removeItem(name) {
      plain.removeItem(name);
    },
  };
}

/** UTF-8 encode without relying on TextEncoder (not guaranteed on every JS engine). */
export function utf8Encode(text: string): Uint8Array {
  const out: number[] = [];
  for (let i = 0; i < text.length; i++) {
    let cp = text.charCodeAt(i);
    if (cp >= 0xd800 && cp <= 0xdbff && i + 1 < text.length) {
      const next = text.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        cp = 0x10000 + ((cp - 0xd800) << 10) + (next - 0xdc00);
        i++;
      }
    }
    if (cp >= 0xd800 && cp <= 0xdfff) cp = 0xfffd; // lone surrogate
    if (cp < 0x80) out.push(cp);
    else if (cp < 0x800) out.push(0xc0 | (cp >> 6), 0x80 | (cp & 63));
    else if (cp < 0x10000) out.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
    else out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
  }
  return Uint8Array.from(out);
}

/** UTF-8 decode (input produced by utf8Encode after a successful, authenticated decrypt). */
export function utf8Decode(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; ) {
    const b = bytes[i] as number;
    let cp: number;
    if (b < 0x80) {
      cp = b;
      i += 1;
    } else if (b >= 0xf0) {
      cp = ((b & 7) << 18) | (((bytes[i + 1] as number) & 63) << 12) | (((bytes[i + 2] as number) & 63) << 6) | ((bytes[i + 3] as number) & 63);
      i += 4;
    } else if (b >= 0xe0) {
      cp = ((b & 15) << 12) | (((bytes[i + 1] as number) & 63) << 6) | ((bytes[i + 2] as number) & 63);
      i += 3;
    } else {
      cp = ((b & 31) << 6) | ((bytes[i + 1] as number) & 63);
      i += 2;
    }
    out += String.fromCodePoint(cp);
  }
  return out;
}
