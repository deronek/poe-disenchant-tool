import type { ItemDataStatus } from "@/lib/item-data";

import { CurrencyDataStatus } from "@/components/currency-data-status";
import {
  isPriceDataDegraded,
  PriceDataStatus,
} from "@/components/price-data-status";
import { StatusPillGroup } from "@/components/status-pill";

export function DataStatus({ status }: { status: ItemDataStatus }) {
  const priceDegraded = isPriceDataDegraded(status.prices);
  const visibleCount =
    Number(priceDegraded) +
    Number(status.currency.usedDefaultDivineRate) +
    Number(status.currency.usedDefaultCatalystPrice);

  return (
    <StatusPillGroup visibleCount={visibleCount}>
      {priceDegraded && <PriceDataStatus status={status.prices} />}
      <CurrencyDataStatus status={status.currency} />
    </StatusPillGroup>
  );
}
