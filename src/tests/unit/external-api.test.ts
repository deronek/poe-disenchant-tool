import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import {
  createExternalApiError,
  fetchExternalApiJson,
  toExternalApiErrorContext,
} from "@/lib/prices/external-api";

const { unstableCacheMock } = vi.hoisted(() => ({
  unstableCacheMock: vi.fn((fn: () => unknown) => fn),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  unstable_cache: unstableCacheMock,
}));

const schema = z.object({ value: z.number() });
const options = {
  schema,
  headers: {},
  attempts: 2,
  source: "prices",
  league: "standard",
  resource: "UniqueWeapon",
  name: "test data",
} as const;

const jsonResponse = (
  payload: unknown,
  status = 200,
  headers?: HeadersInit,
) => ({
  ok: status >= 200 && status < 300,
  status,
  statusText: status === 200 ? "OK" : "Request failed",
  headers: new Headers(headers),
  json: vi.fn().mockResolvedValue(payload),
});

const loadCurrency = async (fetch: ReturnType<typeof vi.fn>) => {
  vi.resetModules();
  vi.stubEnv("NODE_ENV", "production");
  vi.stubGlobal("fetch", fetch);
  return import("@/lib/prices/currency");
};

beforeEach(() => {
  unstableCacheMock.mockImplementation((fn: () => unknown) => fn);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("fetchExternalApiJson", () => {
  it.each([429, 503])("retries HTTP %i once", async (status) => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({}, status))
      .mockResolvedValueOnce(jsonResponse({ value: 42 }));
    vi.stubGlobal("fetch", fetch);
    vi.useFakeTimers();

    const promise = fetchExternalApiJson("https://example.com", options);
    await vi.runAllTimersAsync();
    const result = await promise;

    expect(result).toEqual({
      ok: true,
      data: { value: 42 },
      statusCode: 200,
      attemptCount: 2,
    });
    expect(fetch).toHaveBeenCalledTimes(2);
    for (const call of fetch.mock.calls) {
      expect(call[1].signal).toBeInstanceOf(AbortSignal);
    }
  });

  it.each([
    { header: "2", expectedDelay: 2_000 },
    { header: "60", expectedDelay: 5_000 },
  ])(
    "honors capped Retry-After delay $header for 429 responses",
    async ({ header, expectedDelay }) => {
      const fetch = vi
        .fn()
        .mockResolvedValueOnce(jsonResponse({}, 429, { "Retry-After": header }))
        .mockResolvedValueOnce(jsonResponse({ value: 42 }));
      vi.stubGlobal("fetch", fetch);
      vi.useFakeTimers();

      const promise = fetchExternalApiJson("https://example.com", options);
      await vi.advanceTimersByTimeAsync(expectedDelay - 1);
      expect(fetch).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1);

      await expect(promise).resolves.toMatchObject({
        ok: true,
        attemptCount: 2,
      });
      expect(fetch).toHaveBeenCalledTimes(2);
    },
  );

  it("honors an HTTP-date Retry-After header", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({}, 429, {
          "Retry-After": "Thu, 01 Jan 2026 00:00:02 GMT",
        }),
      )
      .mockResolvedValueOnce(jsonResponse({ value: 42 }));
    vi.stubGlobal("fetch", fetch);

    const promise = fetchExternalApiJson("https://example.com", options);
    await vi.advanceTimersByTimeAsync(1_999);
    expect(fetch).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);

    await expect(promise).resolves.toMatchObject({ ok: true, attemptCount: 2 });
  });

  it("stops after the configured attempts and cancels unread bodies", async () => {
    const cancellations: Array<ReturnType<typeof vi.fn>> = [];
    const fetch = vi.fn().mockImplementation(() => {
      const cancel = vi.fn().mockResolvedValue(undefined);
      cancellations.push(cancel);
      return Promise.resolve({
        ...jsonResponse({}, 503),
        body: { cancel },
      });
    });
    vi.stubGlobal("fetch", fetch);
    vi.useFakeTimers();

    const promise = fetchExternalApiJson("https://example.com", options);
    await vi.runAllTimersAsync();
    const result = await promise;

    expect(result).toMatchObject({
      ok: false,
      error: { kind: "http", status: 503 },
      attemptCount: 2,
    });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(cancellations).toHaveLength(2);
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
  ])("retries a fetch %s failure", async (_label, createError) => {
    const fetch = vi
      .fn()
      .mockRejectedValueOnce(createError())
      .mockResolvedValueOnce(jsonResponse({ value: 42 }));
    vi.stubGlobal("fetch", fetch);
    vi.useFakeTimers();

    const promise = fetchExternalApiJson("https://example.com", options);
    await vi.runAllTimersAsync();
    const result = await promise;

    expect(result).toMatchObject({ ok: true, attemptCount: 2 });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("retries a response-body network failure", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: vi.fn().mockRejectedValue(new TypeError("terminated")),
      })
      .mockResolvedValueOnce(jsonResponse({ value: 42 }));
    vi.stubGlobal("fetch", fetch);
    vi.useFakeTimers();

    const promise = fetchExternalApiJson("https://example.com", options);
    await vi.runAllTimersAsync();
    const result = await promise;

    expect(result).toMatchObject({ ok: true, attemptCount: 2 });
    expect(fetch).toHaveBeenCalledTimes(2);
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
      label: "schema failure",
      response: () => jsonResponse({ value: "invalid" }),
    },
  ])("does not retry $label", async ({ response }) => {
    const fetch = vi.fn().mockResolvedValue(response());
    vi.stubGlobal("fetch", fetch);

    const result = await fetchExternalApiJson("https://example.com", options);

    expect(result).toMatchObject({
      ok: false,
      error: { kind: "schema", status: 200 },
      attemptCount: 1,
    });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("does not reclassify unexpected application exceptions", async () => {
    const applicationError = new Error("parser exploded");
    const payload = {};
    Object.defineProperty(payload, "value", {
      get() {
        throw applicationError;
      },
    });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse(payload)));

    await expect(
      fetchExternalApiJson("https://example.com", options),
    ).rejects.toBe(applicationError);
  });
});

