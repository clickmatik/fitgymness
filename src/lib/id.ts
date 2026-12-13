import { randomUUID } from 'expo-crypto';

/** Stable client-generated identifier (UUID v4). Used as primary key locally and on the server. */
export function newId(): string {
  return randomUUID();
}
