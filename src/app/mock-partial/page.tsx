import { CurrencyDataStatus } from "@/components/currency-data-status";
import LastUpdatedClient from "@/components/last-updated";
import { LeagueSelector } from "@/components/league-selector";
import { SharedDataView } from "@/components/shared-data-view";
import { ModeToggle } from "@/components/ui/mode-toggle";
import { DESCRIPTION, TITLE } from "@/lib/constants";
import { getItems } from "@/lib/item-data";

export default async function MockPartialPage() {
  const {
    items,
    lastUpdated,
    lowStockThreshold,
    divinePriceThreshold,
    catalyst,
    dataStatus,
  } = await getItems("standard");

  return (
    <div className="container mx-auto flex min-h-0 flex-1 flex-col p-4 pb-0 sm:pt-6 sm:pr-6 sm:pb-0 sm:pl-6 md:px-8">
      <header className="flex flex-col items-start justify-between gap-4 pb-3 sm:flex-row lg:pb-2">
        <div>
          <h1 className="mb-2 text-2xl font-bold sm:mb-4">{TITLE}</h1>
          <p className="text-lg">{DESCRIPTION}</p>
        </div>
        <nav className="flex w-full justify-between gap-4 sm:ml-auto sm:w-auto">
          <LeagueSelector currentLeague="standard" />
          <ModeToggle />
        </nav>
      </header>
      <div className="font-italic text-muted-foreground inline-flex flex-wrap items-center gap-x-2 text-sm">
        <LastUpdatedClient timestamp={new Date(lastUpdated)} />
        <CurrencyDataStatus
          status={dataStatus.currency}
          priceStatus={{
            failedResources: ["UniqueArmour"],
            invalidLineCount: 0,
          }}
        />
      </div>
      <section className="py-1">
        <SharedDataView
          items={items}
          league="standard"
          lowStockThreshold={lowStockThreshold}
          divinePriceThreshold={divinePriceThreshold}
          catalyst={catalyst}
        />
      </section>
    </div>
  );
}
