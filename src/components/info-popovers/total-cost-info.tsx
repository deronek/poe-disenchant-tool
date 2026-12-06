import type { TotalCostDetails } from "@/lib/efficiency";
import type { Item } from "@/lib/item-data";

import { TotalCostIcon } from "@/components/icons";
import { Badge } from "@/components/ui/badge";

type TotalCostItem = Pick<
  Item,
  "chaos" | "acquisitionChaosCost" | "goldCost" | "shouldCatalyst"
>;

interface TotalCostInfoProps {
  item: TotalCostItem;
  details: TotalCostDetails;
  goldValueChaosPer10k: number;
}

const numberFormatter = new Intl.NumberFormat("en", {
  maximumFractionDigits: 1,
});

export function TotalCostInfo({
  item,
  details,
  goldValueChaosPer10k,
}: TotalCostInfoProps) {
  const { chaos: price, acquisitionChaosCost, goldCost, shouldCatalyst } = item;
  const { goldChaosCost, effectiveChaosCost } = details;

  return (
    <div className="flex flex-col gap-3 text-wrap">
      <div className="flex items-center gap-2">
        <TotalCostIcon
          size={16}
          className="text-blue-600 dark:text-blue-400"
          alt=""
        />
        <h4 className="text-sm font-semibold">Total Cost Breakdown</h4>
      </div>
      <p className="text-sm leading-relaxed">
        Total Cost is the item price
        {shouldCatalyst ? " and Catalyst Cost" : ""} plus the Gold Fee converted
        to Chaos.
      </p>
      <div className="grid grid-cols-[auto_auto] gap-x-3 gap-y-2">
        <div>
          <Badge variant="secondary">Price</Badge>
        </div>
        <div>
          <Badge variant="outline">{numberFormatter.format(price)} Chaos</Badge>
        </div>
        {shouldCatalyst && (
          <>
            <div>
              <Badge variant="secondary">Catalyst Cost</Badge>
            </div>
            <div>
              <Badge variant="purple">
                {numberFormatter.format(acquisitionChaosCost - price)} Chaos
              </Badge>
            </div>
          </>
        )}
        <div>
          <Badge variant="secondary">Gold Fee</Badge>
        </div>
        <div>
          <Badge variant="amber">{numberFormatter.format(goldCost)} Gold</Badge>
        </div>
        <div>
          <Badge variant="secondary">Gold Fee in Chaos</Badge>
        </div>
        <div>
          <Badge variant="blue">
            {numberFormatter.format(goldChaosCost)} Chaos
          </Badge>
        </div>
        <div>
          <Badge variant="secondary">Total Cost</Badge>
        </div>
        <div>
          <Badge variant="green">
            {numberFormatter.format(effectiveChaosCost)} Chaos
          </Badge>
        </div>
      </div>
      <p className="text-muted-foreground text-xs leading-relaxed">
        Gold is valued at {numberFormatter.format(goldValueChaosPer10k)} Chaos
        per 10,000 Gold. Fees are estimates and may vary for individual
        listings.
      </p>
    </div>
  );
}
