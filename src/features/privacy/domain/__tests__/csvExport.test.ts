import { csvFormatFor, diaryCsv, exportFileNameFor, toCsv, workoutSetsCsv, type CsvTranslations } from '../csvExport';
import { buildExport, type ExportRows } from '../exportData';

const T = '2026-12-14T18:30:00.000Z';
const ES = csvFormatFor('es-ES');
const EN = csvFormatFor('en');
const labels = { yes: 'Sí', no: 'No' };

const tr: CsvTranslations = {
  ...labels,
  setHeader: { date: 'Fecha', startedAt: 'Inicio', workout: 'Entrenamiento', exercise: 'Ejercicio', exerciseId: 'ID ejercicio', setNumber: 'Serie', setType: 'Tipo', weightKg: 'Peso (kg)', reps: 'Reps', durationSeconds: 'Duración (s)', distanceMeters: 'Distancia (m)', rir: 'RIR', rpe: 'RPE', side: 'Lado', completed: 'Hecha' },
  diaryHeader: { date: 'Fecha', meal: 'Comida', food: 'Alimento', amountG: 'Cantidad (g)', kcal: 'kcal', proteinG: 'Proteína (g)', carbsG: 'Hidratos (g)', fatG: 'Grasa (g)', source: 'Origen', openFoodFactsCode: 'Código Open Food Facts', ciqualCode: 'Código Ciqual' },
  setType: (s) => ({ warmup: 'Calentamiento', working: 'Efectiva' })[s] ?? s,
  side: (s) => ({ left: 'Izquierdo', right: 'Derecho' })[s] ?? s,
  meal: (m) => ({ breakfast: 'Desayuno', dinner: 'Cena' })[m] ?? m,
  source: (s) => (s === 'open_food_facts' ? 'Open Food Facts' : 'Manual'),
  localDate: (iso) => iso.slice(0, 10),
};

function data() {
  const rows: ExportRows = {
    sessions: [
      { id: 's1', name: 'Pecho; empuje', status: 'completed', started_at: T, ended_at: null, notes: '', routine_id: null, created_at: T, updated_at: T },
      { id: 's0', name: 'Borrador', status: 'discarded', started_at: '2026-12-01T10:00:00.000Z', ended_at: null, notes: '', routine_id: null, created_at: T, updated_at: T },
    ],
    workoutExercises: [
      { id: 'we1', session_id: 's1', exercise_id: 'barbell_bench_press', position: 0, notes: '' },
      { id: 'we0', session_id: 's0', exercise_id: 'push_up', position: 0, notes: '' },
    ],
    sets: [
      { id: 'x1', workout_exercise_id: 'we1', position: 0, set_type: 'warmup', weight_kg: 40, reps: 10, duration_seconds: null, distance_meters: null, rir: null, rpe: null, completed: 1, completed_at: T },
      { id: 'x2', workout_exercise_id: 'we1', position: 1, set_type: 'working', weight_kg: 82.5, reps: 5, duration_seconds: null, distance_meters: null, rir: 1.5, rpe: null, side: 'left', completed: 0, completed_at: null },
      { id: 'x0', workout_exercise_id: 'we0', position: 0, set_type: 'working', weight_kg: null, reps: 3, duration_seconds: null, distance_meters: null, rir: null, rpe: null, completed: 1, completed_at: T },
    ],
    routines: [],
    routineExercises: [],
    diary: [
      { id: 'd1', entry_date: '2026-12-14', meal: 'breakfast', name: 'Yogur "griego"', amount_g: 125, kcal: 129, protein_g: 4.9, carbs_g: 4.9, fat_g: 13.5, source: 'open_food_facts', external_id: '8480000205599', created_at: T, updated_at: T },
      { id: 'd2', entry_date: '2026-12-14', meal: 'dinner', name: '=HYPERLINK("http://x")', amount_g: null, kcal: null, protein_g: null, carbs_g: null, fat_g: null, source: 'manual', external_id: null, created_at: T, updated_at: T },
    ],
    favorites: [],
    customExercises: [],
  };
  return buildExport({
    exportedAt: T, appVersion: '1', about: '', account: null, profile: {}, settings: {}, nutritionGoals: {}, rows,
    exerciseName: (id) => (id === 'barbell_bench_press' ? 'Press de banca con barra' : null),
  });
}

