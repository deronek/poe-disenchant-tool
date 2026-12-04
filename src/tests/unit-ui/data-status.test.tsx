import type { ItemDataStatus } from "@/lib/item-data";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { DataStatus } from "@/components/data-status";
import { PriceDataUnavailableStatus } from "@/components/price-data-status";

const PRICE_MESSAGE = "Price data unavailable";
const PARTIAL_PRICE_MESSAGE = "Price data incomplete";
const CURRENCY_MESSAGE = "Currency rates unavailable";
const CATALYST_MESSAGE = "Catalyst price unavailable";

function renderStatus({
  usedDefaultCatalystPrice = false,
  usedDefaultDivineRate = false,
  priceStatus = { failedResources: [], invalidLineCount: 0 },
  priceDataUnavailable = false,
}: {
  usedDefaultCatalystPrice?: boolean;
  usedDefaultDivineRate?: boolean;
  priceStatus?: ItemDataStatus["prices"];
  priceDataUnavailable?: boolean;
}) {
  if (priceDataUnavailable) {
    return render(<PriceDataUnavailableStatus />);
  }

  return render(
    <DataStatus
      status={{
        prices: priceStatus,
        currency: { usedDefaultCatalystPrice, usedDefaultDivineRate },
      }}
    />,
  );
}

function openMobilePill(message: string) {
  fireEvent.click(screen.getAllByText(message)[1]);
}

function expectStatusVisibility({
  currencyVisible,
  catalystVisible,
  partialPriceVisible = false,
}: {
  currencyVisible: boolean;
  catalystVisible: boolean;
  partialPriceVisible?: boolean;
}) {
  const partialPriceMessage = screen.queryAllByText(PARTIAL_PRICE_MESSAGE);
  const currencyMessage = screen.queryAllByText(CURRENCY_MESSAGE);
  const catalystMessage = screen.queryAllByText(CATALYST_MESSAGE);

  if (partialPriceVisible) {
    expect(partialPriceMessage.length).toBeGreaterThan(0);
  } else {
    expect(partialPriceMessage).toHaveLength(0);
  }

  if (currencyVisible) {
    expect(currencyMessage.length).toBeGreaterThan(0);
  } else {
    expect(currencyMessage).toHaveLength(0);
  }

  if (catalystVisible) {
    expect(catalystMessage.length).toBeGreaterThan(0);
  } else {
    expect(catalystMessage).toHaveLength(0);
  }
}

describe("DataStatus", () => {
  afterEach(cleanup);

  it("hides the status group when all data is healthy", () => {
    const { container } = renderStatus({});

    expect(container.firstElementChild?.className).toContain("empty:hidden");
    expectStatusVisibility({ currencyVisible: false, catalystVisible: false });
  });

  it("renders the outage pill when all price data is unavailable", async () => {
    renderStatus({ priceDataUnavailable: true });

    expect(screen.queryAllByText(PRICE_MESSAGE).length).toBeGreaterThan(0);
    expectStatusVisibility({ currencyVisible: false, catalystVisible: false });
    openMobilePill(PRICE_MESSAGE);
    expect(
      await screen.findByText(/Reload the page to check for updated prices/),
    ).toBeTruthy();
  });

  it("names failed price resources in the partial-data pill", async () => {
    renderStatus({
      priceStatus: {
        failedResources: ["UniqueWeapon", "UniqueArmour"],
        invalidLineCount: 0,
      },
    });

    openMobilePill(PARTIAL_PRICE_MESSAGE);

    expect(
      await screen.findByText("Unavailable item groups: weapons, armour."),
    ).toBeTruthy();
    expect(screen.queryByText("Available items are still shown.")).toBeNull();
    expect(screen.queryByText(/malformed/)).toBeNull();
    expectStatusVisibility({
      currencyVisible: false,
      catalystVisible: false,
      partialPriceVisible: true,
    });
  });

  it("shows the partial-data pill for malformed rows alone", async () => {
    renderStatus({
      priceStatus: { failedResources: [], invalidLineCount: 3 },
    });

    openMobilePill(PARTIAL_PRICE_MESSAGE);

    expect(await screen.findByText("3 malformed rows skipped.")).toBeTruthy();
    expect(screen.queryByText("Available items are still shown.")).toBeNull();
    expect(screen.queryByText(/Unavailable item groups:/)).toBeNull();
    expectStatusVisibility({
      currencyVisible: false,
      catalystVisible: false,
      partialPriceVisible: true,
    });
  });

  it("shows partial-price, currency, and catalyst warnings together", () => {
    renderStatus({
      usedDefaultCatalystPrice: true,
      usedDefaultDivineRate: true,
      priceStatus: {
        failedResources: ["UniqueAccessory"],
        invalidLineCount: 1,
      },
    });

    expect(screen.queryAllByText(PRICE_MESSAGE)).toHaveLength(0);
    expectStatusVisibility({
      currencyVisible: true,
      catalystVisible: true,
      partialPriceVisible: true,
    });
  });

  it.each([
    {
      name: "renders only the currency pill when currency data is degraded",
      props: { usedDefaultDivineRate: true },
      expected: { currencyVisible: true, catalystVisible: false },
    },
    {
      name: "renders only the catalyst pill when catalyst data is degraded",
      props: { usedDefaultCatalystPrice: true },
      expected: { currencyVisible: false, catalystVisible: true },
    },
    {
      name: "renders both pills when both data sources are degraded",
      props: { usedDefaultCatalystPrice: true, usedDefaultDivineRate: true },
      expected: { currencyVisible: true, catalystVisible: true },
    },
    {
      name: "renders no pills when neither data source is degraded",
      props: {},
      expected: { currencyVisible: false, catalystVisible: false },
    },
  ])("$name", ({ props, expected }) => {
    renderStatus(props);

    expectStatusVisibility(expected);
  });
});
