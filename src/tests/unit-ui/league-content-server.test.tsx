import type { PriceFetchContext } from "@/lib/prices/prices";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { getItemsMock } = vi.hoisted(() => ({ getItemsMock: vi.fn() }));

vi.mock("@/lib/utils-server", () => ({
  get isUnavailablePrerenderAllowed() {
    return (
      process.env.NEXT_PHASE === "phase-production-build" &&
      process.env.ALLOW_UNAVAILABLE_PRERENDER === "1"
    );
  },
}));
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

const createExternalApiError = async (source: "prices" | "currency") => {
  const { ExternalApiError } = await import("@/lib/prices/external-api");
  const prices: PriceFetchContext = {
    source: "poe.ninja",
    types_requested: [],
    types_completed: [],
    resources_failed: [],
    line_counts_by_resource: {},
    invalid_line_count: 0,
    invalid_line_counts_by_resource: {},
    invalid_line_samples: [],
    missing_item_type_count: 0,
    missing_item_type_counts_by_resource: {},
    missing_item_type_items: [],
    status_codes_by_resource: {},
    errors_by_resource: {},
    attempt_counts_by_resource: {},
    item_count: 0,
  };
  return new ExternalApiError({
    source,
    league: "standard",
    resource: source === "prices" ? "all-types" : "Currency",
    kind: "network",
    message: `${source} unavailable`,
    context: source === "prices" ? { prices } : undefined,
  });
};

describe("LeagueContentServer emergency prerender", () => {
  beforeEach(() => {
    vi.resetModules();
    getItemsMock.mockReset();
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PHASE", "phase-production-server");
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllEnvs();
  });

  it("keeps the table during an allowed build-time price failure", async () => {
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    vi.stubEnv("ALLOW_UNAVAILABLE_PRERENDER", "1");
    getItemsMock.mockRejectedValue(await createExternalApiError("prices"));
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

  it("fails a normal build when prices are unavailable", async () => {
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    const error = await createExternalApiError("prices");
    getItemsMock.mockRejectedValue(error);
    const LeagueContentServer = await loadLeagueContentServer();

    await expect(LeagueContentServer({ league: "standard" })).rejects.toBe(
      error,
    );
  });

  it("rethrows price failures during runtime even with the override", async () => {
    vi.stubEnv("ALLOW_UNAVAILABLE_PRERENDER", "1");
    const error = await createExternalApiError("prices");
    getItemsMock.mockRejectedValue(error);
    const LeagueContentServer = await loadLeagueContentServer();

    await expect(LeagueContentServer({ league: "standard" })).rejects.toBe(
      error,
    );
  });

  it.each(["currency", "unexpected"] as const)(
    "does not hide %s failures behind the emergency page",
    async (failure) => {
      vi.stubEnv("NEXT_PHASE", "phase-production-build");
      vi.stubEnv("ALLOW_UNAVAILABLE_PRERENDER", "1");
      const error =
        failure === "currency"
          ? await createExternalApiError("currency")
          : new Error("unexpected build failure");
      getItemsMock.mockRejectedValue(error);
      const LeagueContentServer = await loadLeagueContentServer();

      await expect(LeagueContentServer({ league: "standard" })).rejects.toBe(
        error,
      );
    },
  );

  it("rethrows AggregateError even when it includes a price failure", async () => {
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    vi.stubEnv("ALLOW_UNAVAILABLE_PRERENDER", "1");
    const error = new AggregateError(
      [
        await createExternalApiError("prices"),
        await createExternalApiError("currency"),
      ],
      "Item data fetch failed",
    );
    getItemsMock.mockRejectedValue(error);
    const LeagueContentServer = await loadLeagueContentServer();

    await expect(LeagueContentServer({ league: "standard" })).rejects.toBe(
      error,
    );
  });

  it("retains metadata and available items for an emergency partial response", async () => {
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    vi.stubEnv("ALLOW_UNAVAILABLE_PRERENDER", "1");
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