describe('csvFormatFor', () => {
  it('uses ; and decimal comma for Spanish, , and point otherwise', () => {
    expect(ES).toEqual({ separator: ';', decimal: ',' });
    expect(EN).toEqual({ separator: ',', decimal: '.' });
  });
});

describe('toCsv', () => {
  it('starts with a BOM, uses CRLF and formats numbers per locale', () => {
    expect(toCsv(['a', 'b'], [[1.5, null]], ES, labels)).toBe('﻿a;b\r\n1,5;\r\n');
    expect(toCsv(['a', 'b'], [[1.5, true]], EN, labels)).toBe('﻿a,b\r\n1.5,Sí\r\n');
  });

  it('quotes separators, quotes and line breaks', () => {
    expect(toCsv(['x'], [['a;b'], ['say "hi"'], ['l1\nl2']], ES, labels).split('\r\n').slice(1, 4)).toEqual(['"a;b"', '"say ""hi"""', '"l1\nl2"']);
    expect(toCsv(['x'], [['a;b']], EN, labels).split('\r\n')[1]).toBe('a;b');
  });

  it('neutralises formulas in text cells but not numbers', () => {
    const lines = toCsv(['x'], [['=1+1'], ['+34 600'], ['-x'], ['@sum'], [-3]], EN, labels).split('\r\n');
    expect(lines.slice(1, 6)).toEqual(["'=1+1", "'+34 600", "'-x", "'@sum", '-3']);
  });

  it('rounds float noise to 2 decimals', () => {
    expect(toCsv(['x'], [[0.1 + 0.2], [233.456]], EN, labels).split('\r\n').slice(1, 3)).toEqual(['0.3', '233.46']);
  });
});

describe('workoutSetsCsv', () => {
  it('writes one row per set with localised labels, skipping discarded workouts', () => {
    const res = workoutSetsCsv(data(), ES, tr);
    expect(res.rows).toBe(2);
    const lines = res.text.replace('﻿', '').split('\r\n');
    expect(lines[0]).toBe('Fecha;Inicio;Entrenamiento;Ejercicio;ID ejercicio;Serie;Tipo;Peso (kg);Reps;Duración (s);Distancia (m);RIR;RPE;Lado;Hecha');
    expect(lines[1]).toBe(`2026-12-14;${T};"Pecho; empuje";Press de banca con barra;barbell_bench_press;1;Calentamiento;40;10;;;;;;Sí`);
    expect(lines[2]).toBe(`2026-12-14;${T};"Pecho; empuje";Press de banca con barra;barbell_bench_press;2;Efectiva;82,5;5;;;1,5;;Izquierdo;No`);
  });
});

describe('diaryCsv', () => {
  it('writes one row per food; unknown values stay empty and formulas are neutralised', () => {
    const res = diaryCsv(data(), EN, { ...tr, yes: 'Yes' });
    expect(res.rows).toBe(2);
    const lines = res.text.replace('﻿', '').split('\r\n');
    expect(lines[1]).toBe('2026-12-14,Desayuno,"Yogur ""griego""",125,129,4.9,4.9,13.5,Open Food Facts,8480000205599,');
    expect(lines[2]).toBe(`2026-12-14,Cena,"'=HYPERLINK(""http://x"")",,,,,,Manual,,`);
  });
});

describe('exportFileNameFor', () => {
  it('names each kind with the local date', () => {
    const d = new Date(2026, 0, 5, 23, 0);
    expect(exportFileNameFor('json', d)).toBe('fitgymness-export-2026-01-05.json');
    expect(exportFileNameFor('workoutsCsv', d)).toBe('fitgymness-workouts-2026-01-05.csv');
    expect(exportFileNameFor('diaryCsv', d)).toBe('fitgymness-diary-2026-01-05.csv');
  });
});
