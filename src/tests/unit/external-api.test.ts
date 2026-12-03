import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { fetchExternalApiJson } from "@/lib/prices/external-api";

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

const jsonResponse = (payload: unknown, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  statusText: status === 200 ? "OK" : "Request failed",
  json: vi.fn().mockResolvedValue(payload),
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("fetchExternalApiJson", () => {
  it("does not retry non-transient HTTP responses", async () => {
    const fetch = vi.fn().mockResolvedValue(jsonResponse({}, 400));
    vi.stubGlobal("fetch", fetch);

    const result = await fetchExternalApiJson("https://example.com", options);

    expect(result).toMatchObject({
      ok: false,
      error: { kind: "http", status: 400 },
      attemptCount: 1,
    });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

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

  it.each([
    ["network failure", () => new TypeError("terminated")],
    [
      "timeout",
      () => new DOMException("The operation timed out", "TimeoutError"),
    ],
  ])("retries a response-body %s", async (_label, createError) => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: vi.fn().mockRejectedValue(createError()),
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
