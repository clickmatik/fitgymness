/**
 * Home dashboard layout: which cards show, in what order. Pure and defensive:
 * stored layouts from older app versions (unknown or missing ids) are repaired.
 */
export const HOME_CARDS = ['today', 'workout', 'nutrition', 'water', 'habits', 'sleep', 'quickLog', 'week', 'victory', 'lastWorkout'] as const;
export type HomeCardId = (typeof HOME_CARDS)[number];

export interface HomeLayout {
  order: HomeCardId[];
  hidden: HomeCardId[];
}

export const DEFAULT_HOME_LAYOUT: HomeLayout = { order: [...HOME_CARDS], hidden: [] };

const isCard = (v: unknown): v is HomeCardId => typeof v === 'string' && (HOME_CARDS as readonly string[]).includes(v);

/**
 * Keeps known ids once each, in stored order; cards added in a newer version are
 * inserted where they sit in the default order (after their default predecessor).
 */
export function normalizeLayout(raw: unknown): HomeLayout {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const storedOrder = Array.isArray(obj.order) ? obj.order : [];
  const storedHidden = Array.isArray(obj.hidden) ? obj.hidden : [];
  const order: HomeCardId[] = [];
  for (const v of storedOrder) if (isCard(v) && !order.includes(v)) order.push(v);
  HOME_CARDS.forEach((id, i) => {
    if (order.includes(id)) return;
    const before = HOME_CARDS.slice(0, i).reverse().find((p) => order.includes(p));
    order.splice(before ? order.indexOf(before) + 1 : 0, 0, id);
  });
  const hidden = HOME_CARDS.filter((id) => storedHidden.includes(id));
  return { order, hidden };
}

export function visibleCards(layout: HomeLayout): HomeCardId[] {
  return layout.order.filter((id) => !layout.hidden.includes(id));
}

/** Moves a card one step up (-1) or down (+1). No-op at the edges. */
export function moveCard(layout: HomeLayout, id: HomeCardId, direction: -1 | 1): HomeLayout {
  const i = layout.order.indexOf(id);
  const j = i + direction;
  if (i < 0 || j < 0 || j >= layout.order.length) return layout;
  const order = [...layout.order];
  [order[i], order[j]] = [order[j] as HomeCardId, order[i] as HomeCardId];
  return { ...layout, order };
}

/** Hides or shows a card. At least one card always stays visible. */
export function setCardHidden(layout: HomeLayout, id: HomeCardId, hidden: boolean): HomeLayout {
  if (!hidden) return { ...layout, hidden: layout.hidden.filter((h) => h !== id) };
  if (layout.hidden.includes(id)) return layout;
  if (visibleCards(layout).length <= 1) return layout;
  return { ...layout, hidden: HOME_CARDS.filter((c) => c === id || layout.hidden.includes(c)) };
}

export function isDefaultLayout(layout: HomeLayout): boolean {
  return layout.hidden.length === 0 && layout.order.every((id, i) => id === HOME_CARDS[i]);
}
