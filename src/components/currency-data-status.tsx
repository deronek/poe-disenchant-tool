import type { ItemDataStatus } from "@/lib/item-data";
import { AlertTriangle, Info, Orbit, TrendingDown } from "lucide-react";

import { ChaosOrbIcon } from "@/components/icons";
import { StatusPill, StatusPillItem } from "@/components/status-pill";
import { DEFAULT_CATALYST_PRICE } from "@/lib/prices/defaults";

const currencyContent = (
  <div className="flex flex-col gap-3">
    <div className="flex items-center gap-2">
      <TrendingDown className="size-4 text-amber-600 dark:text-amber-400" />
      <h4 className="text-sm font-semibold">Currency Rates Unavailable</h4>
    </div>
    <div className="flex flex-col gap-2">
      <p className="leading-relaxed">
        Exchange rate data is not available. Divine price display is disabled
        until rates are available.
      </p>
    </div>
  </div>
);

const catalystContent = (
  <div className="flex flex-col gap-3">
    <div className="flex items-center gap-2">
      <Orbit className="size-4 text-blue-500 dark:text-blue-400" />
      <h4 className="text-sm font-semibold">Catalyst Price Unavailable</h4>
    </div>
    <div className="flex flex-col gap-2">
      <p className="leading-relaxed">
        Catalyst price data is unavailable. Dust / Chaos and chaos-based
        Efficiency calculations for jewellery assume a catalyst costs{" "}
        {DEFAULT_CATALYST_PRICE} <ChaosOrbIcon size={14} />.
      </p>
      <p className="text-muted-foreground text-xs leading-relaxed">
        Values may be slightly off for items with a Catalyst Recommendation.
      </p>
    </div>
  </div>
);

export function CurrencyDataStatus({
  status,
}: {
  status: ItemDataStatus["currency"];
}) {
  return (
    <>
      {status.usedDefaultDivineRate && (
        <StatusPillItem>
          <StatusPill content={currencyContent}>
            <AlertTriangle className="size-3.5 shrink-0 text-amber-600 dark:text-amber-500" />
            <span className="text-sm text-amber-600 dark:text-amber-500">
              Currency rates unavailable
            </span>
          </StatusPill>
        </StatusPillItem>
      )}
      {status.usedDefaultCatalystPrice && (
        <StatusPillItem>
          <StatusPill content={catalystContent}>
            <Info className="size-3.5 shrink-0 text-zinc-600 dark:text-zinc-300" />
            <span className="text-sm text-zinc-600 dark:text-zinc-300">
              Catalyst price unavailable
            </span>
          </StatusPill>
        </StatusPillItem>
      )}
    </>
  );
}
