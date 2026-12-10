"use client";

import { TrendingDown } from "lucide-react";

import { useAdvancedSettings } from "@/components/advanced-settings-context";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { getItemLevelDustMultiplier } from "@/lib/item-level";

export function ItemLevelInfo({ itemLevelCap }: { itemLevelCap: number }) {
  const { settings } = useAdvancedSettings();
  const isOverrideActive = settings.minItemLevel > itemLevelCap;
  const dustMultiplier = getItemLevelDustMultiplier(itemLevelCap);
  const tradeSearchDescription = isOverrideActive
    ? `Your minimum of ilvl ${settings.minItemLevel} is above the normal cap, so searches use ilvl ${itemLevelCap}+ instead.`
    : settings.minItemLevel === itemLevelCap
      ? `Your minimum matches the normal cap, so searches use ilvl ${itemLevelCap}+.`
      : `Your minimum of ilvl ${settings.minItemLevel} is below the normal cap, so searches use ilvl ${settings.minItemLevel}+.`;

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
        <Badge variant={isOverrideActive ? "blue" : "secondary"}>
          ilvl {itemLevelCap}
        </Badge>
      </div>

      <p className="text-sm leading-relaxed">
        Normal versions of this item have a lower maximum item level than other
        items.
      </p>

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3">
          <h5 className="text-sm font-medium">Dust Value</h5>
          <Badge variant="amber">{dustMultiplier.toFixed(2)}x dust</Badge>
        </div>
        <p className="text-muted-foreground text-xs leading-relaxed">
          Displayed Dust and Efficiency assume a normal ilvl {itemLevelCap}{" "}
          item. Lower-level listings yield less dust.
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
