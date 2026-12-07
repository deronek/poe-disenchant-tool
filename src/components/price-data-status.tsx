import type { ItemDataStatus } from "@/lib/item-data";
import type { AllowedUnique } from "@/lib/prices";
import { AlertTriangle } from "lucide-react";

import { StatusPill, StatusPillItem } from "@/components/status-pill";

const priceResourceLabels: Record<AllowedUnique, string> = {
  UniqueWeapon: "weapons",
  UniqueArmour: "armour",
  UniqueAccessory: "accessories",
};

const getPartialPriceContent = ({
  failedResources,
  invalidLineCount,
}: ItemDataStatus["prices"]) => (
  <div className="flex flex-col gap-3">
    <div className="flex items-center gap-2">
      <AlertTriangle className="size-4 text-amber-600 dark:text-amber-400" />
      <h4 className="text-sm font-semibold">Price Data Incomplete</h4>
    </div>
    <div className="flex flex-col gap-2">
      {failedResources.length > 0 && (
        <p className="leading-relaxed">
          Unavailable item groups:{" "}
          {failedResources
            .map((resource) => priceResourceLabels[resource])
            .join(", ")}
          .
        </p>
      )}
      {invalidLineCount > 0 && (
        <p className="leading-relaxed">
          {invalidLineCount} malformed {invalidLineCount === 1 ? "row" : "rows"}{" "}
          skipped.
        </p>
      )}
    </div>
  </div>
);

const unavailablePriceContent = (
  <div className="flex flex-col gap-3">
    <div className="flex items-center gap-2">
      <AlertTriangle className="size-4 text-red-600 dark:text-red-400" />
      <h4 className="text-sm font-semibold">Price Data Unavailable</h4>
    </div>
    <p className="leading-relaxed">
      No usable prices are available. Reload the page to check for updated
      prices.
    </p>
  </div>
);

export const isPriceDataDegraded = (status: ItemDataStatus["prices"]) =>
  status.failedResources.length > 0 || status.invalidLineCount > 0;

export function PriceDataStatus({
  status,
}: {
  status: ItemDataStatus["prices"];
}) {
  return (
    <StatusPillItem>
      <StatusPill content={getPartialPriceContent(status)}>
        <AlertTriangle className="size-3.5 shrink-0 text-amber-600 dark:text-amber-500" />
        <span className="text-sm text-amber-600 dark:text-amber-500">
          Price data incomplete
        </span>
      </StatusPill>
    </StatusPillItem>
  );
}

export function PriceDataUnavailableStatus() {
  return (
    <StatusPill content={unavailablePriceContent}>
      <AlertTriangle className="size-3.5 shrink-0 text-red-600 dark:text-red-400" />
      <span className="text-sm text-red-600 dark:text-red-400">
        Price data unavailable
      </span>
    </StatusPill>
  );
}
