import 'expo-sqlite/localStorage/install';

import { AESEncryptionKey, AESKeySize, AESSealedData, aesDecryptAsync, aesEncryptAsync } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { createEncryptedStorage, type Cipher, type SessionStorage } from './encryptedStorage';

/**
 * Storage for the Supabase auth session.
 * - iOS/Android: AES-256-GCM (expo-crypto) with the key in the Keychain / Android
 *   Keystore (expo-secure-store), readable after first unlock and never included in
 *   backups or moved to another device. Ciphertext stays in expo-sqlite localStorage.
 * - Web: the browser has no secure key store; the session stays in localStorage
 *   (same as Supabase's default for the web). The web build is a development aid.
 */
const KEYCHAIN_OPTIONS: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };

const importedKeys = new Map<string, Promise<AESEncryptionKey>>();
function importKey(keyBase64: string): Promise<AESEncryptionKey> {
  let key = importedKeys.get(keyBase64);
  if (!key) {
    key = AESEncryptionKey.import(keyBase64, 'base64') as Promise<AESEncryptionKey>;
    importedKeys.set(keyBase64, key);
  }
  return key;
}

const expoCipher: Cipher = {
  async generateKey() {
    const key = await AESEncryptionKey.generate(AESKeySize.AES256);
    return key.encoded('base64');
  },
  async encrypt(plaintext, keyBase64, additionalData) {
    const sealed = await aesEncryptAsync(plaintext, await importKey(keyBase64), { additionalData });
    return sealed.combined('base64');
  },
  async decrypt(sealedBase64, keyBase64, additionalData) {
    const sealed = AESSealedData.fromCombined(sealedBase64);
    return aesDecryptAsync(sealed, await importKey(keyBase64), { additionalData });
  },
};

function createSessionStorage(): SessionStorage {
  if (Platform.OS === 'web') {
    return {
      getItem: async (k) => localStorage.getItem(k),
      setItem: async (k, v) => localStorage.setItem(k, v),
      removeItem: async (k) => localStorage.removeItem(k),
    };
  }
  return createEncryptedStorage({
    plain: localStorage,
    keys: {
      get: (name) => SecureStore.getItemAsync(name, KEYCHAIN_OPTIONS),
      set: (name, value) => SecureStore.setItemAsync(name, value, KEYCHAIN_OPTIONS),
    },
    cipher: expoCipher,
  });
}

export const sessionStorage: SessionStorage = createSessionStorage();
