import type { LogRecord } from "@/lib/axiom/server";
import type { CatalystItem } from "@/lib/prices";
import { unstable_cache } from "next/cache";
import { after } from "next/server";

import { emitWideEvent, normalizeError } from "@/lib/axiom/server";
import { Item as DustItem, getDustData } from "@/lib/dust";
import {
  getItemLevelCap,
  getItemLevelDustMultiplier,
} from "@/lib/dust/calculation";
import { calculateDustPerCost } from "@/lib/efficiency";
import { getLeagueApiName, League } from "@/lib/leagues";
import {
  AllowedUnique,
  getCurrencyData,
  getPriceData,
  Item as PriceItem,
} from "@/lib/prices";
import { DEFAULT_CATALYST_PRICE } from "@/lib/prices/defaults";
import { isUnavailablePrerenderAllowed } from "@/lib/utils-server";
import { ITEMS_TO_IGNORE, ITEMS_TO_IGNORE_QUALITY } from "./ignore-list";

type PriceDataResult = Awaited<ReturnType<typeof getPriceData>>;
type CurrencyDataResult = Awaited<ReturnType<typeof getCurrencyData>>;

export type Item = {
  name: string;
  id: number;
  uniqueId: string;
  chaos: number;
  divine?: number;
  listingCount: number;
  variant?: string;
  calculatedDustValue: number;
  dustPerChaos: number;
  slots: number;
  dustPerChaosPerSlot: number;
  acquisitionChaosCost: number;
  dustPerGold: number;
  goldCost: number;
  type: AllowedUnique;
  icon: string;
  shouldCatalyst: boolean;
  qualityType: "q0" | "q20";
  itemLevelCap: number;
};

export type ItemDataStatus = {
  prices: {
    failedResources: AllowedUnique[];
    invalidLineCount: number;
  };
  currency: {
    usedDefaultCatalystPrice: boolean;
    usedDefaultDivineRate: boolean;
  };
};

export type CatalystPrice = {
  primaryValue: number;
  estimated: boolean;
  details?: CatalystItem["details"];
};

type ItemDataResult = {
  items: Item[];
  lastUpdated: number;
  lowStockThreshold: number;
  divinePriceThreshold: number | null;
  catalyst: CatalystPrice;
  dataStatus: ItemDataStatus;
};

type ItemDataFetchContext = {
  prices?: PriceDataResult["context"];
  currency?: CurrencyDataResult["context"];
};

type ItemDataJoinStats = {
  missingDustCount: number;
  missingDustExamples: string[];
  ignoredItemCount: number;
};

type ItemDataBuildResult = {
  data: ItemDataResult;
  stats: ItemDataJoinStats;
};

const createUniqueId = (name: string, variant?: string) =>
  `${name}${variant ? `-${variant}` : ""}`;

const createItemDataFetchContext = (
  priceResult: PromiseSettledResult<PriceDataResult>,
  currencyResult: PromiseSettledResult<CurrencyDataResult>,
): ItemDataFetchContext => ({
  ...(priceResult.status === "fulfilled"
    ? { prices: priceResult.value.context }
    : {}),
  ...(currencyResult.status === "fulfilled"
    ? { currency: currencyResult.value.context }
    : {}),
});

const createItemDataFetchError = (errors: unknown[]): unknown => {
  if (errors.length === 0) {
    throw new Error("Item data fetch error requires at least one error");
  }

  return errors.length === 1
    ? errors[0]
    : new AggregateError(errors, "Item data fetch failed");
};