describe("toExternalApiErrorContext", () => {
  it("omits the cause when the error has none", () => {
    const error = createExternalApiError({
      source: "prices",
      league: "standard",
      resource: "UniqueWeapon",
      kind: "empty-data",
      message: "No usable price lines",
    });

    expect(toExternalApiErrorContext(error)).not.toHaveProperty("cause");
  });
});

describe("external API error handling", () => {
  it("returns development price context with an explicit empty status-code map", async () => {
    vi.resetModules();
    vi.stubEnv("NODE_ENV", "development");

    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);

    const { getPriceData } = await import("@/lib/prices/prices");

    await expect(getPriceData("standard")).resolves.toMatchObject({
      status: "complete",
      items: expect.any(Array),
      error: null,
      context: {
        source: "poe.ninja",
        types_requested: ["UniqueWeapon", "UniqueArmour", "UniqueAccessory"],
        types_completed: ["UniqueWeapon", "UniqueArmour", "UniqueAccessory"],
        resources_failed: [],
        line_counts_by_resource: {
          UniqueWeapon: expect.any(Number),
          UniqueArmour: expect.any(Number),
          UniqueAccessory: expect.any(Number),
        },
        status_codes_by_resource: {},
        errors_by_resource: {},
        attempt_counts_by_resource: {
          UniqueWeapon: 0,
          UniqueArmour: 0,
          UniqueAccessory: 0,
        },
        item_count: expect.any(Number),
      },
    });

    expect(fetch).not.toHaveBeenCalled();
  });

  it("returns degraded currency status with fallback defaults", async () => {
    const { getCurrencyData } = await loadCurrency(
      vi.fn().mockRejectedValue(new Error("network down")),
    );
    vi.useFakeTimers();

    const promise = getCurrencyData("standard");
    await vi.runAllTimersAsync();
    const { data, context } = await promise;

    expect(data.catalyst).toBeNull();
    expect(data.divineRate).toBeNull();
    expect(context.fetch_failed).toBe(true);
    expect(context.status_code).toBeUndefined();
  });

  it("retries a currency timeout before returning fallback data", async () => {
    const fetch = vi
      .fn()
      .mockRejectedValue(
        new DOMException("The operation timed out", "TimeoutError"),
      );
    const { getCurrencyData } = await loadCurrency(fetch);
    vi.useFakeTimers();

    const promise = getCurrencyData("standard");
    await vi.runAllTimersAsync();
    const { data, context } = await promise;

    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
    expect(data).toEqual({ catalyst: null, divineRate: null });
    expect(context).toMatchObject({
      fetch_failed: true,
      error: { kind: "network" },
    });
  });

  it("classifies malformed currency JSON as schema failure with preserved status", async () => {
    const { getCurrencyData } = await loadCurrency(
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: vi.fn().mockRejectedValue(new SyntaxError("Unexpected token <")),
      }),
    );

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
        message: "Malformed JSON for currency data payload for Standard",
      }),
    });
  });

  it("does not cache failed currency responses", async () => {
    const fetch = vi
      .fn()
      .mockRejectedValueOnce(new Error("network down"))
      .mockRejectedValueOnce(new Error("network down"))
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: vi.fn().mockResolvedValue({
          lines: [{ id: "abrasive-catalyst", primaryValue: 2 }],
          core: { rates: { divine: 0.005 } },
        }),
      });
    let cached: { value: unknown } | undefined;
    unstableCacheMock.mockImplementation((fn: () => unknown) => async () => {
      if (cached) return cached.value;

      const value = await fn();
      cached = { value };
      return value;
    });
    const { getCurrencyData } = await loadCurrency(fetch);
    vi.useFakeTimers();

    const fallback = getCurrencyData("standard");
    await vi.runAllTimersAsync();
    await expect(fallback).resolves.toMatchObject({
      data: { catalyst: null, divineRate: null },
      context: { fetch_failed: true },
    });
    const recovered = await getCurrencyData("standard");
    expect(recovered).toMatchObject({
      data: {
        catalyst: { id: "abrasive-catalyst", primaryValue: 2 },
        divineRate: 0.005,
      },
      context: { fetch_failed: false },
    });
    await expect(getCurrencyData("standard")).resolves.toEqual(recovered);
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(unstableCacheMock).toHaveBeenCalledWith(
      expect.any(Function),
      ["standard", "currency-v2"],
      expect.objectContaining({ revalidate: 86_400 }),
    );
  });

  it("keeps currency success but marks missing divine rate", async () => {
    const { getCurrencyData } = await loadCurrency(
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
    expect(context).toMatchObject({
      fetch_failed: false,
      status_code: 200,
      has_catalyst: true,
      has_divine_rate: false,
    });
  });

  it("keeps valid currency prices when catalyst metadata is incomplete", async () => {
    const { getCurrencyData } = await loadCurrency(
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

    const { data, context } = await getCurrencyData("standard");

    expect(data).toEqual({
      catalyst: { id: "abrasive-catalyst", primaryValue: 2 },
      divineRate: 0.005,
    });
    expect(context.fetch_failed).toBe(false);
  });
});
