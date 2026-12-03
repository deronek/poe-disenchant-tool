import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { unstableCacheMock } = vi.hoisted(() => ({
  unstableCacheMock: vi.fn((fn: () => unknown) => fn),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  unstable_cache: unstableCacheMock,
}));
vi.mock("next/server", () => ({
  after: (task: Promise<unknown> | (() => unknown)) => {
    if (typeof task === "function") {
      return task();
    }

    return task;
  },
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

afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

beforeEach(() => {
  vi.resetModules();
});

describe("item data wide event logging", () => {
  it("keeps successful item data responses when telemetry emission fails", async () => {
    emitWideEvent.mockRejectedValueOnce(new Error("telemetry down"));
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    vi.doMock("@/lib/prices", () => ({
      getPriceData: vi.fn().mockResolvedValue({
        items: [
          {
            type: "UniqueWeapon",
            name: "Known Item",
            chaos: 10,
            divine: 0.05,
            baseType: "Base",
            icon: "https://example.com/item.png",
            listingCount: 5,
            itemType: "Weapon",
          },
        ],
        context: {
          source: "poe_ninja",
          types_requested: ["UniqueWeapon", "UniqueArmour", "UniqueAccessory"],
          types_completed: ["UniqueWeapon", "UniqueArmour", "UniqueAccessory"],
          resources_failed: [],
          line_counts_by_resource: { UniqueWeapon: 1 },
          status_codes_by_resource: { UniqueWeapon: 200 },
          item_count: 1,
        },
      }),
      getCurrencyData: vi.fn().mockResolvedValue({
        data: {
          catalyst: { id: "abrasive-catalyst", primaryValue: 2 },
          divineRate: 0.005,
        },
        context: {
          source: "poe_ninja",
          status_code: 200,
          fetch_failed: false,
          has_catalyst: true,
          has_divine_rate: true,
        },
      }),
    }));

    const { getItems } = await import("@/lib/item-data/item-data");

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

  it("emits one canonical event on success with embedded prices and currency context", async () => {
    vi.doMock("@/lib/prices", () => ({
      getPriceData: vi.fn().mockResolvedValue({
        items: [
          {
            type: "UniqueWeapon",
            name: "Known Item",
            chaos: 10,
            divine: 0.05,
            baseType: "Base",
            icon: "https://example.com/item.png",
            listingCount: 5,
            itemType: "Weapon",
          },
          {
            type: "UniqueWeapon",
            name: "Missing Dust Item",
            chaos: 12,
            divine: 0.06,
            baseType: "Base",
            icon: "https://example.com/item-2.png",
            listingCount: 3,
            itemType: "Weapon",
          },
        ],
        context: {
          source: "poe_ninja",
          types_requested: ["UniqueWeapon", "UniqueArmour", "UniqueAccessory"],
          types_completed: ["UniqueWeapon", "UniqueArmour", "UniqueAccessory"],
          resources_failed: [],
          line_counts_by_resource: { UniqueWeapon: 2 },
          status_codes_by_resource: { UniqueWeapon: 200 },
          item_count: 2,
        },
      }),
      getCurrencyData: vi.fn().mockResolvedValue({
        data: {
          catalyst: { id: "abrasive-catalyst", primaryValue: 2 },
          divineRate: 0.005,
        },
        context: {
          source: "poe_ninja",
          status_code: 200,
          fetch_failed: false,
          has_catalyst: true,
          has_divine_rate: true,
        },
      }),
    }));

    const { getItems } = await import("@/lib/item-data/item-data");

    const result = await getItems("standard");

    expect(result.items).toHaveLength(1);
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
        prices: expect.objectContaining({
          source: "poe_ninja",
          item_count: 2,
        }),
        currency: expect.objectContaining({
          source: "poe_ninja",
          fetch_failed: false,
        }),
      }),
    );
  });

  it("throws when filtering leaves no usable items and retains diagnostics", async () => {
    const priceContext = {
      source: "poe.ninja",
      resources_failed: [],
      invalid_line_count: 0,
      item_count: 2,
    };
    const items = ["Missing Dust Item", "Curio of Consumption"].map(
      (name, index) => ({
        type: "UniqueWeapon",
        name,
        chaos: 10 + index,
        divine: 0.05,
        baseType: "Base",
        icon: "https://example.com/item.png",
        listingCount: 5,
        itemType: "Weapon",
      }),
    );

    vi.doMock("@/lib/prices", () => ({
      getPriceData: vi.fn().mockResolvedValue({
        items,
        context: priceContext,
      }),
      getCurrencyData: vi.fn().mockResolvedValue({
        data: {
          catalyst: { id: "abrasive-catalyst", primaryValue: 2 },
          divineRate: 0.005,
        },
        context: {
          source: "poe.ninja",
          fetch_failed: false,
          has_catalyst: true,
          has_divine_rate: true,
        },
      }),
    }));

    const { ExternalApiError } = await import("@/lib/prices/external-api");
    const { getItems } = await import("@/lib/item-data/item-data");
    const error = await getItems("standard").catch((reason: unknown) => reason);

    expect(error).toBeInstanceOf(ExternalApiError);
    expect(error).toMatchObject({
      source: "prices",
      resource: "all-types",
      kind: "empty-data",
      message:
        "Price fetch produced zero usable items after dust matching for Standard",
      context: { prices: priceContext },
    });
    expect(emitWideEvent).toHaveBeenCalledTimes(1);
    expect(emitWideEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        event_name: "item_data_fetch",
        outcome: "error",
        prices: priceContext,
        item_data: expect.objectContaining({
          item_count: 0,
          missing_dust_count: 1,
          missing_dust_examples: ["Missing Dust Item"],
          ignored_item_count: 1,
        }),
        error: expect.objectContaining({
          name: "ExternalApiError",
          message:
            "Price fetch produced zero usable items after dust matching for Standard",
        }),
      }),
    );
  });

  it("returns emergency partial item data and emits a degraded event", async () => {
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    vi.stubEnv("ALLOW_UNAVAILABLE_PRERENDER", "1");
    vi.doMock("@/lib/prices", () => ({
      getPriceData: vi.fn().mockResolvedValue({
        items: [
          {
            type: "UniqueWeapon",
            name: "Known Item",
            chaos: 10,
            divine: 0.05,
            baseType: "Base",
            icon: "https://example.com/item.png",
            listingCount: 5,
            itemType: "Weapon",
          },
        ],
        context: {
          source: "poe.ninja",
          types_completed: ["UniqueWeapon", "UniqueAccessory"],
          resources_failed: ["UniqueArmour"],
          errors_by_resource: {
            UniqueArmour: {
              source: "prices",
              league: "standard",
              resource: "UniqueArmour",
              kind: "http",
              status_code: 503,
              message: "armour prices down",
            },
          },
          item_count: 1,
        },
      }),
      getCurrencyData: vi.fn().mockResolvedValue({
        data: {
          catalyst: { id: "abrasive-catalyst", primaryValue: 2 },
          divineRate: 0.005,
        },
        context: {
          source: "poe.ninja",
          fetch_failed: false,
          has_catalyst: true,
          has_divine_rate: true,
        },
      }),
    }));

    const { getItems } = await import("@/lib/item-data/item-data");

    const result = await getItems("standard");

    expect(result).toMatchObject({
      items: [expect.objectContaining({ name: "Known Item" })],
      dataStatus: {
        prices: {
          failedResources: ["UniqueArmour"],
          invalidLineCount: 0,
        },
        currency: {
          usedDefaultCatalystPrice: false,
          usedDefaultDivineRate: false,
        },
      },
    });
    expect(emitWideEvent).toHaveBeenCalledTimes(1);
    expect(emitWideEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        event_name: "item_data_fetch",
        outcome: "degraded",
        message: "Item data fetch completed with errors",
        prices: expect.objectContaining({
          resources_failed: ["UniqueArmour"],
          errors_by_resource: expect.objectContaining({
            UniqueArmour: expect.objectContaining({ kind: "http" }),
          }),
        }),
      }),
    );
  });

  it("keeps emergency price diagnostics in the wide event and exposes display-safe status", async () => {
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    vi.stubEnv("ALLOW_UNAVAILABLE_PRERENDER", "1");
    const priceContext = {
      source: "poe.ninja",
      types_requested: ["UniqueWeapon"],
      types_completed: ["UniqueWeapon"],
      resources_failed: [],
      invalid_line_count: 2,
      invalid_line_counts_by_resource: { UniqueWeapon: 2 },
      invalid_line_samples: [
        {
          resource: "UniqueWeapon",
          line_index: 0,
          issues: [{ message: "Zod issue must stay server-side" }],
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
        UniqueWeapon: {
          message: "invalid rows",
          cause: { message: "error cause must stay server-side" },
        },
      },
      item_count: 1,
    };

    vi.doMock("@/lib/prices", () => ({
      getPriceData: vi.fn().mockResolvedValue({
        items: [
          {
            type: "UniqueWeapon",
            name: "Known Item",
            chaos: 10,
            divine: 0.05,
            baseType: "Base",
            icon: "https://example.com/item.png",
            listingCount: 5,
            itemType: "Weapon",
          },
        ],
        context: priceContext,
      }),
      getCurrencyData: vi.fn().mockResolvedValue({
        data: {
          catalyst: { id: "abrasive-catalyst", primaryValue: 2 },
          divineRate: 0.005,
        },
        context: {
          source: "poe.ninja",
          fetch_failed: false,
          has_catalyst: true,
          has_divine_rate: true,
        },
      }),
    }));

    const { getItems } = await import("@/lib/item-data/item-data");

    const result = await getItems("standard");

    expect(result.dataStatus).toEqual({
      prices: { failedResources: [], invalidLineCount: 2 },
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
        prices: priceContext,
      }),
    );
  });

  it("keeps missing itemType diagnostics out of status and reports success alone", async () => {
    const priceContext = {
      source: "poe.ninja",
      types_requested: ["UniqueWeapon"],
      types_completed: ["UniqueWeapon"],
      resources_failed: [],
      invalid_line_count: 0,
      invalid_line_counts_by_resource: {},
      invalid_line_samples: [],
      missing_item_type_count: 2,
      missing_item_type_counts_by_resource: { UniqueWeapon: 2 },
      missing_item_type_items: [
        {
          resource: "UniqueWeapon",
          line_index: 1,
          name: "Missing Type A",
          details_id: "missing-type-a",
          base_type: "Base A",
        },
        {
          resource: "UniqueWeapon",
          line_index: 2,
          name: "Missing Type B",
          details_id: "missing-type-b",
          base_type: "Base B",
        },
      ],
      attempt_counts_by_resource: { UniqueWeapon: 1 },
      item_count: 1,
    };

    vi.doMock("@/lib/prices", () => ({
      getPriceData: vi.fn().mockResolvedValue({
        items: [
          {
            type: "UniqueWeapon",
            name: "Known Item",
            chaos: 10,
            divine: 0.05,
            baseType: "Base",
            icon: "https://example.com/item.png",
            listingCount: 5,
            itemType: "Weapon",
          },
        ],
        context: priceContext,
      }),
      getCurrencyData: vi.fn().mockResolvedValue({
        data: {
          catalyst: { id: "abrasive-catalyst", primaryValue: 2 },
          divineRate: 0.005,
        },
        context: {
          source: "poe.ninja",
          fetch_failed: false,
          has_catalyst: true,
          has_divine_rate: true,
        },
      }),
    }));

    const { getItems } = await import("@/lib/item-data/item-data");

    const result = await getItems("standard");

    expect(result.dataStatus).toEqual({
      prices: { failedResources: [], invalidLineCount: 0 },
      currency: {
        usedDefaultCatalystPrice: false,
        usedDefaultDivineRate: false,
      },
    });
    expect(emitWideEvent).toHaveBeenCalledTimes(1);
    expect(emitWideEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        event_name: "item_data_fetch",
        outcome: "success",
        prices: priceContext,
      }),
    );
  });

  it("returns priced items with fulfilled currency fallbacks", async () => {
    vi.doMock("@/lib/prices", () => ({
      getPriceData: vi.fn().mockResolvedValue({
        items: [
          {
            type: "UniqueWeapon",
            name: "Known Item",
            chaos: 10,
            divine: 0.05,
            baseType: "Base",
            icon: "https://example.com/item.png",
            listingCount: 5,
            itemType: "Weapon",
          },
        ],
        context: {
          source: "poe.ninja",
          resources_failed: [],
          invalid_line_count: 0,
          item_count: 1,
        },
      }),
      getCurrencyData: vi.fn().mockResolvedValue({
        data: { catalyst: null, divineRate: null },
        context: {
          source: "poe.ninja",
          status_code: 503,
          fetch_failed: true,
          has_catalyst: false,
          has_divine_rate: false,
          error: { message: "currency down" },
        },
      }),
    }));

    const { getItems } = await import("@/lib/item-data/item-data");

    const result = await getItems("standard");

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

  it("emits one canonical event with price error context and degraded currency context", async () => {
    emitWideEvent.mockRejectedValueOnce(new Error("telemetry down"));
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const { ExternalApiError } = await import("@/lib/prices/external-api");

    vi.doMock("@/lib/prices", () => ({
      getPriceData: vi.fn().mockRejectedValue(
        new ExternalApiError({
          source: "prices",
          league: "standard",
          resource: "UniqueWeapon",
          kind: "http",
          message: "prices down",
          status: 503,
          context: {
            prices: {
              source: "poe.ninja",
              types_requested: ["UniqueWeapon"],
              types_completed: [],
              resources_failed: ["UniqueWeapon"],
              line_counts_by_resource: { UniqueWeapon: 0 },
              status_codes_by_resource: { UniqueWeapon: 503 },
              errors_by_resource: {
                UniqueWeapon: {
                  source: "prices",
                  league: "standard",
                  resource: "UniqueWeapon",
                  kind: "http",
                  status_code: 503,
                  message: "prices down",
                },
              },
              item_count: 0,
            },
          },
        }),
      ),
      getCurrencyData: vi.fn().mockResolvedValue({
        data: {
          catalyst: null,
          divineRate: null,
        },
        context: {
          source: "poe_ninja",
          fetch_failed: true,
          has_catalyst: false,
          has_divine_rate: false,
        },
      }),
    }));

    const { getItems } = await import("@/lib/item-data/item-data");

    await expect(getItems("standard")).rejects.toThrow("prices down");
    expect(emitWideEvent).toHaveBeenCalledTimes(1);
    expect(consoleError).toHaveBeenCalledWith(
      "Failed to emit item_data_fetch telemetry",
      expect.objectContaining({ message: "telemetry down" }),
      expect.objectContaining({
        event_name: "item_data_fetch",
        league: "standard",
        outcome: "error",
      }),
    );
    expect(emitWideEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        event_name: "item_data_fetch",
        outcome: "error",
        prices: expect.objectContaining({
          source: "poe.ninja",
          resources_failed: ["UniqueWeapon"],
          status_codes_by_resource: { UniqueWeapon: 503 },
          item_count: 0,
        }),
        currency: expect.objectContaining({
          source: "poe_ninja",
          fetch_failed: true,
        }),
        error: expect.objectContaining({
          message: "prices down",
        }),
      }),
    );
  });

  it("emits one canonical event before rethrowing upstream currency errors", async () => {
    vi.doMock("@/lib/prices", () => ({
      getPriceData: vi.fn().mockResolvedValue({
        items: [
          {
            type: "UniqueWeapon",
            name: "Known Item",
            chaos: 10,
            divine: 0.05,
            baseType: "Base",
            icon: "https://example.com/item.png",
            listingCount: 5,
            itemType: "Weapon",
          },
        ],
        context: {
          source: "poe_ninja",
          types_requested: ["UniqueWeapon", "UniqueArmour", "UniqueAccessory"],
          types_completed: ["UniqueWeapon", "UniqueArmour", "UniqueAccessory"],
          resources_failed: [],
          line_counts_by_resource: { UniqueWeapon: 1 },
          status_codes_by_resource: { UniqueWeapon: 200 },
          item_count: 1,
        },
      }),
      getCurrencyData: vi.fn().mockRejectedValue(new Error("currency down")),
    }));

    const { getItems } = await import("@/lib/item-data/item-data");

    await expect(getItems("standard")).rejects.toThrow("currency down");
    expect(emitWideEvent).toHaveBeenCalledTimes(1);
    expect(emitWideEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        event_name: "item_data_fetch",
        outcome: "error",
        prices: expect.objectContaining({
          source: "poe_ninja",
          item_count: 1,
        }),
        error: expect.objectContaining({
          message: "currency down",
        }),
      }),
    );
  });

  it("returns the direct price error when expected price and currency failures coincide", async () => {
    vi.stubEnv("ALLOW_UNAVAILABLE_PRERENDER", "1");
    const { ExternalApiError } = await import("@/lib/prices/external-api");
    const priceError = new ExternalApiError({
      source: "prices",
      league: "standard",
      resource: "UniqueWeapon",
      kind: "http",
      message: "prices down",
      status: 503,
      context: {
        prices: {
          source: "poe.ninja",
          types_requested: ["UniqueWeapon"],
          types_completed: [],
          resources_failed: ["UniqueWeapon"],
          line_counts_by_resource: { UniqueWeapon: 0 },
          status_codes_by_resource: { UniqueWeapon: 503 },
          errors_by_resource: {
            UniqueWeapon: {
              source: "prices",
              league: "standard",
              resource: "UniqueWeapon",
              kind: "http",
              status_code: 503,
              message: "prices down",
            },
          },
          item_count: 0,
        },
      },
    });
    vi.doMock("@/lib/prices", () => ({
      getPriceData: vi.fn().mockRejectedValue(priceError),
      getCurrencyData: vi.fn().mockResolvedValue({
        data: { catalyst: null, divineRate: null },
        context: {
          source: "poe.ninja",
          fetch_failed: true,
          has_catalyst: false,
          has_divine_rate: false,
          error: { message: "currency down" },
        },
      }),
    }));

    const { getItems } = await import("@/lib/item-data/item-data");

    await expect(getItems("standard")).rejects.toBe(priceError);
    expect(emitWideEvent).toHaveBeenCalledTimes(1);
    expect(emitWideEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        event_name: "item_data_fetch",
        outcome: "error",
        prices: priceError.context?.prices,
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
  });

  it("preserves AggregateError for price and unexpected currency failures", async () => {
    vi.stubEnv("ALLOW_UNAVAILABLE_PRERENDER", "1");
    const { ExternalApiError } = await import("@/lib/prices/external-api");
    const priceError = new ExternalApiError({
      source: "prices",
      league: "standard",
      resource: "UniqueWeapon",
      kind: "network",
      message: "prices down",
      context: {
        prices: {
          source: "poe.ninja",
          resources_failed: ["UniqueWeapon"],
          item_count: 0,
        },
      },
    });
    const currencyError = new Error("unexpected currency failure");

    vi.doMock("@/lib/prices", () => ({
      getPriceData: vi.fn().mockRejectedValue(priceError),
      getCurrencyData: vi.fn().mockRejectedValue(currencyError),
    }));

    const { getItems } = await import("@/lib/item-data/item-data");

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
        prices: priceError.context?.prices,
        currency: {},
        error: expect.objectContaining({
          name: "AggregateError",
          message: "Item data fetch failed",
        }),
      }),
    );
  });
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
    const { getItems } = await import("@/lib/item-data/item-data");

    await getItems("standard");

    expect(unstableCacheMock).toHaveBeenCalledWith(
      expect.any(Function),
      ["standard", mode],
      { tags: ["items-standard"], revalidate: 3600 },
    );
  });
});
