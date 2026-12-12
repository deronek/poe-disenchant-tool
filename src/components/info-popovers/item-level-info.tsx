"use client";

import { TrendingDown } from "lucide-react";

import { useAdvancedSettings } from "@/components/advanced-settings-context";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  DEFAULT_ITEM_LEVEL_CAP,
  getItemLevelDustMultiplier,
} from "@/lib/dust/calculation";

export function ItemLevelInfo({ itemLevelCap }: { itemLevelCap: number }) {
  const { settings } = useAdvancedSettings();
  const isOverrideActive = settings.minItemLevel > itemLevelCap;
  const dustMultiplier = getItemLevelDustMultiplier(itemLevelCap);
  const tradeSearchDescription = isOverrideActive
    ? `Trade Settings use a Minimum Item Level of ilvl ${settings.minItemLevel}, above this item's cap of ilvl ${itemLevelCap}. Searches use ilvl ${itemLevelCap}+ instead.`
    : `Trade Settings use a Minimum Item Level of ilvl ${settings.minItemLevel}, at or below this item's cap of ilvl ${itemLevelCap}. Searches use ilvl ${settings.minItemLevel}+.`;

  return (
    <div
      className="flex flex-col gap-3 text-wrap"
      data-testid="item-level-info"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <TrendingDown className="size-4 text-blue-600 dark:text-blue-400" />
          <h4 className="text-sm font-semibold">Item Level Cap</h4>
        </div>
        <Badge variant={isOverrideActive ? "blue" : "outline"}>
          ilvl {itemLevelCap}
        </Badge>
      </div>

      <p className="text-sm leading-relaxed">
        This item cannot reach ilvl {DEFAULT_ITEM_LEVEL_CAP}, so its maximum
        Dust Value is lower.
      </p>

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3">
          <h5 className="text-sm font-medium">Dust Value</h5>
          <Badge variant="amber">{dustMultiplier.toFixed(2)}x dust</Badge>
        </div>
        <p className="text-muted-foreground text-xs leading-relaxed">
          Displayed Dust Value and Efficiency assume an{" "}
          <strong>ilvl {itemLevelCap}</strong> item. Lower-level items yield
          less dust.
        </p>
      </div>

      <Separator />

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3">
          <h5 className="text-sm font-medium">Trade Search</h5>
          <Badge variant={isOverrideActive ? "blue" : "secondary"}>
            {isOverrideActive ? "Minimum Lowered" : "Minimum Unchanged"}
          </Badge>
        </div>
        <p className="text-muted-foreground text-xs leading-relaxed">
          {tradeSearchDescription}
        </p>
      </div>
    </div>
  );
}
