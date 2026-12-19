import { cleanPhotoNote, comparePair, photosByDate, toggleSelection, type ProgressPhoto } from '../photos';

const photo = (id: string, takenOn: string, pose: ProgressPhoto['pose'] = 'front', createdAt = `${takenOn}T10:00:00Z`): ProgressPhoto => ({ id, takenOn, pose, fileName: `${id}.jpg`, note: null, createdAt });

describe('progress photos', () => {
  it('cleans notes', () => {
    expect(cleanPhotoNote('  ')).toEqual({ ok: true, note: null });
    expect(cleanPhotoNote(' Semana 4 ')).toEqual({ ok: true, note: 'Semana 4' });
    expect(cleanPhotoNote('x'.repeat(201))).toEqual({ ok: false });
  });

  it('groups by date, newest first, poses in order', () => {
    const groups = photosByDate([photo('a', '2026-12-01', 'side'), photo('b', '2026-12-19'), photo('c', '2026-12-01', 'front')]);
    expect(groups.map((g) => [g.date, g.photos.map((p) => p.id)])).toEqual([
      ['2026-12-19', ['b']],
      ['2026-12-01', ['c', 'a']],
    ]);
  });

  it('compares oldest left, with the days between', () => {
    const r = comparePair(photo('new', '2026-12-19'), photo('old', '2026-11-19'));
    expect([r.before.id, r.after.id, r.days]).toEqual(['old', 'new', 30]);
  });

  it('keeps at most two selected', () => {
    expect(toggleSelection([], 'a')).toEqual(['a']);
    expect(toggleSelection(['a', 'b'], 'c')).toEqual(['b', 'c']);
    expect(toggleSelection(['a', 'b'], 'a')).toEqual(['b']);
  });
});
