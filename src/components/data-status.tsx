import type { ItemDataStatus } from "@/lib/item-data";

import { CurrencyDataStatus } from "@/components/currency-data-status";
import {
  isPriceDataDegraded,
  PriceDataStatus,
} from "@/components/price-data-status";

export function DataStatus({ status }: { status: ItemDataStatus }) {
  const priceDegraded = isPriceDataDegraded(status.prices);

  return (
    <span className="inline-flex flex-wrap items-center gap-2 empty:hidden">
      {priceDegraded && <PriceDataStatus status={status.prices} />}
      <CurrencyDataStatus status={status.currency} />
    </span>
  );
}
