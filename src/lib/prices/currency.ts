import "server-only";

import { unstable_cache } from "next/cache";
import { z } from "zod";

import type { ApiResult } from "./external-api";
import { getLeagueApiName, League } from "../leagues";
import { isDevelopment } from "../utils-server";
import {
  createExternalApiError,
  ExternalApiError,
  fetchExternalApiJson,
  getApiResultStatusCode,
  toExternalApiErrorContext,
} from "./external-api";
import { USER_AGENT } from "./utils";

// TypeScript interfaces for poe.ninja API response
const CurrencyLineSchema = z.object({
  id: z.string(),
  primaryValue: z.number().nonnegative().nullable().optional(),
});

const CurrencyItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  image: z.string(),
});

const CurrencyCoreRatesSchema = z.object({
  divine: z.number().nonnegative().optional(),
});

const CurrencyCoreSchema = z.object({
  rates: CurrencyCoreRatesSchema,
});

const CurrencyOverviewResponseSchema = z.object({
  lines: z.optional(z.array(CurrencyLineSchema)),
  items: z.optional(z.array(z.unknown())),
  core: z.optional(CurrencyCoreSchema),
});

export type CurrencyOverviewResponse = z.infer<
  typeof CurrencyOverviewResponseSchema
>;

// Export types for external use
export type CatalystItem = {
  id: string;
  primaryValue: number;
  details?: {
    name: string;
    icon: string;
  };
};

export type CurrencyData = {
  catalyst: CatalystItem | null;
  divineRate: number | null;
};

export type CurrencyFetchContext = {
  source: "poe.ninja";
  status_code?: number;
  fetch_failed: boolean;
  has_catalyst: boolean;
  has_divine_rate: boolean;
  error?: ReturnType<typeof toExternalApiErrorContext>;
};

export type CurrencyDataResult = {
  data: CurrencyData;
  context: CurrencyFetchContext;
};

const createCurrencyFetchError = ({
  league,
  status,
  kind,
  message,
  cause,
}: {
  league: League;
  status?: number;
  kind: "http" | "network" | "schema";
  message: string;
  cause?: unknown;
}) => {
  return createExternalApiError({
    source: "currency",
    league,
    resource: "Currency",
    kind,
    status,
    message,
    cause,
  });
};

// Fetch currency data from poe.ninja API
const fetchCurrencyData = async (
  league: League,
): Promise<ApiResult<CurrencyOverviewResponse>> => {
  const leagueApiName = getLeagueApiName(league);
  const url = `https://poe.ninja/poe1/api/economy/exchange/current/overview?league=${encodeURIComponent(leagueApiName)}&type=Currency`;

  const fetchResult = await fetchExternalApiJson(url, {
    headers: {
      "User-Agent": USER_AGENT,
    },
  });

  if (!fetchResult.ok) {
    const status = fetchResult.response?.status;

    if (fetchResult.kind === "http") {
      const { response } = fetchResult;
      return {
        ok: false,
        error: createCurrencyFetchError({
          league,
          status,
          kind: "http",
          message: `Failed to fetch currency data for ${leagueApiName}: ${response.status} ${response.statusText}`,
        }),
      };
    }

    if (fetchResult.kind === "json") {
      return {
        ok: false,
        error: createCurrencyFetchError({
          league,
          status,
          kind: "schema",
          message: `Malformed JSON for currency payload for ${leagueApiName}`,
          cause: fetchResult.error,
        }),
      };
    }

    return {
      ok: false,
      error: createCurrencyFetchError({
        league,
        status,
        kind: "network",
        message: `Failed to fetch currency data for ${leagueApiName}`,
        cause: fetchResult.error,
      }),
    };
  }

  const parsed = CurrencyOverviewResponseSchema.safeParse(fetchResult.data);

  if (!parsed.success) {
    return {
      ok: false,
      error: createCurrencyFetchError({
        league,
        status: fetchResult.response.status,
        kind: "schema",
        message: `Invalid currency payload for ${leagueApiName}`,
        cause: parsed.error,
      }),
    };
  }

  return {
    ok: true,
    data: parsed.data,
    statusCode: fetchResult.response.status,
  };
};

// Process raw currency data into useful format
const processCurrencyData = (
  currencyData: CurrencyOverviewResponse,
): CurrencyData => {
  // Get cheapest catalyst
  let catalyst: CatalystItem | null = null;
  if (currencyData.lines) {
    const catalystItems = currencyData.lines
      .filter(
        (line) =>
          line.id.toLowerCase().endsWith("-catalyst") &&
          line.id.toLowerCase() !== "tainted-catalyst",
      )
      .filter((line) => line.primaryValue != null)
      .map((line) => ({
        id: line.id,
        primaryValue: line.primaryValue!,
      }));

    const validItems = catalystItems.filter((i) => i.primaryValue !== 0);
    if (validItems.length > 0) {
      const cheapestCatalyst = validItems.reduce((min, item) =>
        item.primaryValue < min.primaryValue ? item : min,
      );
      catalyst = cheapestCatalyst;

      const details = currencyData.items
        ?.map((item) => CurrencyItemSchema.safeParse(item))
        .find(
          (result) => result.success && result.data.id === cheapestCatalyst.id,
        );
      if (details?.success) {
        catalyst.details = {
          name: details.data.name,
          icon: `https://web.poecdn.com${details.data.image}`,
        };
      }
    }
  }

  // Get divine rate (null if not available or zero)
  const divineRate = currencyData.core?.rates.divine || null;

  return {
    catalyst,
    divineRate,
  };
};

export const createCurrencyDataFallback = (
  error: ExternalApiError,
): CurrencyDataResult => ({
  data: { catalyst: null, divineRate: null },
  context: {
    source: "poe.ninja",
    status_code: error.status,
    fetch_failed: true,
    has_catalyst: false,
    has_divine_rate: false,
    error: toExternalApiErrorContext(error),
  },
});

// Uncached version that does the actual work
const uncached__getCurrencyData = async (
  league: League,
): Promise<CurrencyDataResult> => {
  if (isDevelopment) {
    return {
      data: {
        catalyst: {
          id: "abrasive-catalyst",
          primaryValue: 1,
          details: {
            name: "Abrasive Catalyst",
            icon: "https://web.poecdn.com/gen/image/WzI1LDE0LHsiZiI6IjJESXRlbXMvQ3VycmVuY3kvQ2F0YWx5c3RzL0FicmFzaXZlQ2F0YWx5c3QiLCJzY2FsZSI6MX1d/aca49c3cc0/AbrasiveCatalyst.png",
          },
        },
        divineRate: 0.005, // 200 chaos per divine
      },
      context: {
        source: "poe.ninja",
        status_code: 200,
        fetch_failed: false,
        has_catalyst: true,
        has_divine_rate: true,
      },
    };
  }

  const rawData = await fetchCurrencyData(league);
  if (!rawData.ok) {
    return createCurrencyDataFallback(rawData.error);
  }

  const data = processCurrencyData(rawData.data);
  return {
    data,
    context: {
      source: "poe.ninja",
      status_code: getApiResultStatusCode(rawData),
      fetch_failed: false,
      has_catalyst: data.catalyst !== null,
      has_divine_rate: data.divineRate !== null,
    },
  };
};

export const getCurrencyData = async (
  league: League,
): Promise<CurrencyDataResult> => {
  return unstable_cache(
    async () => uncached__getCurrencyData(league),
    [league],
    {
      tags: [`currency-data-${league}`],
      revalidate: 86_400, // 1 day
    },
  )();
};
