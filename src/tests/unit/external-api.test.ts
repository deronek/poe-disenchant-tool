import type { PriceFetchContext } from "@/lib/prices/prices";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  unstable_cache: (fn: () => unknown) => fn,
}));

// prices/currency read NODE_ENV and NEXT_PHASE at import time via utils-server,
// so each test needs a fresh module graph after stubbing env vars.

const resources = ["UniqueWeapon", "UniqueArmour", "UniqueAccessory"] as const;
type Resource = (typeof resources)[number];

const validLine = (name: string) => ({
  name,
  chaosValue: 10,
  divineValue: 0.05,
  baseType: "Base",
  icon: "https://example.com/item.png",
  listingCount: 5,
  detailsId: name.toLowerCase().replaceAll(" ", "-"),
  itemType: "Weapon",
});

const missingItemTypeLine = (name: string) => {
  const line: Record<string, unknown> = validLine(name);
  delete line.itemType;
  return line;
};

const jsonResponse = (payload: unknown, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  statusText: status === 200 ? "OK" : "Request failed",
  json: vi.fn().mockResolvedValue(payload),
});

const linesResponse = (lines: unknown[]) => jsonResponse({ lines });

const stubPriceFetch = (
  getResponse: (resource: Resource, attempt: number) => unknown,
) => {
  const attempts = new Map<Resource, number>();
  const fetch = vi.fn().mockImplementation((input) => {
    const resource = new URL(String(input)).searchParams.get(
      "type",
    ) as Resource;
    const attempt = (attempts.get(resource) ?? 0) + 1;
    attempts.set(resource, attempt);
    return Promise.resolve().then(() => getResponse(resource, attempt));
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
};

const loadPrices = async (
  environment: "production" | "development" = "production",
  phase?: string,
) => {
  vi.resetModules();
  vi.stubEnv("NODE_ENV", environment);
  if (phase) vi.stubEnv("NEXT_PHASE", phase);
  return import("@/lib/prices/prices");
};

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("external API error handling", () => {
  it("does not retry non-transient 4xx responses", async () => {
    const fetch = stubPriceFetch(() => jsonResponse({}, 400));
    const { getPriceData } = await loadPrices();

    await expect(getPriceData("standard")).rejects.toMatchObject({
      name: "ExternalApiError",
      source: "prices",
      kind: "http",
      status: 400,
      context: {
        prices: {
          source: "poe.ninja",
          types_requested: [...resources],
          types_completed: [],
          resources_failed: [...resources],
          line_counts_by_resource: {
            UniqueWeapon: 0,
            UniqueArmour: 0,
            UniqueAccessory: 0,
          },
          invalid_line_count: 0,
          missing_item_type_count: 0,
          status_codes_by_resource: {
            UniqueWeapon: 400,
            UniqueArmour: 400,
            UniqueAccessory: 400,
          },
          attempt_counts_by_resource: {
            UniqueWeapon: 1,
            UniqueArmour: 1,
            UniqueAccessory: 1,
          },
          item_count: 0,
        },
      },
    });
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it.each(["phase-production-server", "phase-production-build"])(
    "throws when every resource returns no items during %s",
    async (phase) => {
      stubPriceFetch(() => linesResponse([]));
      const { getPriceData } = await loadPrices("production", phase);

      await expect(getPriceData("standard")).rejects.toMatchObject({
        name: "ExternalApiError",
        resource: "UniqueWeapon",
        kind: "empty-data",
        context: {
          prices: {
            resources_failed: [...resources],
            types_completed: [],
            invalid_line_count: 0,
            invalid_line_samples: [],
            missing_item_type_count: 0,
            missing_item_type_items: [],
            item_count: 0,
          },
        },
      });
    },
  );

  it.each(["phase-production-server", "phase-production-build"])(
    "throws when any resource fails during %s",
    async (phase) => {
      stubPriceFetch((resource) =>
        resource === "UniqueArmour"
          ? jsonResponse({}, 400)
          : linesResponse([validLine(`${resource} Item`)]),
      );
      const { getPriceData } = await loadPrices("production", phase);

      await expect(getPriceData("standard")).rejects.toMatchObject({
        resource: "UniqueArmour",
        kind: "http",
        context: {
          prices: {
            types_completed: ["UniqueWeapon", "UniqueAccessory"],
            resources_failed: ["UniqueArmour"],
            item_count: 2,
          },
        },
      });
    },
  );

  it("returns partial data with failure context during an emergency build", async () => {
    stubPriceFetch((resource) =>
      resource === "UniqueArmour"
        ? jsonResponse({}, 400)
        : linesResponse([validLine(`${resource} Item`)]),
    );
    vi.stubEnv("ALLOW_UNAVAILABLE_PRERENDER", "1");
    const { getPriceData } = await loadPrices(
      "production",
      "phase-production-build",
    );

    await expect(getPriceData("standard")).resolves.toMatchObject({
      items: expect.arrayContaining([
        expect.objectContaining({ name: "UniqueWeapon Item" }),
        expect.objectContaining({ name: "UniqueAccessory Item" }),
      ]),
      context: {
        types_completed: ["UniqueWeapon", "UniqueAccessory"],
        resources_failed: ["UniqueArmour"],
        line_counts_by_resource: {
          UniqueWeapon: 1,
          UniqueArmour: 0,
          UniqueAccessory: 1,
        },
        status_codes_by_resource: {
          UniqueWeapon: 200,
          UniqueArmour: 400,
          UniqueAccessory: 200,
        },
        errors_by_resource: {
          UniqueArmour: {
            source: "prices",
            league: "standard",
            resource: "UniqueArmour",
            kind: "http",
            status_code: 400,
          },
        },
        attempt_counts_by_resource: {
          UniqueWeapon: 1,
          UniqueArmour: 1,
          UniqueAccessory: 1,
        },
        item_count: 2,
      },
    });
  });

  it.each(["phase-production-server", "phase-production-build"])(
    "throws when any row is malformed during %s",
    async (phase) => {
      stubPriceFetch((resource) =>
        resource === "UniqueWeapon"
          ? linesResponse([validLine("Survivor"), { bad: "payload" }])
          : linesResponse([validLine(`${resource} Item`)]),
      );
      const { getPriceData } = await loadPrices("production", phase);

      await expect(getPriceData("standard")).rejects.toMatchObject({
        resource: "UniqueWeapon",
        kind: "schema",
        context: {
          prices: {
            invalid_line_count: 1,
            resources_failed: [],
            item_count: 3,
          },
        },
      });
    },
  );

  it("keeps valid rows and raw diagnostics during an emergency build", async () => {
    const invalidPayload = { name: "Broken", chaosValue: "not-a-number" };
    const fetch = stubPriceFetch((resource) => {
      if (resource !== "UniqueWeapon") {
        return linesResponse([validLine(`${resource} Item`)]);
      }
      return linesResponse([
        validLine("Survivor"),
        invalidPayload,
        missingItemTypeLine("Missing One"),
        null,
        validLine("Second Survivor"),
        missingItemTypeLine("Missing Two"),
      ]);
    });
    vi.stubEnv("ALLOW_UNAVAILABLE_PRERENDER", "1");
    const { getPriceData } = await loadPrices(
      "production",
      "phase-production-build",
    );

    const result = await getPriceData("standard");

    expect(result.items).toHaveLength(4);
    expect(result.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: "Survivor" }),
        expect.objectContaining({ name: "Second Survivor" }),
      ]),
    );
    expect(result.context).toMatchObject({
      types_completed: [...resources],
      resources_failed: [],
      errors_by_resource: {},
      invalid_line_count: 2,
      invalid_line_counts_by_resource: { UniqueWeapon: 2 },
      missing_item_type_count: 2,
      missing_item_type_counts_by_resource: { UniqueWeapon: 2 },
      attempt_counts_by_resource: {
        UniqueWeapon: 1,
        UniqueArmour: 1,
        UniqueAccessory: 1,
      },
    });
    expect(result.context.invalid_line_samples).toHaveLength(2);
    expect(result.context.invalid_line_samples[0]).toMatchObject({
      resource: "UniqueWeapon",
      line_index: 1,
      payload: invalidPayload,
      issues: expect.arrayContaining([
        expect.objectContaining({
          code: "invalid_type",
          path: ["chaosValue"],
        }),
      ]),
    });
    expect(result.context.invalid_line_samples[0].payload).toBe(invalidPayload);
    expect(result.context.invalid_line_samples[1]).toMatchObject({
      resource: "UniqueWeapon",
      line_index: 3,
      payload: null,
      issues: expect.any(Array),
    });
    expect(result.context.missing_item_type_items).toEqual([
      {
        resource: "UniqueWeapon",
        line_index: 2,
        name: "Missing One",
        details_id: "missing-one",
        base_type: "Base",
      },
      {
        resource: "UniqueWeapon",
        line_index: 5,
        name: "Missing Two",
        details_id: "missing-two",
        base_type: "Base",
      },
    ]);
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("counts every invalid row during an emergency build", async () => {
    const invalidRows = Array.from({ length: 12 }, (_, index) => ({
      name: `Invalid ${index}`,
    }));
    stubPriceFetch((resource) =>
      linesResponse([
        validLine(`${resource} Item`),
        ...invalidRows,
        missingItemTypeLine(`${resource} Missing`),
      ]),
    );
    vi.stubEnv("ALLOW_UNAVAILABLE_PRERENDER", "1");
    const { getPriceData } = await loadPrices(
      "production",
      "phase-production-build",
    );

    const result = await getPriceData("standard");

    expect(result.items).toHaveLength(3);
    expect(result.context.invalid_line_count).toBe(36);
    expect(result.context.invalid_line_counts_by_resource).toEqual({
      UniqueWeapon: 12,
      UniqueArmour: 12,
      UniqueAccessory: 12,
    });
    expect(result.context.invalid_line_samples).toHaveLength(30);
    for (const resource of resources) {
      const samples = result.context.invalid_line_samples.filter(
        (sample) => sample.resource === resource,
      );
      expect(samples).toHaveLength(10);
      expect(samples.map((sample) => sample.line_index)).toEqual([
        1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
      ]);
    }
    expect(result.context.missing_item_type_count).toBe(3);
    expect(result.context.missing_item_type_items).toHaveLength(3);
    expect(result.context.errors_by_resource).toEqual({});
  });

  it("allows an all-invalid resource during an emergency build without retrying", async () => {
    const fetch = stubPriceFetch((resource) =>
      resource === "UniqueWeapon"
        ? linesResponse([{ bad: "payload" }, null])
        : linesResponse([validLine(`${resource} Item`)]),
    );
    vi.stubEnv("ALLOW_UNAVAILABLE_PRERENDER", "1");
    const { getPriceData } = await loadPrices(
      "production",
      "phase-production-build",
    );

    const result = await getPriceData("standard");

    expect(result.items).toHaveLength(2);
    expect(result.context).toMatchObject({
      types_completed: ["UniqueArmour", "UniqueAccessory"],
      resources_failed: ["UniqueWeapon"],
      line_counts_by_resource: {
        UniqueWeapon: 0,
        UniqueArmour: 1,
        UniqueAccessory: 1,
      },
      invalid_line_count: 2,
      invalid_line_counts_by_resource: { UniqueWeapon: 2 },
      invalid_line_samples: [
        {
          resource: "UniqueWeapon",
          line_index: 0,
          payload: { bad: "payload" },
          issues: expect.any(Array),
        },
        {
          resource: "UniqueWeapon",
          line_index: 1,
          payload: null,
          issues: expect.any(Array),
        },
      ],
      errors_by_resource: {
        UniqueWeapon: {
          kind: "schema",
          status_code: 200,
          message: "Skipped 2 invalid UniqueWeapon price lines for Standard",
        },
      },
      item_count: 2,
    });
    expect(Object.keys(result.context.errors_by_resource)).toEqual([
      "UniqueWeapon",
    ]);
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("marks a resource with no usable rows as failed during an emergency build", async () => {
    stubPriceFetch((resource) =>
      resource === "UniqueWeapon"
        ? linesResponse([missingItemTypeLine("Missing Weapon Type")])
        : linesResponse([validLine(`${resource} Item`)]),
    );
    vi.stubEnv("ALLOW_UNAVAILABLE_PRERENDER", "1");
    const { getPriceData } = await loadPrices(
      "production",
      "phase-production-build",
    );

    const result = await getPriceData("standard");

    expect(result.items).toHaveLength(2);
    expect(result.context).toMatchObject({
      types_completed: ["UniqueArmour", "UniqueAccessory"],
      resources_failed: ["UniqueWeapon"],
      missing_item_type_count: 1,
      errors_by_resource: {
        UniqueWeapon: { kind: "empty-data", status_code: 200 },
      },
    });
  });

  it("throws with complete diagnostics when no items are usable", async () => {
    const invalidPayload = { bad: "weapon" };
    stubPriceFetch((resource) => {
      if (resource === "UniqueWeapon") {
        return linesResponse([
          invalidPayload,
          missingItemTypeLine("Weapon Missing"),
        ]);
      }
      if (resource === "UniqueArmour") {
        return linesResponse([missingItemTypeLine("Armour Missing")]);
      }
      return linesResponse([null, missingItemTypeLine("Accessory Missing")]);
    });
    const { getPriceData } = await loadPrices();

    const error = await getPriceData("standard").then(
      () => null,
      (reason: unknown) => reason,
    );

    expect(error).toMatchObject({
      name: "ExternalApiError",
      kind: "schema",
    });
    const context = (error as { context: { prices: PriceFetchContext } })
      .context.prices;
    expect(context).toMatchObject({
      types_completed: [],
      resources_failed: [...resources],
      invalid_line_count: 2,
      invalid_line_counts_by_resource: {
        UniqueWeapon: 1,
        UniqueAccessory: 1,
      },
      missing_item_type_count: 3,
      missing_item_type_counts_by_resource: {
        UniqueWeapon: 1,
        UniqueArmour: 1,
        UniqueAccessory: 1,
      },
      item_count: 0,
    });
    expect(context.invalid_line_samples).toEqual([
      {
        resource: "UniqueWeapon",
        line_index: 0,
        payload: invalidPayload,
        issues: expect.any(Array),
      },
      {
        resource: "UniqueAccessory",
        line_index: 0,
        payload: null,
        issues: expect.any(Array),
      },
    ]);
    expect(context.missing_item_type_items).toEqual([
      {
        resource: "UniqueWeapon",
        line_index: 1,
        name: "Weapon Missing",
        details_id: "weapon-missing",
        base_type: "Base",
      },
      {
        resource: "UniqueArmour",
        line_index: 0,
        name: "Armour Missing",
        details_id: "armour-missing",
        base_type: "Base",
      },
      {
        resource: "UniqueAccessory",
        line_index: 1,
        name: "Accessory Missing",
        details_id: "accessory-missing",
        base_type: "Base",
      },
    ]);
  });

  it("loads development data without fetch", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const { getPriceData } = await loadPrices("development");

    const result = await getPriceData("standard");

    expect(result.items.length).toBeGreaterThan(0);
    expect(result.context).toMatchObject({
      source: "poe.ninja",
      types_requested: [...resources],
      types_completed: [...resources],
      resources_failed: [],
      line_counts_by_resource: {
        UniqueWeapon: expect.any(Number),
        UniqueArmour: expect.any(Number),
        UniqueAccessory: expect.any(Number),
      },
      invalid_line_count: expect.any(Number),
      invalid_line_samples: expect.any(Array),
      missing_item_type_count: expect.any(Number),
      missing_item_type_items: expect.any(Array),
      status_codes_by_resource: {},
      errors_by_resource: {},
      attempt_counts_by_resource: {
        UniqueWeapon: 0,
        UniqueArmour: 0,
        UniqueAccessory: 0,
      },
      item_count: expect.any(Number),
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([429, 503])(
    "retries HTTP %i once and returns second-attempt items",
    async (status) => {
      const fetch = stubPriceFetch((resource, attempt) =>
        attempt === 1
          ? jsonResponse({}, status)
          : linesResponse([validLine(`${resource} Item`)]),
      );
      const { getPriceData } = await loadPrices();
      vi.useFakeTimers();

      const promise = getPriceData("standard");
      await vi.runAllTimersAsync();
      const result = await promise;

      expect(result.items).toHaveLength(3);
      expect(result.context.resources_failed).toEqual([]);
      expect(result.context.errors_by_resource).toEqual({});
      expect(result.context.attempt_counts_by_resource).toEqual({
        UniqueWeapon: 2,
        UniqueArmour: 2,
        UniqueAccessory: 2,
      });
      expect(fetch).toHaveBeenCalledTimes(6);
      for (const call of fetch.mock.calls) {
        expect(call[1].signal).toBeInstanceOf(AbortSignal);
      }
    },
  );

  it("stops after two transient HTTP failures and cancels unread bodies", async () => {
    const cancellations: Array<ReturnType<typeof vi.fn>> = [];
    const fetch = stubPriceFetch(() => {
      const cancel = vi.fn().mockResolvedValue(undefined);
      cancellations.push(cancel);
      return { ...jsonResponse({}, 503), body: { cancel } };
    });
    const { getPriceData } = await loadPrices();
    vi.useFakeTimers();

    const promise = getPriceData("standard");
    const rejection = expect(promise).rejects.toMatchObject({
      kind: "http",
      status: 503,
      context: {
        prices: {
          attempt_counts_by_resource: {
            UniqueWeapon: 2,
            UniqueArmour: 2,
            UniqueAccessory: 2,
          },
        },
      },
    });
    await vi.runAllTimersAsync();
    await rejection;

    expect(fetch).toHaveBeenCalledTimes(6);
    expect(cancellations).toHaveLength(6);
    for (const cancel of cancellations) {
      expect(cancel).toHaveBeenCalledTimes(1);
    }
  });

  it.each([
    ["network", () => new Error("network down")],
    [
      "timeout",
      () => new DOMException("The operation timed out", "TimeoutError"),
    ],
  ])(
    "retries a %s failure once and uses the successful response",
    async (_label, createError) => {
      const fetch = stubPriceFetch((resource, attempt) => {
        if (attempt === 1) throw createError();
        return linesResponse([validLine(`${resource} Item`)]);
      });
      const { getPriceData } = await loadPrices();
      vi.useFakeTimers();

      const promise = getPriceData("standard");
      await vi.runAllTimersAsync();
      const result = await promise;

      expect(result.items).toHaveLength(3);
      expect(result.context.resources_failed).toEqual([]);
      expect(result.context.attempt_counts_by_resource).toEqual({
        UniqueWeapon: 2,
        UniqueArmour: 2,
        UniqueAccessory: 2,
      });
      expect(fetch).toHaveBeenCalledTimes(6);
    },
  );

  it.each([
    ["network failure", () => new TypeError("terminated")],
    [
      "timeout",
      () => new DOMException("The operation timed out", "TimeoutError"),
    ],
  ])("retries a response-body %s once", async (_label, createError) => {
    const fetch = stubPriceFetch((resource, attempt) => {
      if (resource === "UniqueWeapon" && attempt === 1) {
        return {
          ok: true,
          status: 200,
          json: vi.fn().mockRejectedValue(createError()),
        };
      }
      return linesResponse([validLine(`${resource} Item`)]);
    });
    const { getPriceData } = await loadPrices();
    vi.useFakeTimers();

    const promise = getPriceData("standard");
    await vi.runAllTimersAsync();
    const result = await promise;

    expect(result.items).toHaveLength(3);
    expect(result.context.resources_failed).toEqual([]);
    expect(result.context.attempt_counts_by_resource).toEqual({
      UniqueWeapon: 2,
      UniqueArmour: 1,
      UniqueAccessory: 1,
    });
    expect(fetch).toHaveBeenCalledTimes(4);
  });

  it("keeps emergency partial data after a final response-body timeout", async () => {
    const fetch = stubPriceFetch((resource) => {
      if (resource === "UniqueWeapon") {
        return {
          ok: true,
          status: 200,
          json: vi
            .fn()
            .mockRejectedValue(
              new DOMException("The operation timed out", "TimeoutError"),
            ),
        };
      }
      return linesResponse([validLine(`${resource} Item`)]);
    });
    vi.stubEnv("ALLOW_UNAVAILABLE_PRERENDER", "1");
    const { getPriceData } = await loadPrices(
      "production",
      "phase-production-build",
    );
    vi.useFakeTimers();

    const promise = getPriceData("standard");
    await vi.runAllTimersAsync();
    const result = await promise;

    expect(result.items).toHaveLength(2);
    expect(result.context.resources_failed).toEqual(["UniqueWeapon"]);
    expect(result.context.errors_by_resource.UniqueWeapon).toMatchObject({
      kind: "network",
      status_code: 200,
    });
    expect(result.context.attempt_counts_by_resource).toEqual({
      UniqueWeapon: 2,
      UniqueArmour: 1,
      UniqueAccessory: 1,
    });
    expect(fetch).toHaveBeenCalledTimes(4);
  });

  it("keeps emergency partial data when the final fetch times out", async () => {
    const fetch = stubPriceFetch((resource) => {
      if (resource === "UniqueWeapon") {
        throw new DOMException("The operation timed out", "TimeoutError");
      }
      return linesResponse([validLine(`${resource} Item`)]);
    });
    vi.stubEnv("ALLOW_UNAVAILABLE_PRERENDER", "1");
    const { getPriceData } = await loadPrices(
      "production",
      "phase-production-build",
    );
    vi.useFakeTimers();

    const promise = getPriceData("standard");
    await vi.runAllTimersAsync();
    const result = await promise;

    expect(result.items).toHaveLength(2);
    expect(result.context.resources_failed).toEqual(["UniqueWeapon"]);
    expect(result.context.errors_by_resource.UniqueWeapon).toMatchObject({
      kind: "network",
    });
    expect(result.context.attempt_counts_by_resource).toEqual({
      UniqueWeapon: 2,
      UniqueArmour: 1,
      UniqueAccessory: 1,
    });
    expect(fetch).toHaveBeenCalledTimes(4);
  });

  it.each([
    {
      label: "malformed JSON",
      response: () => ({
        ok: true,
        status: 200,
        json: vi.fn().mockRejectedValue(new SyntaxError("Unexpected token <")),
      }),
    },
    {
      label: "top-level schema failure",
      response: () => jsonResponse({ lines: "not-an-array" }),
    },
  ])("does not retry $label", async ({ response }) => {
    const fetch = stubPriceFetch(response);
    const { getPriceData } = await loadPrices();

    await expect(getPriceData("standard")).rejects.toMatchObject({
      kind: "schema",
      status: 200,
      context: {
        prices: {
          attempt_counts_by_resource: {
            UniqueWeapon: 1,
            UniqueArmour: 1,
            UniqueAccessory: 1,
          },
        },
      },
    });
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("does not reclassify unexpected application exceptions", async () => {
    const applicationError = new Error("parser exploded");
    stubPriceFetch((resource) => {
      if (resource !== "UniqueWeapon") {
        return linesResponse([validLine(`${resource} Item`)]);
      }
      const payload = {};
      Object.defineProperty(payload, "lines", {
        get() {
          throw applicationError;
        },
      });
      return jsonResponse(payload);
    });
    const { getPriceData } = await loadPrices();

    await expect(getPriceData("standard")).rejects.toBe(applicationError);
  });

  it("returns degraded currency status with fallback defaults", async () => {
    vi.resetModules();
    vi.stubEnv("NODE_ENV", "production");

    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new Error("network down")),
    );

    const { getCurrencyData } = await import("@/lib/prices/currency");

    const { data, context } = await getCurrencyData("standard");

    expect(data.catalyst).toBeNull();
    expect(data.divineRate).toBeNull();
    expect(context.fetch_failed).toBe(true);
    expect(context.status_code).toBeUndefined();
  });

  it("times out currency without retrying and returns fallback data", async () => {
    vi.resetModules();
    vi.stubEnv("NODE_ENV", "production");

    const fetch = vi
      .fn()
      .mockRejectedValue(
        new DOMException("The operation timed out", "TimeoutError"),
      );
    vi.stubGlobal("fetch", fetch);

    const { getCurrencyData } = await import("@/lib/prices/currency");
    const { data, context } = await getCurrencyData("standard");

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
    expect(data).toEqual({ catalyst: null, divineRate: null });
    expect(context).toMatchObject({
      fetch_failed: true,
      error: { kind: "network" },
    });
  });

  it("classifies malformed currency JSON as schema failure with preserved status", async () => {
    vi.resetModules();
    vi.stubEnv("NODE_ENV", "production");

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: vi.fn().mockRejectedValue(new SyntaxError("Unexpected token <")),
      }),
    );

    const { getCurrencyData } = await import("@/lib/prices/currency");

    const { data, context } = await getCurrencyData("standard");

    expect(data.catalyst).toBeNull();
    expect(data.divineRate).toBeNull();
    expect(context).toMatchObject({
      fetch_failed: true,
      status_code: 200,
      has_catalyst: false,
      has_divine_rate: false,
      error: expect.objectContaining({
        source: "currency",
        kind: "schema",
        status_code: 200,
        message: "Malformed JSON for currency payload for Standard",
      }),
    });
  });

  it("keeps currency success but marks missing divine rate", async () => {
    vi.resetModules();
    vi.stubEnv("NODE_ENV", "production");

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: vi.fn().mockResolvedValue({
          lines: [{ id: "abrasive-catalyst", primaryValue: 2 }],
          items: [
            {
              id: "abrasive-catalyst",
              name: "Abrasive Catalyst",
              image: "/gen/image/abrasive-catalyst.png",
            },
          ],
          core: { rates: {} },
        }),
      }),
    );

    const { getCurrencyData } = await import("@/lib/prices/currency");

    const { data, context } = await getCurrencyData("standard");

    expect(data.catalyst).toEqual({
      id: "abrasive-catalyst",
      primaryValue: 2,
      details: {
        name: "Abrasive Catalyst",
        icon: "https://web.poecdn.com/gen/image/abrasive-catalyst.png",
      },
    });
    expect(data.divineRate).toBeNull();
    expect(context.fetch_failed).toBe(false);
    expect(context.status_code).toBe(200);
  });

  it("keeps valid currency prices when catalyst metadata is incomplete", async () => {
    vi.resetModules();
    vi.stubEnv("NODE_ENV", "production");

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: vi.fn().mockResolvedValue({
          lines: [{ id: "abrasive-catalyst", primaryValue: 2 }],
          items: [{ id: "abrasive-catalyst", name: "Abrasive Catalyst" }],
          core: { rates: { divine: 0.005 } },
        }),
      }),
    );

    const { getCurrencyData } = await import("@/lib/prices/currency");

    const { data, context } = await getCurrencyData("standard");

    expect(data).toEqual({
      catalyst: { id: "abrasive-catalyst", primaryValue: 2 },
      divineRate: 0.005,
    });
    expect(context.fetch_failed).toBe(false);
  });
});
