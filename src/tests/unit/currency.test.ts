import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  unstable_cache: (fn: () => unknown) => fn,
}));

const loadCurrency = async (fetch: ReturnType<typeof vi.fn>) => {
  vi.resetModules();
  vi.stubEnv("NODE_ENV", "production");
  vi.stubGlobal("fetch", fetch);
  return import("@/lib/prices/currency");
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("currency data error handling", () => {
  it("returns degraded status with fallback defaults", async () => {
    const fetch = vi.fn().mockRejectedValue(new Error("network down"));
    const { getCurrencyData } = await loadCurrency(fetch);

    const { data, context } = await getCurrencyData("standard");

    expect(data).toEqual({ catalyst: null, divineRate: null });
    expect(context).toMatchObject({
      fetch_failed: true,
      has_catalyst: false,
      has_divine_rate: false,
    });
    expect(context.status_code).toBeUndefined();
  });

  it("times out without retrying and returns fallback data", async () => {
    const fetch = vi
      .fn()
      .mockRejectedValue(
        new DOMException("The operation timed out", "TimeoutError"),
      );
    const { getCurrencyData } = await loadCurrency(fetch);

    const { data, context } = await getCurrencyData("standard");

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
    expect(data).toEqual({ catalyst: null, divineRate: null });
    expect(context).toMatchObject({
      fetch_failed: true,
      error: { kind: "network" },
    });
  });

  it("classifies malformed JSON as a schema failure with preserved status", async () => {
    const fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: vi.fn().mockRejectedValue(new SyntaxError("Unexpected token <")),
    });
    const { getCurrencyData } = await loadCurrency(fetch);

    const { data, context } = await getCurrencyData("standard");

    expect(data).toEqual({ catalyst: null, divineRate: null });
    expect(context).toMatchObject({
      fetch_failed: true,
      status_code: 200,
      has_catalyst: false,
      has_divine_rate: false,
      error: {
        source: "currency",
        kind: "schema",
        status_code: 200,
        message: "Malformed JSON for currency payload for Standard",
      },
    });
  });

  it("keeps currency success but marks a missing divine rate", async () => {
    const fetch = vi.fn().mockResolvedValue({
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
    });
    const { getCurrencyData } = await loadCurrency(fetch);

    const { data, context } = await getCurrencyData("standard");

    expect(data).toEqual({
      catalyst: {
        id: "abrasive-catalyst",
        primaryValue: 2,
        details: {
          name: "Abrasive Catalyst",
          icon: "https://web.poecdn.com/gen/image/abrasive-catalyst.png",
        },
      },
      divineRate: null,
    });
    expect(context).toMatchObject({
      fetch_failed: false,
      status_code: 200,
      has_catalyst: true,
      has_divine_rate: false,
    });
  });

  it("keeps valid prices when catalyst metadata is incomplete", async () => {
    const fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: vi.fn().mockResolvedValue({
        lines: [{ id: "abrasive-catalyst", primaryValue: 2 }],
        items: [{ id: "abrasive-catalyst", name: "Abrasive Catalyst" }],
        core: { rates: { divine: 0.005 } },
      }),
    });
    const { getCurrencyData } = await loadCurrency(fetch);

    const { data, context } = await getCurrencyData("standard");

    expect(data).toEqual({
      catalyst: { id: "abrasive-catalyst", primaryValue: 2 },
      divineRate: 0.005,
    });
    expect(context.fetch_failed).toBe(false);
  });
});
