import type { TFunction } from 'i18next';

import { displayQuantity, type ShoppingItem } from '../domain/shopping';
import { formatAmount } from './format';

/** "1,5 kg", "300 g", "12 ud." — or null when the item has no quantity. */
export function shoppingQuantityText(item: Pick<ShoppingItem, 'amount' | 'unit'>, t: TFunction, language: string): string | null {
  if (item.amount == null || item.unit == null) return null;
  const shown = displayQuantity(item.amount, item.unit);
  return `${formatAmount(shown.amount, language, 2)} ${t(`shopping.units.${shown.unit}`)}`;
}
