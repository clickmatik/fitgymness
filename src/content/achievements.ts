/**
 * TEMPORARY founder copy (FITGYMNESS_MASTER §4.2, §5.10): achievement and rank names.
 * The founder will approve or replace them. Keep wording positive: no streaks,
 * no "missed", nothing about weight loss or eating less.
 */
import type { AchievementId } from '@/features/victory/domain/achievements';

export const ACHIEVEMENTS_CONTENT_STATUS = 'TEMPORARY' as const;

type Copy = { title: string; description: string };

export const achievementCopy: Record<'es' | 'en', Record<AchievementId, Copy>> = {
  es: {
    first_workout: { title: 'Primer paso', description: 'Termina tu primer entrenamiento.' },
    workouts_10: { title: 'Diez de diez', description: 'Termina 10 entrenamientos.' },
    workouts_25: { title: 'En marcha', description: 'Termina 25 entrenamientos.' },
    workouts_50: { title: 'Medio centenar', description: 'Termina 50 entrenamientos.' },
    workouts_100: { title: 'Club de los 100', description: 'Termina 100 entrenamientos.' },
    workouts_250: { title: 'Sin techo', description: 'Termina 250 entrenamientos.' },
    full_week: { title: 'Semana completa', description: 'Entrena 3 veces en una misma semana (de lunes a domingo).' },
    active_weeks_4: { title: 'Un mes en marcha', description: 'Entrena en 4 semanas distintas (no hace falta que sean seguidas).' },
    active_weeks_12: { title: 'Trimestre', description: 'Entrena en 12 semanas distintas.' },
    active_weeks_26: { title: 'Medio año', description: 'Entrena en 26 semanas distintas.' },
    active_weeks_52: { title: 'Un año de ti', description: 'Entrena en 52 semanas distintas.' },
    comeback: { title: 'De vuelta', description: 'Vuelve a entrenar después de 14 días o más sin hacerlo.' },
    streak_7: { title: 'Una semana en racha', description: 'Llega a una racha de 7 días (los descansos cuentan).' },
    streak_30: { title: 'Un mes en racha', description: 'Llega a una racha de 30 días.' },
    streak_100: { title: 'Cien días', description: 'Llega a una racha de 100 días.' },
    first_record: { title: 'Mejor que ayer', description: 'Consigue tu primer récord personal.' },
    records_10: { title: 'Coleccionista', description: 'Consigue 10 récords personales.' },
    records_50: { title: 'Superándote', description: 'Consigue 50 récords personales.' },
    records_100: { title: 'Cien veces mejor', description: 'Consigue 100 récords personales.' },
    exercises_10: { title: 'Explorador', description: 'Entrena 10 ejercicios distintos.' },
    exercises_25: { title: 'Repertorio', description: 'Entrena 25 ejercicios distintos.' },
    sets_100: { title: 'Cien series', description: 'Completa 100 series efectivas.' },
    sets_1000: { title: 'Mil series', description: 'Completa 1.000 series efectivas.' },
    diary_7: { title: 'Diario en marcha', description: 'Apunta comidas en 7 días distintos.' },
    diary_30: { title: 'Te conoces mejor', description: 'Apunta comidas en 30 días distintos.' },
    water_7: { title: 'Hidratado', description: 'Apunta agua en 7 días distintos.' },
    water_30: { title: 'Fuente propia', description: 'Apunta agua en 30 días distintos.' },
    habits_25: { title: 'Pequeñas victorias', description: 'Marca 25 hábitos.' },
    habits_100: { title: 'Hábito de hábitos', description: 'Marca 100 hábitos.' },
    sleep_7: { title: 'Buenas noches', description: 'Apunta 7 noches de sueño.' },
    sleep_30: { title: 'Descanso en orden', description: 'Apunta 30 noches de sueño.' },
  },
  en: {
    first_workout: { title: 'First step', description: 'Finish your first workout.' },
    workouts_10: { title: 'Ten for ten', description: 'Finish 10 workouts.' },
    workouts_25: { title: 'Rolling', description: 'Finish 25 workouts.' },
    workouts_50: { title: 'Half a hundred', description: 'Finish 50 workouts.' },
    workouts_100: { title: 'The 100 club', description: 'Finish 100 workouts.' },
    workouts_250: { title: 'No ceiling', description: 'Finish 250 workouts.' },
    full_week: { title: 'Full week', description: 'Train 3 times in the same Monday–Sunday week.' },
    active_weeks_4: { title: 'A month in', description: 'Train in 4 different weeks (they need not be in a row).' },
    active_weeks_12: { title: 'Quarter', description: 'Train in 12 different weeks.' },
    active_weeks_26: { title: 'Half a year', description: 'Train in 26 different weeks.' },
    active_weeks_52: { title: 'A year of you', description: 'Train in 52 different weeks.' },
    comeback: { title: 'Back again', description: 'Train again after 14 days or more without training.' },
    streak_7: { title: 'A week on a streak', description: 'Reach a 7-day streak (rest days count).' },
    streak_30: { title: 'A month on a streak', description: 'Reach a 30-day streak.' },
    streak_100: { title: 'A hundred days', description: 'Reach a 100-day streak.' },
    first_record: { title: 'Better than yesterday', description: 'Set your first personal record.' },
    records_10: { title: 'Collector', description: 'Set 10 personal records.' },
    records_50: { title: 'Outdoing yourself', description: 'Set 50 personal records.' },
    records_100: { title: 'A hundred times better', description: 'Set 100 personal records.' },
    exercises_10: { title: 'Explorer', description: 'Train 10 different exercises.' },
    exercises_25: { title: 'Repertoire', description: 'Train 25 different exercises.' },
    sets_100: { title: 'A hundred sets', description: 'Complete 100 working sets.' },
    sets_1000: { title: 'A thousand sets', description: 'Complete 1,000 working sets.' },
    diary_7: { title: 'Diary started', description: 'Log meals on 7 different days.' },
    diary_30: { title: 'Knowing yourself', description: 'Log meals on 30 different days.' },
    water_7: { title: 'Hydrated', description: 'Log water on 7 different days.' },
    water_30: { title: 'Own spring', description: 'Log water on 30 different days.' },
    habits_25: { title: 'Small wins', description: 'Tick 25 habits.' },
    habits_100: { title: 'Habit of habits', description: 'Tick 100 habits.' },
    sleep_7: { title: 'Good night', description: 'Log 7 nights of sleep.' },
    sleep_30: { title: 'Rest in order', description: 'Log 30 nights of sleep.' },
  },
};

