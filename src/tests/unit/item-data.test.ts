import type { CurrencyDataResult } from "@/lib/prices/currency";
import type { ExternalApiErrorParams } from "@/lib/prices/external-api";
import type { PriceDataResult } from "@/lib/prices/prices";
import { after } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ExternalApiError } from "@/lib/prices/external-api";

const { unstableCacheMock } = vi.hoisted(() => ({
  unstableCacheMock: vi.fn((fn: () => unknown) => fn),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  unstable_cache: unstableCacheMock,
}));
vi.mock("next/server", () => ({
  after: vi.fn((task: Promise<unknown> | (() => unknown)) => {
    if (typeof task === "function") {
      return task();
    }

    return task;
  }),
}));

const emitWideEvent = vi.fn().mockResolvedValue(undefined);

vi.mock("@/lib/axiom/server", () => ({
  emitWideEvent,
  normalizeError: (error: unknown) =>
    error instanceof Error
      ? { name: error.name, message: error.message }
      : { message: String(error) },
}));

vi.mock("@/lib/dust", () => ({
  getDustData: () => [
    {
      name: "Known Item",
      slots: 2,
      goldCost: 100,
      dustValIlvl84: 50,
      dustValIlvl84Q20: 80,
    },
  ],
}));

type PriceItem = PriceDataResult["items"][number];
type AvailablePriceItems = Extract<
  PriceDataResult,
  { status: "complete" }
>["items"];
type PriceFetchContext = PriceDataResult["context"];

const makePriceItem = (
  name = "Known Item",
  overrides: Partial<PriceItem> = {},
): PriceItem => ({
  type: "UniqueWeapon",
  name,
  chaos: 10,
  divine: 0.05,
  baseType: "Base",
  icon: "https://example.com/item.png",
  listingCount: 5,
  itemType: "Weapon",
  ...overrides,
});

const makePriceFetchContext = (
  overrides: Partial<PriceFetchContext> = {},
): PriceFetchContext => ({
  source: "poe.ninja",
  types_requested: ["UniqueWeapon", "UniqueArmour", "UniqueAccessory"],
  types_completed: ["UniqueWeapon", "UniqueArmour", "UniqueAccessory"],
  resources_failed: [],
  line_counts_by_resource: { UniqueWeapon: 1 },
  invalid_line_count: 0,
  invalid_line_counts_by_resource: {},
  invalid_line_samples: [],
  missing_item_type_count: 0,
  missing_item_type_counts_by_resource: {},
  missing_item_type_items: [],
  status_codes_by_resource: { UniqueWeapon: 200 },
  errors_by_resource: {},
  attempt_counts_by_resource: { UniqueWeapon: 1 },
  item_count: 1,
  ...overrides,
});

const makePriceError = (
  overrides: Partial<ExternalApiErrorParams> = {},
): ExternalApiError =>
  new ExternalApiError({
    source: "prices",
    league: "standard",
    resource: "UniqueWeapon",
    kind: "http",
    message: "prices down",
    status: 503,
    ...overrides,
  });

const makePriceDataResult = ({
  items = [makePriceItem()],
  context = {},
  error,
}: {
  items?: AvailablePriceItems;
  context?: Partial<PriceFetchContext>;
  error?: PriceDataResult["error"];
} = {}): PriceDataResult => {
  const resultContext = makePriceFetchContext({
    line_counts_by_resource: { UniqueWeapon: items.length },
    item_count: items.length,
    ...context,
  });

  return error
    ? { status: "partial", items, context: resultContext, error }
    : { status: "complete", items, context: resultContext, error: null };
};

const makeUnavailablePriceDataResult = ({
  context = {},
  error = makePriceError(),
}: {
  context?: Partial<PriceFetchContext>;
  error?: ExternalApiError;
} = {}): PriceDataResult => ({
  status: "unavailable",
  items: [],
  context: makePriceFetchContext({
    line_counts_by_resource: { UniqueWeapon: 0 },
    item_count: 0,
    ...context,
  }),
  error,
});

