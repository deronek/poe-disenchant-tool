import type { League } from "@/lib/leagues";

import { PriceDataUnavailableStatus } from "@/components/price-data-status";
import { SharedDataView } from "@/components/shared-data-view";
import { DEFAULT_CATALYST_PRICE } from "@/lib/prices/defaults";

export function PriceDataUnavailable({ league }: { league: League }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="font-italic text-muted-foreground inline-flex flex-wrap items-center gap-x-2 text-sm">
        <PriceDataUnavailableStatus />
      </div>
      <section className="py-1">
        <SharedDataView
          items={[]}
          league={league}
          lowStockThreshold={1}
          divinePriceThreshold={null}
          catalyst={{ primaryValue: DEFAULT_CATALYST_PRICE, estimated: true }}
        />
      </section>
    </div>
  );
}