const buildItemDataResult = (
  priceData: PriceDataResult,
  currencyData: CurrencyDataResult["data"],
): ItemDataBuildResult => {
  const dustData = getDustData();
  const dustMap = new Map(dustData.map((d) => [d.name, d]));
  const missingDustExamples: string[] = [];
  let missingDustCount = 0;
  let ignoredItemCount = 0;

  const catalystPrice = currencyData.catalyst
    ? currencyData.catalyst.primaryValue
    : DEFAULT_CATALYST_PRICE;

  // Threshold is 1 divine worth of chaos (divineRate is divines per 1 chaos).
  const divinePriceThreshold = currencyData.divineRate
    ? Math.round(1 / currencyData.divineRate)
    : null;

  const merged: Item[] = [];
  let id = 0;

  for (const priceItem of priceData.items) {
    if (ITEMS_TO_IGNORE.includes(priceItem.name)) {
      ignoredItemCount += 1;
      continue;
    }

    const dustItem = dustMap.get(priceItem.name);
    if (dustItem === undefined) {
      missingDustCount += 1;
      if (missingDustExamples.length < 10) {
        missingDustExamples.push(priceItem.name);
      }
      continue;
    }

    const {
      dustValue: calculatedDustValue,
      dustPerChaos,
      catalyst: shouldCatalyst,
      qualityType,
      chaosCost,
      itemLevelCap,
    } = calculateDustEfficiency(priceItem, dustItem, catalystPrice);

    merged.push({
      id: id++,
      uniqueId: createUniqueId(priceItem.name, priceItem.baseType),
      name: priceItem.name,
      chaos: priceItem.chaos,
      divine: priceItem.divine,
      listingCount: priceItem.listingCount,
      variant: priceItem.baseType,
      calculatedDustValue,
      dustPerChaos: Math.round(dustPerChaos),
      slots: dustItem.slots,
      dustPerChaosPerSlot: Math.round(dustPerChaos / dustItem.slots),
      acquisitionChaosCost: chaosCost,
      dustPerGold: calculateDustPerCost(calculatedDustValue, dustItem.goldCost),
      goldCost: dustItem.goldCost,
      type: priceItem.type,
      icon: priceItem.icon,
      shouldCatalyst,
      qualityType,
      itemLevelCap,
    });
  }

  const lowStockThreshold = calculateLowStockThreshold(merged);
  const usedDefaultCatalystPrice = currencyData.catalyst === null;
  const usedDefaultDivineRate = currencyData.divineRate === null;
  const lastUpdated = Date.now();

  return {
    data: {
      items: merged,
      lastUpdated,
      lowStockThreshold,
      divinePriceThreshold,
      catalyst: {
        primaryValue: catalystPrice,
        estimated: usedDefaultCatalystPrice,
        details: currencyData.catalyst?.details,
      },
      dataStatus: {
        prices: {
          failedResources: priceData.context.resources_failed,
          invalidLineCount: priceData.context.invalid_line_count,
        },
        currency: {
          usedDefaultCatalystPrice,
          usedDefaultDivineRate,
        },
      } satisfies ItemDataStatus,
    },
    stats: {
      missingDustCount,
      missingDustExamples,
      ignoredItemCount,
    },
  };
};

const emitItemDataFetchEventSafely = async ({
  league,
  durationMs,
  fetchContext,
  buildResult,
  error,
}: {
  league: League;
  durationMs: number;
  fetchContext: ItemDataFetchContext;
  buildResult?: ItemDataBuildResult;
  error?: unknown;
}): Promise<void> => {
  const status = buildResult?.data.dataStatus;
  const hasDegradedFetch =
    (status?.prices.failedResources.length ?? 0) > 0 ||
    (status?.prices.invalidLineCount ?? 0) > 0 ||
    status?.currency.usedDefaultCatalystPrice === true ||
    status?.currency.usedDefaultDivineRate === true;
  const outcome =
    error !== undefined ? "error" : hasDegradedFetch ? "degraded" : "success";
  const event: LogRecord = {
    event_name: "item_data_fetch",
    message:
      outcome === "error"
        ? "Item data fetch failed"
        : outcome === "degraded"
          ? "Item data fetch completed with errors"
          : "Item data fetch completed",
    operation: "getItems",
    league,
    outcome,
    duration_ms: durationMs,
    ...fetchContext,
  };

  if (buildResult !== undefined) {
    const { data, stats } = buildResult;
    event.item_data = {
      item_count: data.items.length,
      missing_dust_count: stats.missingDustCount,
      missing_dust_examples: stats.missingDustExamples,
      ignored_item_count: stats.ignoredItemCount,
      low_stock_threshold: data.lowStockThreshold,
      divine_price_threshold: data.divinePriceThreshold,
      catalyst_fallback_used: data.dataStatus.currency.usedDefaultCatalystPrice,
      divine_rate_fallback_used: data.dataStatus.currency.usedDefaultDivineRate,
    };
  }

  if (error !== undefined) {
    event.error = normalizeError(error);
  }

  try {
    await emitWideEvent(event);
  } catch (telemetryError) {
    console.error("Failed to emit item_data_fetch telemetry", telemetryError, {
      event_name: "item_data_fetch",
      league,
      outcome,
    });
  }
};

const uncached__getItems = async (
  league: League,
): Promise<ItemDataResult | null> => {
  const startedAt = Date.now();
  const [priceResult, currencyResult] = await Promise.allSettled([
    getPriceData(league),
    getCurrencyData(league),
  ]);
  const fetchContext = createItemDataFetchContext(priceResult, currencyResult);
  // Keep telemetry off the render path and let Next/Vercel finish the flush.
  const finish = (payload: {
    buildResult?: ItemDataBuildResult;
    error?: unknown;
  }) => {
    const durationMs = Date.now() - startedAt;
    after(() =>
      emitItemDataFetchEventSafely({
        league,
        durationMs,
        fetchContext,
        ...payload,
      }),
    );
  };
  let buildResult: ItemDataBuildResult | undefined;

  try {
    // Only emergency builds may use partial price data or render a full outage.
    const strictPriceError =
      priceResult.status === "fulfilled" &&
      priceResult.value.status !== "complete" &&
      !isUnavailablePrerenderAllowed
        ? priceResult.value.error
        : undefined;

    if (
      priceResult.status === "rejected" ||
      strictPriceError ||
      currencyResult.status === "rejected"
    ) {
      const errors: unknown[] = [];
      if (priceResult.status === "rejected") {
        errors.push(priceResult.reason);
      } else if (strictPriceError) {
        errors.push(strictPriceError);
      }
      if (currencyResult.status === "rejected") {
        errors.push(currencyResult.reason);
      }

      throw createItemDataFetchError(errors);
    }

    const priceData = priceResult.value;
    if (priceData.status === "unavailable") {
      finish({ error: priceData.error });
      return null;
    }

    buildResult = buildItemDataResult(priceData, currencyResult.value.data);
    const { data } = buildResult;

    if (data.items.length === 0) {
      const error = new Error(
        `Price fetch produced zero usable items after dust matching for ${getLeagueApiName(league)}`,
      );

      if (isUnavailablePrerenderAllowed) {
        finish({ buildResult, error });
        return null;
      }

      throw error;
    }

    finish({ buildResult });
    return data;
  } catch (error) {
    finish({ buildResult, error });
    throw error;
  }
};

