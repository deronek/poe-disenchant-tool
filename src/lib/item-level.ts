import { MIN_ITEM_LEVEL_RANGE } from "./filters/min-item-level";

export const DEFAULT_ITEM_LEVEL_CAP = MIN_ITEM_LEVEL_RANGE.max;

export function getItemLevelCap(item: { tradeItemLevelCap?: number }): number {
  return item.tradeItemLevelCap ?? DEFAULT_ITEM_LEVEL_CAP;
}

export function getItemLevelDustMultiplier(itemLevelCap: number): number {
  return (itemLevelCap - 64) / 20;
}
