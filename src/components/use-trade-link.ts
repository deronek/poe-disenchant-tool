"use client";

import { useAdvancedSettings } from "@/components/advanced-settings-context";
import { useLeagueSession } from "@/components/league-session-context";
import { DEFAULT_ITEM_LEVEL_CAP } from "@/lib/item-level";
import { createTradeLink } from "@/lib/trade-link";

export function useTradeLink(
  name: string,
  itemLevelCap: number = DEFAULT_ITEM_LEVEL_CAP,
): string {
  const { settings } = useAdvancedSettings();
  const { league } = useLeagueSession();
  return createTradeLink(name, league, settings, itemLevelCap);
}