/** Rank shown next to the level, from the level it starts at. TEMPORARY. */
export const rankCopy: Record<'es' | 'en', { fromLevel: number; name: string }[]> = {
  es: [
    { fromLevel: 1, name: 'Inicio' },
    { fromLevel: 5, name: 'Constante' },
    { fromLevel: 10, name: 'Firme' },
    { fromLevel: 20, name: 'Imparable' },
    { fromLevel: 35, name: 'Referente' },
    { fromLevel: 50, name: 'Leyenda personal' },
  ],
  en: [
    { fromLevel: 1, name: 'Start' },
    { fromLevel: 5, name: 'Consistent' },
    { fromLevel: 10, name: 'Solid' },
    { fromLevel: 20, name: 'Unstoppable' },
    { fromLevel: 35, name: 'Role model' },
    { fromLevel: 50, name: 'Personal legend' },
  ],
};

const lang = (language: string): 'es' | 'en' => (language.startsWith('es') ? 'es' : 'en');

export function achievementText(id: AchievementId, language: string): Copy {
  return achievementCopy[lang(language)][id];
}

export function rankName(level: number, language: string): string {
  const list = rankCopy[lang(language)];
  let name = list[0]?.name ?? '';
  for (const r of list) if (level >= r.fromLevel) name = r.name;
  return name;
}
