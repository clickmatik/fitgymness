import type { Db } from '@/db/types';
import { newId as defaultNewId } from '@/lib/id';
import { nowIso as defaultNowIso } from '@/lib/time';

import { isPhotoPose, PHOTOS_MAX, type PhotoPose, type ProgressPhoto } from '../domain/photos';

interface Row {
  id: string;
  taken_on: string;
  pose: string;
  file_name: string;
  note: string | null;
  created_at: string;
}

const map = (r: Row): ProgressPhoto => ({ id: r.id, takenOn: r.taken_on, pose: isPhotoPose(r.pose) ? r.pose : 'other', fileName: r.file_name, note: r.note, createdAt: r.created_at });

export class PhotoLimitError extends Error {}

/** Local (SQLite) list of progress photos. Only metadata: the image file is handled by photoStorage. Device-only. */
export class PhotoRepository {
  private readonly newId: () => string;
  private readonly nowIso: () => string;

  constructor(
    private readonly db: Db,
    deps: { newId?: () => string; nowIso?: () => string } = {},
  ) {
    this.newId = deps.newId ?? defaultNewId;
    this.nowIso = deps.nowIso ?? defaultNowIso;
  }

  newPhotoId(): string {
    return this.newId();
  }

  async list(): Promise<ProgressPhoto[]> {
    const rows = await this.db.getAllAsync<Row>(`SELECT id, taken_on, pose, file_name, note, created_at FROM progress_photos ORDER BY taken_on DESC, created_at DESC`, []);
    return rows.map(map);
  }

  async add(photo: { id: string; takenOn: string; pose: PhotoPose; fileName: string; note: string | null }): Promise<void> {
    const count = await this.db.getFirstAsync<{ n: number }>(`SELECT COUNT(*) AS n FROM progress_photos`, []);
    if ((count?.n ?? 0) >= PHOTOS_MAX) throw new PhotoLimitError();
    await this.db.runAsync(`INSERT INTO progress_photos (id, taken_on, pose, file_name, note, created_at) VALUES (?, ?, ?, ?, ?, ?)`, [
      photo.id,
      photo.takenOn,
      photo.pose,
      photo.fileName,
      photo.note,
      this.nowIso(),
    ]);
  }

  /** Removes the row and returns its file name so the caller can delete the image. */
  async remove(id: string): Promise<string | null> {
    const row = await this.db.getFirstAsync<{ file_name: string }>(`SELECT file_name FROM progress_photos WHERE id = ?`, [id]);
    await this.db.runAsync(`DELETE FROM progress_photos WHERE id = ?`, [id]);
    return row?.file_name ?? null;
  }
}
