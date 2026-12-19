import { create } from 'zustand';

import { getDb } from '@/db/client';

import { PhotoLimitError, PhotoRepository } from '../data/photoRepository';
import { deletePhotoFile, storePhoto } from '../data/photoStorage';
import type { PhotoPose, ProgressPhoto } from '../domain/photos';

let repoPromise: Promise<PhotoRepository> | null = null;
export function getPhotoRepository(): Promise<PhotoRepository> {
  if (!repoPromise) {
    repoPromise = getDb().then((db) => new PhotoRepository(db));
    repoPromise.catch(() => {
      repoPromise = null;
    });
  }
  return repoPromise;
}

export type AddPhotoResult = { ok: true } | { ok: false; reason: 'limit' | 'error' };

interface PhotoState {
  photos: ProgressPhoto[];
  loaded: boolean;
  error: boolean;
  refresh: () => Promise<void>;
  add: (sourceUri: string, takenOn: string, pose: PhotoPose, note: string | null) => Promise<AddPhotoResult>;
  remove: (id: string) => Promise<boolean>;
}

export const usePhotoStore = create<PhotoState>()((set, get) => ({
  photos: [],
  loaded: false,
  error: false,
  refresh: async () => {
    try {
      set({ photos: await (await getPhotoRepository()).list(), loaded: true, error: false });
    } catch {
      set({ loaded: true, error: true });
    }
  },
  add: async (sourceUri, takenOn, pose, note) => {
    let fileName: string | null = null;
    try {
      const repo = await getPhotoRepository();
      const id = repo.newPhotoId();
      fileName = await storePhoto(sourceUri, id);
      await repo.add({ id, takenOn, pose, fileName, note });
      await get().refresh();
      return { ok: true };
    } catch (e) {
      if (fileName) deletePhotoFile(fileName);
      return { ok: false, reason: e instanceof PhotoLimitError ? 'limit' : 'error' };
    }
  },
  remove: async (id) => {
    try {
      const fileName = await (await getPhotoRepository()).remove(id);
      if (fileName) deletePhotoFile(fileName);
      await get().refresh();
      return true;
    } catch {
      return false;
    }
  },
}));
