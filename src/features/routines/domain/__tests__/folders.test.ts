import { folderKey, folderNames, groupByFolder, normalizeFolderName, resolveFolderName } from '../folders';

const r = (id: string, folder: string) => ({ id, folder });

describe('normalizeFolderName', () => {
  it('trims, collapses spaces and caps at 40', () => {
    expect(normalizeFolderName('  Tren   superior ')).toBe('Tren superior');
    expect(normalizeFolderName('x'.repeat(50))).toHaveLength(40);
    expect(normalizeFolderName(`${'x'.repeat(39)}  y`)).toBe('x'.repeat(39));
    expect(normalizeFolderName('   ')).toBe('');
    expect(normalizeFolderName(null)).toBe('');
  });
  it('treats case and accents as the same folder', () => {
    expect(folderKey(' Piérna ')).toBe(folderKey('pierna'));
  });
});

describe('folderNames and resolveFolderName', () => {
  it('lists distinct names alphabetically', () => {
    expect(folderNames([r('1', 'Torso'), r('2', ''), r('3', 'pierna'), r('4', 'Pierna'), r('5', 'Ábdomen')], 'es')).toEqual(['Ábdomen', 'pierna', 'Torso']);
  });
  it('reuses the existing spelling', () => {
    expect(resolveFolderName(' PIERNA ', ['Pierna', 'Torso'])).toBe('Pierna');
    expect(resolveFolderName('Brazos', ['Pierna'])).toBe('Brazos');
    expect(resolveFolderName('  ', ['Pierna'])).toBe('');
  });
});

describe('groupByFolder', () => {
  it('groups by folder, keeps order inside, unfiled last', () => {
    const groups = groupByFolder([r('a', ''), r('b', 'Torso'), r('c', 'Pierna'), r('d', 'torso'), r('e', '  ')], 'es');
    expect(groups.map((g) => [g.folder, g.routines.map((x) => x.id)])).toEqual([
      ['Pierna', ['c']],
      ['Torso', ['b', 'd']],
      ['', ['a', 'e']],
    ]);
  });
  it('returns a single unfiled group when no folder is used, and nothing for no routines', () => {
    expect(groupByFolder([r('a', ''), r('b', '')]).map((g) => g.folder)).toEqual(['']);
    expect(groupByFolder([])).toEqual([]);
  });
});
