import type { ItemDataStatus } from "@/lib/item-data";

import { CurrencyDataStatus } from "@/components/currency-data-status";
import { PriceDataStatus } from "@/components/price-data-status";

export function DataStatus({ status }: { status: ItemDataStatus }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-2 empty:hidden">
      <PriceDataStatus status={status.prices} />
      <CurrencyDataStatus status={status.currency} />
    </span>
  );
}
