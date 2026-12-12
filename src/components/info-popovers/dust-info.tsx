import { Sparkles, TrendingDown } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import {
  DUST_ITEM_LEVEL_RANGE,
  getItemLevelDustLossPercentage,
} from "@/lib/dust/calculation";

export function DustInfo() {
  const bestCaseDustLoss = getItemLevelDustLossPercentage(
    DUST_ITEM_LEVEL_RANGE.max,
  );
  const worstCaseDustLoss = getItemLevelDustLossPercentage(
    DUST_ITEM_LEVEL_RANGE.min,
  );

  return (
    <div className="flex flex-col gap-3 text-wrap">
      <div className="flex items-center gap-2">
        <Sparkles className="size-4 text-green-600 dark:text-green-400" />
        <h4 className="text-sm font-semibold">Item Quality</h4>
      </div>

      <div className="flex flex-col gap-2">
        <p className="text-sm leading-relaxed">
          Quality rules depend on the item type.
        </p>

        <div className="grid grid-cols-[auto_auto] gap-x-3 gap-y-2">
          <div>
            <Badge variant="secondary">Weapons & Armour</Badge>
          </div>
          <div>
            <Badge variant="green">Always 20% Quality</Badge>
          </div>
          <div>
            <Badge variant="secondary">Quivers</Badge>
          </div>
          <div>
            <Badge variant="amber">Cannot Have Quality</Badge>
          </div>
          <div>
            <Badge variant="secondary">Jewellery</Badge>
          </div>
          <div>
            <Badge variant="purple">Catalyst Recommendation</Badge>
          </div>
        </div>

        <p className="text-muted-foreground space-y-1 text-xs leading-relaxed">
          <span className="block">• 20% quality adds a +40% dust modifier</span>
          <span className="block">
            • A Catalyst Recommendation means using the cheapest catalyst
            improves Dust / Chaos and chaos-based Efficiency after including its
            cost
          </span>
          <span className="block">
            • Items with a Catalyst Recommendation are highlighted in purple
          </span>
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <TrendingDown className="size-4 text-red-600 dark:text-red-400" />
          <h4 className="text-sm font-semibold">Item Level</h4>
        </div>

        <div className="grid grid-cols-[auto_auto] gap-x-3 gap-y-2">
          <div>
            <Badge variant="secondary">Best Case</Badge>
          </div>
          <div>
            <Badge variant="green">
              ilvl {DUST_ITEM_LEVEL_RANGE.max} ({bestCaseDustLoss}% loss)
            </Badge>
          </div>

          <div>
            <Badge variant="secondary">Worst Case</Badge>
          </div>
          <div>
            <Badge variant="red">
              ilvl {DUST_ITEM_LEVEL_RANGE.min} ({worstCaseDustLoss}% loss)
            </Badge>
          </div>
        </div>

        <p className="text-muted-foreground text-xs leading-relaxed">
          Use Trade Settings to apply item level filters. Lower-level items
          yield less dust than shown. Capped items show an ilvl badge with
          details about their Dust Value and trade search.
        </p>
      </div>
    </div>
  );
}
