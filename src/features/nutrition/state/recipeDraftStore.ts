import { create } from 'zustand';

import { upsertIngredient, type Recipe, type RecipeIngredient } from '../domain/recipes';

/**
 * The recipe being edited, shared by the recipe screen and the ingredient screen on top of it.
 * Nothing here is saved until the recipe screen saves it.
 */
export interface RecipeDraftState {
  /** Recipe id when editing; null for a new recipe. */
  id: string | null;
  name: string;
  servingsText: string;
  ingredients: RecipeIngredient[];
  /** Bumped by `begin`, so screens can tell a new edit from an old one. */
  session: number;
  dirty: boolean;
  begin: (recipe: Recipe | null) => void;
  setName: (name: string) => void;
  setServingsText: (text: string) => void;
  putIngredient: (index: number | null, ingredient: RecipeIngredient) => void;
  removeIngredient: (index: number) => void;
}

export const useRecipeDraftStore = create<RecipeDraftState>()((set) => ({
  id: null,
  name: '',
  servingsText: '',
  ingredients: [],
  session: 0,
  dirty: false,
  begin: (recipe) =>
    set((s) => ({
      id: recipe?.id ?? null,
      name: recipe?.name ?? '',
      servingsText: recipe ? String(recipe.servings) : '1',
      ingredients: recipe?.ingredients ?? [],
      session: s.session + 1,
      dirty: false,
    })),
  setName: (name) => set({ name, dirty: true }),
  setServingsText: (servingsText) => set({ servingsText, dirty: true }),
  putIngredient: (index, ingredient) => set((s) => ({ ingredients: upsertIngredient(s.ingredients, index, ingredient), dirty: true })),
  removeIngredient: (index) => set((s) => ({ ingredients: s.ingredients.filter((_, i) => i !== index), dirty: true })),
}));
