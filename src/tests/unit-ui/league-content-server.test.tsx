import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { getItemsMock } = vi.hoisted(() => ({ getItemsMock: vi.fn() }));

vi.mock("@/lib/item-data", () => ({ getItems: getItemsMock }));
vi.mock("@/components/last-updated", () => ({
  default: () => <div data-testid="last-updated" />,
}));
vi.mock("@/components/data-status", () => ({
  DataStatus: ({
    status,
  }: {
    status: {
      prices: { failedResources: unknown[]; invalidLineCount: number };
    };
  }) =>
    status.prices.failedResources.length > 0 ||
    status.prices.invalidLineCount > 0 ? (
      <div>Price data incomplete</div>
    ) : null,
}));
vi.mock("@/components/price-data-status", () => ({
  PriceDataUnavailableStatus: () => <div>Price data unavailable</div>,
}));
vi.mock("@/components/shared-data-view", () => ({
  SharedDataView: ({ items }: { items: unknown[] }) => (
    <div data-testid="item-table" data-item-count={items.length} />
  ),
}));

const loadLeagueContentServer = async () =>
  (await import("@/app/[league]/league-content-server")).default;

describe("LeagueContentServer", () => {
  beforeEach(() => {
    vi.resetModules();
    getItemsMock.mockReset();
  });

  afterEach(cleanup);

  it("keeps the table when item data is unavailable", async () => {
    getItemsMock.mockResolvedValue(null);
    const LeagueContentServer = await loadLeagueContentServer();

    const { container } = render(
      await LeagueContentServer({ league: "standard" }),
    );

    expect(screen.getByText("Price data unavailable")).toBeTruthy();
    expect(
      screen.getByTestId("item-table").getAttribute("data-item-count"),
    ).toBe("0");
    expect(screen.queryByTestId("last-updated")).toBeNull();
    expect(
      container.querySelector('script[type="application/ld+json"]'),
    ).toBeNull();
  });

  it("retains metadata and available items for a partial response", async () => {
    const lastUpdated = Date.parse("2026-01-02T03:04:05.000Z");
    getItemsMock.mockResolvedValue({
      items: [{}],
      lastUpdated,
      lowStockThreshold: 1,
      divinePriceThreshold: 200,
      catalyst: { primaryValue: 1, estimated: true },
      dataStatus: {
        prices: {
          failedResources: ["UniqueArmour"],
          invalidLineCount: 2,
        },
        currency: {
          usedDefaultCatalystPrice: false,
          usedDefaultDivineRate: false,
        },
      },
    });
    const LeagueContentServer = await loadLeagueContentServer();

    const { container } = render(
      await LeagueContentServer({ league: "standard" }),
    );

    expect(
      screen.getByTestId("item-table").getAttribute("data-item-count"),
    ).toBe("1");
    expect(screen.getByTestId("last-updated")).toBeTruthy();
    expect(screen.getByText("Price data incomplete")).toBeTruthy();
    expect(screen.queryByText("Price data unavailable")).toBeNull();
    const jsonLd = container.querySelector(
      'script[type="application/ld+json"]',
    );
    expect(jsonLd).not.toBeNull();
    expect(jsonLd?.textContent).toContain(
      `"dateModified":"${new Date(lastUpdated).toISOString()}"`,
    );
  });
});
