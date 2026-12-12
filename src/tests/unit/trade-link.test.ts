import type { TradeLinkSettings } from "@/lib/trade-link";
import { describe, expect, it } from "vitest";

import { createTradeLink } from "@/lib/trade-link";

const settings: TradeLinkSettings = {
  minItemLevel: 84,
  includeCorrupted: true,
  listingTimeFilter: "3days",
  onlineStatus: "available",
};

function getPayload(link: string) {
  const query = new URL(link).searchParams.get("q");
  if (query === null) throw new Error("Missing trade query");
  return JSON.parse(query);
}

describe("trade link item level caps", () => {
  it("lowers the minimum to the item's cap", () => {
    const link = createTradeLink("Waxen Soul", "covens", settings, 83);

    expect(getPayload(link).query.filters.misc_filters.filters.ilvl.min).toBe(
      83,
    );
  });

  it("keeps a lower user minimum unchanged", () => {
    const link = createTradeLink(
      "Waxen Soul",
      "covens",
      { ...settings, minItemLevel: 70 },
      83,
    );

    expect(getPayload(link).query.filters.misc_filters.filters.ilvl.min).toBe(
      70,
    );
  });

  it("uses the user minimum for an uncapped item", () => {
    const link = createTradeLink("Headhunter", "covens", settings, 84);

    expect(getPayload(link).query.filters.misc_filters.filters.ilvl.min).toBe(
      84,
    );
  });
});