const makeCurrencyDataResult = ({
  data = {},
  context = {},
}: {
  data?: Partial<CurrencyDataResult["data"]>;
  context?: Partial<CurrencyDataResult["context"]>;
} = {}): CurrencyDataResult => {
  const currencyData = {
    catalyst: { id: "abrasive-catalyst", primaryValue: 2 },
    divineRate: 0.005,
    ...data,
  };

  return {
    data: currencyData,
    context: {
      source: "poe.ninja",
      status_code: 200,
      fetch_failed: false,
      has_catalyst: currencyData.catalyst !== null,
      has_divine_rate: currencyData.divineRate !== null,
      ...context,
    },
  };
};

const currencyDownError: NonNullable<CurrencyDataResult["context"]["error"]> = {
  source: "currency",
  league: "standard",
  resource: "Currency",
  kind: "http",
  status_code: 503,
  message: "currency down",
};

const loadGetItems = async ({
  price = makePriceDataResult(),
  currency = makeCurrencyDataResult(),
}: {
  price?: PriceDataResult | Error;
  currency?: CurrencyDataResult | Error;
} = {}) => {
  const mockResult = <T>(result: T | Error) =>
    result instanceof Error
      ? vi.fn().mockRejectedValue(result)
      : vi.fn().mockResolvedValue(result);

  vi.doMock("@/lib/prices", () => ({
    getPriceData: mockResult(price),
    getCurrencyData: mockResult(currency),
  }));

  return (await import("@/lib/item-data/item-data")).getItems;
};

const allowEmergencyPrerender = () => {
  vi.stubEnv("NEXT_PHASE", "phase-production-build");
  vi.stubEnv("ALLOW_UNAVAILABLE_PRERENDER", "1");
};

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

beforeEach(() => {
  vi.resetModules();
});

