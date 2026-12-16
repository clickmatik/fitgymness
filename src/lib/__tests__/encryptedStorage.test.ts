/**
 * @jest-environment node
 */
import { createEncryptedStorage, ENCRYPTED_PREFIX, SESSION_KEY_NAME, utf8Decode, utf8Encode, type Cipher, type PlainStore } from '../encryptedStorage';

// Node's built-in WebCrypto (global `crypto` in the node test environment).
const webcrypto = globalThis.crypto;
const subtle = webcrypto.subtle;
const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/** Real AES-256-GCM (12-byte IV prepended, 16-byte tag appended), like expo-crypto's combined format. */
const nodeCipher: Cipher = {
  async generateKey() {
    return b64(webcrypto.getRandomValues(new Uint8Array(32)));
  },
  async encrypt(plaintext, keyB64, aad) {
    const key = await subtle.importKey('raw', unb64(keyB64), 'AES-GCM', false, ['encrypt']);
    const iv = webcrypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new Uint8Array(aad) }, key, new Uint8Array(plaintext)));
    const out = new Uint8Array(iv.length + ct.length);
    out.set(iv);
    out.set(ct, iv.length);
    return b64(out);
  },
  async decrypt(sealedB64, keyB64, aad) {
    const key = await subtle.importKey('raw', unb64(keyB64), 'AES-GCM', false, ['decrypt']);
    const sealed = unb64(sealedB64);
    return new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: sealed.slice(0, 12), additionalData: new Uint8Array(aad) }, key, sealed.slice(12)));
  },
};

function memoryPlain(): PlainStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
}

function memoryKeys() {
  const data = new Map<string, string>();
  let gets = 0;
  return {
    data,
    gets: () => gets,
    get: async (k: string) => {
      gets++;
      return data.get(k) ?? null;
    },
    set: async (k: string, v: string) => void data.set(k, v),
  };
}

const SESSION = JSON.stringify({ access_token: 'eyJ.secret.token', refresh_token: 'r3fr3sh', user: { email: 'josé@example.test', name: 'Ñandú 💪' } });

describe('createEncryptedStorage', () => {
  it('round-trips and never stores the token in plaintext', async () => {
    const plain = memoryPlain();
    const keys = memoryKeys();
    const store = createEncryptedStorage({ plain, keys, cipher: nodeCipher });
    await store.setItem('sb-auth', SESSION);
    const raw = plain.data.get('sb-auth') ?? '';
    expect(raw.startsWith(ENCRYPTED_PREFIX)).toBe(true);
    expect(raw).not.toContain('secret');
    expect(raw).not.toContain('r3fr3sh');
    expect(keys.data.get(SESSION_KEY_NAME)).toHaveLength(44); // 32 bytes, base64
    expect(await store.getItem('sb-auth')).toBe(SESSION);
    await store.removeItem('sb-auth');
    expect(await store.getItem('sb-auth')).toBeNull();
  });

  it('reuses one key across instances and concurrent calls', async () => {
    const plain = memoryPlain();
    const keys = memoryKeys();
    let generated = 0;
    const counting: Cipher = { ...nodeCipher, generateKey: async () => (generated++, nodeCipher.generateKey()) };
    const store = createEncryptedStorage({ plain, keys, cipher: counting });
    await Promise.all([store.setItem('a', '1'), store.setItem('b', '2'), store.getItem('a')]);
    expect(generated).toBe(1);
    const again = createEncryptedStorage({ plain, keys, cipher: counting });
    expect(await again.getItem('b')).toBe('2');
    expect(generated).toBe(1);
  });

  it('migrates a plaintext session from an older version without signing out', async () => {
    const plain = memoryPlain();
    plain.data.set('sb-auth', SESSION);
    const store = createEncryptedStorage({ plain, keys: memoryKeys(), cipher: nodeCipher });
    expect(await store.getItem('sb-auth')).toBe(SESSION);
    expect(plain.data.get('sb-auth')?.startsWith(ENCRYPTED_PREFIX)).toBe(true);
    expect(await store.getItem('sb-auth')).toBe(SESSION);
  });

  it('treats an undecryptable value (lost key, tampering, swapped name) as no session and deletes it', async () => {
    const plain = memoryPlain();
    const keys = memoryKeys();
    const store = createEncryptedStorage({ plain, keys, cipher: nodeCipher });
    await store.setItem('a', SESSION);

    // Swapped to another name: additional data no longer matches.
    plain.data.set('b', plain.data.get('a') ?? '');
    expect(await store.getItem('b')).toBeNull();
    expect(plain.data.has('b')).toBe(false);

    // Tampered ciphertext.
    const raw = plain.data.get('a') ?? '';
    const bytes = unb64(raw.slice(ENCRYPTED_PREFIX.length));
    bytes[20] = (bytes[20] as number) ^ 1;
    plain.data.set('a', ENCRYPTED_PREFIX + b64(bytes));
    expect(await store.getItem('a')).toBeNull();

    // Key lost (e.g. restored to a new phone): a fresh store with an empty keychain.
    await store.setItem('a', SESSION);
    const restored = createEncryptedStorage({ plain, keys: memoryKeys(), cipher: nodeCipher });
    expect(await restored.getItem('a')).toBeNull();
    expect(plain.data.has('a')).toBe(false);
  });

  it('fails closed: never writes plaintext when encryption is unavailable', async () => {
    const plain = memoryPlain();
    plain.data.set('sb-auth', 'old plaintext');
    const broken: Cipher = { ...nodeCipher, encrypt: async () => Promise.reject(new Error('no AES')) };
    const store = createEncryptedStorage({ plain, keys: memoryKeys(), cipher: broken });
    await store.setItem('sb-auth', SESSION);
    expect(plain.data.has('sb-auth')).toBe(false);
  });

  it('retries key loading after a keychain error', async () => {
    const plain = memoryPlain();
    const keys = memoryKeys();
    let fail = true;
    const flaky = { ...keys, get: async (k: string) => (fail ? Promise.reject(new Error('locked')) : keys.get(k)) };
    const store = createEncryptedStorage({ plain, keys: flaky, cipher: nodeCipher });
    await store.setItem('a', '1');
    expect(plain.data.has('a')).toBe(false);
    fail = false;
    await store.setItem('a', '1');
    expect(await store.getItem('a')).toBe('1');
  });
});

describe('utf8', () => {
  it('matches the platform encoder for ASCII, accents, emoji and lone surrogates', () => {
    for (const s of ['', 'abc', 'josé Ñandú', '💪🏽 WIN YOURSELF.', 'a\ud800b']) {
      expect(Array.from(utf8Encode(s))).toEqual(Array.from(new TextEncoder().encode(s)));
      expect(utf8Decode(utf8Encode(s))).toBe(new TextDecoder().decode(new TextEncoder().encode(s)));
    }
  });
});