function isQuiver(item: PriceItem) {
  return item.itemType === "Quiver";
}

function isItemInQualityIgnoreList(item: PriceItem) {
  return ITEMS_TO_IGNORE_QUALITY.includes(item.name);
}

function isNonQualityItem(item: PriceItem) {
  return isQuiver(item) || isItemInQualityIgnoreList(item);
}

function calculateDustEfficiency(
  priceItem: PriceItem,
  dustItem: DustItem,
  catalystPrice: number,
): {
  dustValue: number;
  dustPerChaos: number;
  catalyst: boolean;
  qualityType: "q0" | "q20";
  chaosCost: number;
  itemLevelCap: number;
} {
  const itemLevelCap = getItemLevelCap(dustItem);
  const dustMultiplier = getItemLevelDustMultiplier(itemLevelCap);
  const dustAtCap = Math.round(dustItem.dustValIlvl84 * dustMultiplier);
  const dustAtCapQ20 = Math.round(dustItem.dustValIlvl84Q20 * dustMultiplier);

  if (isNonQualityItem(priceItem)) {
    // Items that cannot have quality (quivers and specific items)
    return {
      dustValue: dustAtCap,
      dustPerChaos: dustAtCap / priceItem.chaos,
      catalyst: false,
      qualityType: "q0",
      chaosCost: priceItem.chaos,
      itemLevelCap,
    };
  }

  if (priceItem.type !== "UniqueAccessory") {
    // Weapon or Armor, always cheap to quality up
    return {
      dustValue: dustAtCapQ20,
      dustPerChaos: dustAtCapQ20 / priceItem.chaos,
      catalyst: false,
      qualityType: "q20",
      chaosCost: priceItem.chaos,
      itemLevelCap,
    };
  }

  const costToAddQuality = catalystPrice * 20; // 20 catalysts
  const defaultDustPerChaos = dustAtCap / priceItem.chaos;
  const catalystedDustPerChaos =
    dustAtCapQ20 / (priceItem.chaos + costToAddQuality);

  if (catalystedDustPerChaos > defaultDustPerChaos) {
    // Quality up is worth it
    return {
      dustValue: dustAtCapQ20,
      dustPerChaos: catalystedDustPerChaos,
      catalyst: true,
      qualityType: "q20",
      chaosCost: priceItem.chaos + costToAddQuality,
      itemLevelCap,
    };
  }

  // Quality up is not worth it
  return {
    dustValue: dustAtCap,
    dustPerChaos: defaultDustPerChaos,
    catalyst: false,
    qualityType: "q0",
    chaosCost: priceItem.chaos,
    itemLevelCap,
  };
}

/**
 * Calculates the low stock threshold as the 10th percentile of listing counts across items.
 * This value helps identify items with potentially low market availability.
 * Falls back to 1 for empty or invalid inputs to ensure a usable threshold.
 * @param merged - Array of merged item data containing listing counts.
 * @returns The calculated low stock threshold (minimum 1).
 */
function calculateLowStockThreshold(items: Item[]) {
  if (!Array.isArray(items) || items.length === 0) {
    return 1;
  }

  const listingCounts = items
    .map((item) => item.listingCount)
    .sort((a, b) => a - b);

  const PERCENTILE = 0.1;
  const index = Math.floor(PERCENTILE * (listingCounts.length - 1));
  const candidate = listingCounts[index];
  return Math.max(1, candidate ?? 1);
}

export const getItems = async (league: League) => {
  // Fulfilled currency fallbacks are cached with item data for up to one hour.
  // Separate mode keys keep emergency partial or unavailable results out of
  // normal runtime caches and prevent reuse in the other direction.
  return unstable_cache(
    async () => uncached__getItems(league),
    [
      league,
      "item-level-cap-v1",
      isUnavailablePrerenderAllowed ? "emergency" : "strict",
    ],
    {
      tags: [`items-${league}`],
      revalidate: 3600, // 1 hour
    },
  )();
};
