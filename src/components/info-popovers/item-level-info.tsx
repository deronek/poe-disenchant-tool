"use client";

import { TrendingDown } from "lucide-react";

import { useAdvancedSettings } from "@/components/advanced-settings-context";
import { Badge } from "@/components/ui/badge";
import { getItemLevelDustMultiplier } from "@/lib/item-level";

export function ItemLevelInfo({ itemLevelCap }: { itemLevelCap: number }) {
  const { settings } = useAdvancedSettings();
  const searchMinimum = Math.min(settings.minItemLevel, itemLevelCap);
  const dustMultiplier = getItemLevelDustMultiplier(itemLevelCap);

  return (
    <div className="flex flex-col gap-2" data-testid="item-level-info">
      <div className="flex items-center gap-2">
        <TrendingDown className="size-4 text-blue-600 dark:text-blue-400" />
        <h4 className="text-sm font-semibold">Normal item level cap</h4>
      </div>

      <div className="flex flex-wrap gap-1.5">
        <Badge variant="blue">ilvl {itemLevelCap}</Badge>
        <Badge variant="secondary">{dustMultiplier.toFixed(2)}x dust</Badge>
      </div>

      <p className="text-xs leading-relaxed">
        Dust and efficiency use this item&apos;s highest normal item level.
      </p>

      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="text-muted-foreground">Trade search</span>
        <Badge variant="outline">ilvl {searchMinimum}+</Badge>
      </div>

      <p className="text-muted-foreground text-xs leading-relaxed">
        {searchMinimum < settings.minItemLevel
          ? `Reduced from your setting of ${settings.minItemLevel}.`
          : `Your setting of ${settings.minItemLevel} is unchanged.`}
      </p>
    </div>
  );
}
