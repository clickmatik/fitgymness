/**
 * TEMPORARY founder copy: habit ideas offered when creating a habit. Generic wellbeing ideas,
 * not health advice; the founder may replace them. Names are per language; icons from HABIT_ICONS.
 */
import type { HabitIcon } from '@/features/habits/domain/habits';

export interface HabitSuggestion {
  id: string;
  icon: HabitIcon;
  name: { es: string; en: string };
}

export const HABIT_SUGGESTIONS: readonly HabitSuggestion[] = [
  { id: 'walk', icon: 'walk-outline', name: { es: 'Caminar 20 minutos', en: 'Walk for 20 minutes' } },
  { id: 'stretch', icon: 'body-outline', name: { es: 'Estirar 10 minutos', en: 'Stretch for 10 minutes' } },
  { id: 'veg', icon: 'leaf-outline', name: { es: 'Fruta o verdura en cada comida', en: 'Fruit or veg with every meal' } },
  { id: 'read', icon: 'book-outline', name: { es: 'Leer 15 minutos', en: 'Read for 15 minutes' } },
  { id: 'screens', icon: 'phone-portrait-outline', name: { es: 'Sin pantallas antes de dormir', en: 'No screens before bed' } },
  { id: 'bed', icon: 'bed-outline', name: { es: 'Acostarme a mi hora', en: 'Go to bed on time' } },
];
