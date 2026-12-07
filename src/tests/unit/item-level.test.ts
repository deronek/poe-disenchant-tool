import { describe, expect, it } from "vitest";

import { getItemLevelCap, getItemLevelDustMultiplier } from "@/lib/item-level";

describe("item level caps", () => {
  it("uses the normal cap for items with restricted acquisition", () => {
    expect(getItemLevelCap("Waxen Soul")).toBe(83);
    expect(getItemLevelCap("Chains of Emancipation")).toBe(82);
    expect(getItemLevelCap("Oni-Goroshi")).toBe(80);
  });

  it("uses ilvl 84 for items without an exception", () => {
    expect(getItemLevelCap("Headhunter")).toBe(84);
  });

  it("matches the dust formula relative to ilvl 84", () => {
    expect(getItemLevelDustMultiplier(84)).toBe(1);
    expect(getItemLevelDustMultiplier(83)).toBe(0.95);
    expect(getItemLevelDustMultiplier(82)).toBe(0.9);
    expect(getItemLevelDustMultiplier(80)).toBe(0.8);
    expect(getItemLevelDustMultiplier(65)).toBe(0.05);
  });
});
