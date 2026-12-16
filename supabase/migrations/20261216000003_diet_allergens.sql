-- Diet and allergens (onboarding "Food" step). Allergens are health data: the app only
-- uploads them with the user's cloud-storage consent, and RLS keeps them owner-only.
-- Values mirror src/features/nutrition/domain/dietary.ts (EU Regulation 1169/2011, Annex II).
-- Optional: existing rows and older app versions keep working unchanged.
alter table public.training_preferences
  add column diet text check (diet in ('omnivore', 'vegetarian', 'vegan', 'pescatarian')),
  add column allergens text[] not null default '{}'
    constraint allergens_allowed check (allergens <@ array['gluten', 'crustaceans', 'eggs', 'fish', 'peanuts', 'soy', 'milk',
      'nuts', 'celery', 'mustard', 'sesame', 'sulphites', 'lupin', 'molluscs']::text[]);
