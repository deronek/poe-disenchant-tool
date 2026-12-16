import fs from "fs";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

// prices reads NODE_ENV at import time, so each test needs a fresh module
// graph after stubbing it.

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
) => {
  vi.resetModules();
  vi.stubEnv("NODE_ENV", environment);
  return import("@/lib/prices/prices");
};

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe("price data error handling", () => {
  it("does not retry non-transient 4xx responses", async () => {
    const fetch = stubPriceFetch(() => jsonResponse({}, 400));
    const { getPriceData } = await loadPrices();

    await expect(getPriceData("standard")).resolves.toMatchObject({
      status: "unavailable",
      items: [],
      error: {
        name: "ExternalApiError",
        source: "prices",
        kind: "http",
        status: 400,
      },
      context: {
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
    });
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("returns an empty-data error when every resource returns no items", async () => {
    stubPriceFetch(() => linesResponse([]));
    const { getPriceData } = await loadPrices();

    await expect(getPriceData("standard")).resolves.toMatchObject({
      status: "unavailable",
      items: [],
      error: {
        name: "ExternalApiError",
        resource: "UniqueWeapon",
        kind: "empty-data",
      },
      context: {
        resources_failed: [...resources],
        types_completed: [],
        invalid_line_count: 0,
        invalid_line_samples: [],
        missing_item_type_count: 0,
        missing_item_type_items: [],
        item_count: 0,
      },
    });
  });

  it("returns partial data with failure context", async () => {
    stubPriceFetch((resource) =>
      resource === "UniqueArmour"
        ? jsonResponse({}, 400)
        : linesResponse([validLine(`${resource} Item`)]),
    );
    const { getPriceData } = await loadPrices();

    await expect(getPriceData("standard")).resolves.toMatchObject({
      status: "partial",
      items: expect.arrayContaining([
        expect.objectContaining({ name: "UniqueWeapon Item" }),
        expect.objectContaining({ name: "UniqueAccessory Item" }),
      ]),
      error: expect.objectContaining({
        resource: "UniqueArmour",
        kind: "http",
        status: 400,
      }),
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

  it("keeps valid rows and validation diagnostics", async () => {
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
    const { getPriceData } = await loadPrices();

    const result = await getPriceData("standard");

    expect(result.error).toMatchObject({
      resource: "UniqueWeapon",
      kind: "schema",
    });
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
      errors_by_resource: {
        UniqueWeapon: {
          kind: "schema",
          status_code: 200,
          message: "Skipped 2 invalid UniqueWeapon price lines for Standard",
        },
      },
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
      issues: expect.arrayContaining([
        expect.objectContaining({
          code: "invalid_type",
          path: ["chaosValue"],
          message: "Invalid input: expected number, received string",
        }),
      ]),
    });
    expect(result.context.invalid_line_samples[1]).toMatchObject({
      resource: "UniqueWeapon",
      line_index: 3,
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

  it("counts every skipped row and caps diagnostic samples", async () => {
    const invalidRows = Array.from({ length: 12 }, (_, index) => ({
      name: `Invalid ${index}`,
    }));
    const missingItemTypeRows = Array.from({ length: 12 }, (_, index) =>
      missingItemTypeLine(`Missing ${index}`),
    );
    stubPriceFetch((resource) =>
      linesResponse([
        validLine(`${resource} Item`),
        ...invalidRows,
        ...missingItemTypeRows,
      ]),
    );
    const { getPriceData } = await loadPrices();

    const result = await getPriceData("standard");

    expect(result.items).toHaveLength(3);
    expect(result.context.invalid_line_count).toBe(36);
    expect(result.context.invalid_line_counts_by_resource).toEqual({
      UniqueWeapon: 12,
      UniqueArmour: 12,
      UniqueAccessory: 12,
    });
    expect(result.context.invalid_line_samples).toHaveLength(30);
    expect(result.context.missing_item_type_count).toBe(36);
    expect(result.context.missing_item_type_counts_by_resource).toEqual({
      UniqueWeapon: 12,
      UniqueArmour: 12,
      UniqueAccessory: 12,
    });
    expect(result.context.missing_item_type_items).toHaveLength(30);
    for (const resource of resources) {
      const invalidSamples = result.context.invalid_line_samples.filter(
        (sample) => sample.resource === resource,
      );
      expect(invalidSamples).toHaveLength(10);
      expect(invalidSamples.map((sample) => sample.line_index)).toEqual([
        1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
      ]);

      const missingItemTypeSamples =
        result.context.missing_item_type_items.filter(
          (sample) => sample.resource === resource,
        );
      expect(missingItemTypeSamples).toHaveLength(10);
      expect(missingItemTypeSamples.map((sample) => sample.line_index)).toEqual(
        [13, 14, 15, 16, 17, 18, 19, 20, 21, 22],
      );
      expect(result.context.errors_by_resource[resource]).toMatchObject({
        kind: "schema",
        status_code: 200,
        message: `Skipped 12 invalid ${resource} price lines for Standard`,
      });
    }
  });

  it("returns complete diagnostics for all-invalid and missing-itemType outages without retrying", async () => {
    const fetch = stubPriceFetch((resource) => {
      if (resource === "UniqueWeapon") {
        return linesResponse([
          { bad: "payload" },
          null,
          missingItemTypeLine("Missing Weapon Type"),
        ]);
      }
      if (resource === "UniqueArmour") {
        return linesResponse([missingItemTypeLine("Missing Armour Type")]);
      }
      return linesResponse([
        null,
        missingItemTypeLine("Missing Accessory Type"),
      ]);
    });
    const { getPriceData } = await loadPrices();

    const result = await getPriceData("standard");

    expect(result.items).toEqual([]);
    expect(result.error).toMatchObject({
      resource: "UniqueWeapon",
      kind: "schema",
    });
    expect(result.context).toMatchObject({
      types_completed: [],
      resources_failed: [...resources],
      line_counts_by_resource: {
        UniqueWeapon: 0,
        UniqueArmour: 0,
        UniqueAccessory: 0,
      },
      invalid_line_count: 3,
      invalid_line_counts_by_resource: {
        UniqueWeapon: 2,
        UniqueAccessory: 1,
      },
      invalid_line_samples: [
        {
          resource: "UniqueWeapon",
          line_index: 0,
          issues: expect.any(Array),
        },
        {
          resource: "UniqueWeapon",
          line_index: 1,
          issues: expect.any(Array),
        },
        {
          resource: "UniqueAccessory",
          line_index: 0,
          issues: expect.any(Array),
        },
      ],
      missing_item_type_count: 3,
      missing_item_type_counts_by_resource: {
        UniqueWeapon: 1,
        UniqueArmour: 1,
        UniqueAccessory: 1,
      },
      missing_item_type_items: [
        {
          resource: "UniqueWeapon",
          line_index: 2,
          name: "Missing Weapon Type",
          details_id: "missing-weapon-type",
          base_type: "Base",
        },
        {
          resource: "UniqueArmour",
          line_index: 0,
          name: "Missing Armour Type",
          details_id: "missing-armour-type",
          base_type: "Base",
        },
        {
          resource: "UniqueAccessory",
          line_index: 1,
          name: "Missing Accessory Type",
          details_id: "missing-accessory-type",
          base_type: "Base",
        },
      ],
      errors_by_resource: {
        UniqueWeapon: {
          kind: "schema",
          status_code: 200,
          message: "Skipped 2 invalid UniqueWeapon price lines for Standard",
        },
        UniqueArmour: { kind: "empty-data", status_code: 200 },
        UniqueAccessory: {
          kind: "schema",
          status_code: 200,
          message: "Skipped 1 invalid UniqueAccessory price lines for Standard",
        },
      },
      item_count: 0,
    });
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("returns development row errors through the shared result contract", async () => {
    const originalReadFileSync = fs.readFileSync;
    vi.spyOn(fs, "readFileSync").mockImplementation((filePath, options) => {
      if (String(filePath).endsWith("UniqueWeapon.json")) {
        return JSON.stringify({
          lines: [validLine("Development Survivor"), { name: "Broken" }],
        });
      }

      return originalReadFileSync(filePath, options);
    });
    const { getPriceData } = await loadPrices("development");

    const result = await getPriceData("standard");

    expect(result.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: "Development Survivor" }),
      ]),
    );
    expect(result.error).toMatchObject({
      resource: "UniqueWeapon",
      kind: "schema",
    });
    expect(result.context.invalid_line_counts_by_resource.UniqueWeapon).toBe(1);
  });

  it("keeps partial data after a final response-body timeout", async () => {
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
    const { getPriceData } = await loadPrices();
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
});