describe("item data wide event logging", () => {
  it("captures duration before a deferred after callback runs", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000);
    let afterCallback: (() => unknown) | undefined;
    vi.mocked(after).mockImplementationOnce((task) => {
      if (typeof task === "function") afterCallback = task;
    });
    const getItems = await loadGetItems();

    const promise = getItems("standard");
    vi.setSystemTime(2_000);
    await promise;

    expect(emitWideEvent).not.toHaveBeenCalled();
    expect(afterCallback).toBeDefined();
    vi.setSystemTime(6_000);
    await afterCallback!();

    expect(emitWideEvent).toHaveBeenCalledWith(
      expect.objectContaining({ duration_ms: 1_000 }),
    );
  });

  it("keeps successful item data responses when telemetry emission fails", async () => {
    emitWideEvent.mockRejectedValueOnce(new Error("telemetry down"));
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const getItems = await loadGetItems();

    await expect(getItems("standard")).resolves.toMatchObject({
      items: [expect.objectContaining({ name: "Known Item" })],
      catalyst: { primaryValue: 2, estimated: false },
    });
    expect(emitWideEvent).toHaveBeenCalledTimes(1);
    expect(consoleError).toHaveBeenCalledWith(
      "Failed to emit item_data_fetch telemetry",
      expect.objectContaining({ message: "telemetry down" }),
      expect.objectContaining({
        event_name: "item_data_fetch",
        league: "standard",
        outcome: "success",
      }),
    );
  });

  it("emits one canonical success event without exposing missing itemType diagnostics in status", async () => {
    const priceData = makePriceDataResult({
      items: [makePriceItem(), makePriceItem("Missing Dust Item")],
      context: {
        missing_item_type_count: 1,
        missing_item_type_counts_by_resource: { UniqueWeapon: 1 },
        missing_item_type_items: [
          {
            resource: "UniqueWeapon",
            line_index: 1,
            name: "Missing Type A",
            details_id: "missing-type-a",
            base_type: "Base A",
          },
        ],
      },
    });
    const getItems = await loadGetItems({ price: priceData });

    const result = (await getItems("standard"))!;

    expect(result.items).toHaveLength(1);
    expect(result.dataStatus.prices).toEqual({
      failedResources: [],
      invalidLineCount: 0,
    });
    expect(emitWideEvent).toHaveBeenCalledTimes(1);
    expect(emitWideEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        event_name: "item_data_fetch",
        outcome: "success",
        item_data: expect.objectContaining({
          item_count: 1,
          missing_dust_count: 1,
          missing_dust_examples: ["Missing Dust Item"],
        }),
        prices: priceData.context,
        currency: expect.objectContaining({
          source: "poe.ninja",
          fetch_failed: false,
        }),
      }),
    );
  });

  it.each([
    { name: "throws in strict mode", emergency: false },
    { name: "returns null in emergency mode", emergency: true },
  ])(
    "$name when filtering leaves no usable items and retains diagnostics",
    async ({ emergency }) => {
      if (emergency) allowEmergencyPrerender();
      const priceData = makePriceDataResult({
        items: [
          makePriceItem("Missing Dust Item"),
          makePriceItem("Curio of Consumption"),
        ],
      });
      const getItems = await loadGetItems({ price: priceData });
      const result = await getItems("standard").catch(
        (reason: unknown) => reason,
      );

      if (emergency) {
        expect(result).toBeNull();
      } else {
        expect(result).toMatchObject({
          name: "Error",
          message:
            "Price fetch produced zero usable items after dust matching for Standard",
        });
      }
      expect(emitWideEvent).toHaveBeenCalledTimes(1);
      expect(emitWideEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          event_name: "item_data_fetch",
          outcome: "error",
          prices: priceData.context,
          item_data: expect.objectContaining({
            item_count: 0,
            missing_dust_count: 1,
            missing_dust_examples: ["Missing Dust Item"],
            ignored_item_count: 1,
          }),
          error: expect.objectContaining({
            name: "Error",
            message:
              "Price fetch produced zero usable items after dust matching for Standard",
          }),
        }),
      );
    },
  );

  it("throws returned price errors during a strict normal build", async () => {
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    const priceError = makePriceError({
      resource: "UniqueArmour",
      message: "armour prices down",
    });
    const priceData = makePriceDataResult({
      error: priceError,
      context: {
        types_completed: ["UniqueWeapon", "UniqueAccessory"],
        resources_failed: ["UniqueArmour"],
      },
    });
    const getItems = await loadGetItems({ price: priceData });

    await expect(getItems("standard")).rejects.toBe(priceError);
    expect(emitWideEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        outcome: "error",
        prices: priceData.context,
        error: expect.objectContaining({ message: "armour prices down" }),
      }),
    );
  });

  it.each([
    { name: "malformed rows alone", failedResource: false },
    { name: "failed resources and malformed rows", failedResource: true },
  ])(
    "keeps emergency diagnostics for $name in the wide event and exposes display-safe status",
    async ({ failedResource }) => {
      allowEmergencyPrerender();
      const failedResources: PriceFetchContext["resources_failed"] =
        failedResource ? ["UniqueArmour"] : [];
      const priceData = makePriceDataResult({
        error: makePriceError(
          failedResource
            ? { resource: "UniqueArmour", message: "armour prices down" }
            : { kind: "schema", message: "invalid rows" },
        ),
        context: {
          types_completed: failedResource
            ? ["UniqueWeapon", "UniqueAccessory"]
            : ["UniqueWeapon", "UniqueArmour", "UniqueAccessory"],
          resources_failed: failedResources,
          invalid_line_count: 2,
          invalid_line_counts_by_resource: { UniqueWeapon: 2 },
          invalid_line_samples: [
            {
              resource: "UniqueWeapon",
              line_index: 0,
              issues: [
                {
                  code: "invalid_type",
                  path: [],
                  message: "Zod issue must stay server-side",
                },
              ],
            },
          ],
          missing_item_type_count: 1,
          missing_item_type_counts_by_resource: { UniqueWeapon: 1 },
          missing_item_type_items: [
            {
              resource: "UniqueWeapon",
              line_index: 3,
              name: "Missing Type Item",
              details_id: "missing-type-item",
              base_type: "Base",
            },
          ],
          attempt_counts_by_resource: { UniqueWeapon: 2 },
          errors_by_resource: {
            ...(failedResource
              ? {
                  UniqueArmour: {
                    source: "prices" as const,
                    league: "standard" as const,
                    resource: "UniqueArmour" as const,
                    kind: "http" as const,
                    status_code: 503,
                    message: "armour prices down",
                  },
                }
              : {}),
            UniqueWeapon: {
              source: "prices",
              league: "standard",
              resource: "UniqueWeapon",
              kind: "schema",
              message: "invalid rows",
              cause: {
                name: "ZodError",
                message: "error cause must stay server-side",
              },
            },
          },
        },
      });
      const getItems = await loadGetItems({ price: priceData });

      const result = (await getItems("standard"))!;

      expect(result.items).toEqual([
        expect.objectContaining({ name: "Known Item" }),
      ]);
      expect(result.dataStatus).toEqual({
        prices: { failedResources, invalidLineCount: 2 },
        currency: {
          usedDefaultCatalystPrice: false,
          usedDefaultDivineRate: false,
        },
      });
      expect(JSON.stringify(result)).not.toContain("server-side");
      expect(emitWideEvent).toHaveBeenCalledTimes(1);
      expect(emitWideEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          event_name: "item_data_fetch",
          outcome: "degraded",
          message: "Item data fetch completed with errors",
          prices: priceData.context,
        }),
      );
    },
  );

  it("returns priced items with fulfilled currency fallbacks", async () => {
    const getItems = await loadGetItems({
      currency: makeCurrencyDataResult({
        data: { catalyst: null, divineRate: null },
        context: {
          status_code: 503,
          fetch_failed: true,
          error: currencyDownError,
        },
      }),
    });

    const result = (await getItems("standard"))!;

    expect(result).toMatchObject({
      items: [expect.objectContaining({ name: "Known Item" })],
      divinePriceThreshold: null,
      dataStatus: {
        prices: { failedResources: [], invalidLineCount: 0 },
        currency: {
          usedDefaultCatalystPrice: true,
          usedDefaultDivineRate: true,
        },
      },
    });
    expect(emitWideEvent).toHaveBeenCalledTimes(1);
    expect(emitWideEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        event_name: "item_data_fetch",
        outcome: "degraded",
        currency: expect.objectContaining({
          fetch_failed: true,
          has_catalyst: false,
          has_divine_rate: false,
          status_code: 503,
          error: expect.objectContaining({ message: "currency down" }),
        }),
        item_data: expect.objectContaining({
          catalyst_fallback_used: true,
          divine_rate_fallback_used: true,
        }),
      }),
    );
  });

  it("rethrows unexpected price rejections during an emergency build", async () => {
    allowEmergencyPrerender();
    const priceError = new Error("unexpected price failure");
    const getItems = await loadGetItems({ price: priceError });

    await expect(getItems("standard")).rejects.toBe(priceError);
    expect(emitWideEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        outcome: "error",
        error: expect.objectContaining({ message: "unexpected price failure" }),
      }),
    );
    expect(emitWideEvent.mock.calls[0][0]).not.toHaveProperty("prices");
  });

  it.each([
    {
      name: "returns the direct price error at runtime",
      phase: "phase-production-server",
      unavailable: false,
    },
    {
      name: "returns unavailable during an emergency build",
      phase: "phase-production-build",
      unavailable: true,
    },
  ])(
    "$name when expected price and currency failures coincide",
    async ({ phase, unavailable }) => {
      vi.stubEnv("NEXT_PHASE", phase);
      vi.stubEnv("ALLOW_UNAVAILABLE_PRERENDER", "1");
      const priceError = makePriceError();
      const priceData = makeUnavailablePriceDataResult({
        error: priceError,
        context: {
          types_completed: [],
          resources_failed: ["UniqueWeapon"],
          line_counts_by_resource: { UniqueWeapon: 0 },
          status_codes_by_resource: { UniqueWeapon: 503 },
          item_count: 0,
        },
      });
      const getItems = await loadGetItems({
        price: priceData,
        currency: makeCurrencyDataResult({
          data: { catalyst: null, divineRate: null },
          context: { fetch_failed: true, error: currencyDownError },
        }),
      });

      if (unavailable) {
        await expect(getItems("standard")).resolves.toBeNull();
      } else {
        await expect(getItems("standard")).rejects.toBe(priceError);
      }
      expect(emitWideEvent).toHaveBeenCalledTimes(1);
      expect(emitWideEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          event_name: "item_data_fetch",
          outcome: "error",
          prices: priceData.context,
          currency: expect.objectContaining({
            fetch_failed: true,
            has_catalyst: false,
            has_divine_rate: false,
            error: expect.objectContaining({ message: "currency down" }),
          }),
          error: expect.objectContaining({
            name: "ExternalApiError",
            message: "prices down",
          }),
        }),
      );
    },
  );

  it.each([{ status: "partial" }, { status: "unavailable" }] as const)(
    "throws only the currency rejection with $status emergency price data",
    async ({ status }) => {
      allowEmergencyPrerender();
      const priceError = makePriceError({ kind: "network" });
      const priceData =
        status === "partial"
          ? makePriceDataResult({ error: priceError })
          : makeUnavailablePriceDataResult({ error: priceError });
      const currencyError = new Error("unexpected currency failure");
      const getItems = await loadGetItems({
        price: priceData,
        currency: currencyError,
      });

      await expect(getItems("standard")).rejects.toBe(currencyError);
      expect(emitWideEvent).toHaveBeenCalledTimes(1);
      expect(emitWideEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          event_name: "item_data_fetch",
          outcome: "error",
          prices: priceData.context,
          error: expect.objectContaining({
            name: "Error",
            message: "unexpected currency failure",
          }),
        }),
      );
      expect(emitWideEvent.mock.calls[0][0]).not.toHaveProperty("currency");
    },
  );

  it.each([{ status: "partial" }, { status: "unavailable" }] as const)(
    "preserves AggregateError for $status price and unexpected currency failures in strict mode",
    async ({ status }) => {
      vi.stubEnv("NEXT_PHASE", "phase-production-build");
      const priceError = makePriceError({ kind: "network" });
      const priceData =
        status === "partial"
          ? makePriceDataResult({ error: priceError })
          : makeUnavailablePriceDataResult({ error: priceError });
      const currencyError = new Error("unexpected currency failure");
      const getItems = await loadGetItems({
        price: priceData,
        currency: currencyError,
      });

      const error = await getItems("standard").catch((error: unknown) => error);

      expect(error).toBeInstanceOf(AggregateError);
      expect(error).toMatchObject({
        message: "Item data fetch failed",
        errors: [priceError, currencyError],
      });
      expect(emitWideEvent).toHaveBeenCalledTimes(1);
      expect(emitWideEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          event_name: "item_data_fetch",
          outcome: "error",
          prices: priceData.context,
          error: expect.objectContaining({
            name: "AggregateError",
            message: "Item data fetch failed",
          }),
        }),
      );
      expect(emitWideEvent.mock.calls[0][0]).not.toHaveProperty("currency");
    },
  );
});

describe("item data cache keys", () => {
  it.each([
    {
      name: "normal build",
      phase: "phase-production-build",
      override: undefined,
      mode: "strict",
    },
    {
      name: "emergency build",
      phase: "phase-production-build",
      override: "1",
      mode: "emergency",
    },
    {
      name: "runtime with the override present",
      phase: "phase-production-server",
      override: "1",
      mode: "strict",
    },
  ])("uses the $mode key for a $name", async ({ phase, override, mode }) => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PHASE", phase);
    if (override) vi.stubEnv("ALLOW_UNAVAILABLE_PRERENDER", override);
    unstableCacheMock.mockReturnValueOnce(vi.fn());
    const getItems = await loadGetItems();

    await getItems("standard");

    expect(unstableCacheMock).toHaveBeenCalledWith(
      expect.any(Function),
      ["standard", "item-level-cap-v1", mode],
      { tags: ["items-standard"], revalidate: 3600 },
    );
  });
});
