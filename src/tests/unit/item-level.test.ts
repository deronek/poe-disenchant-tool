import { describe, expect, it } from "vitest";

import { getDustData } from "@/lib/dust";
import {
  getItemLevelCap,
  getItemLevelDustLossPercentage,
  getItemLevelDustMultiplier,
} from "@/lib/dust/calculation";

function getCapForName(name: string): number {
  const item = getDustData().find((item) => item.name === name);
  if (item === undefined) throw new Error(`Missing dust item: ${name}`);
  return getItemLevelCap(item);
}

describe("item level caps", () => {
  it("reads restricted acquisition caps from the dust dataset", () => {
    expect(getCapForName("Waxen Soul")).toBe(83);
    expect(getCapForName("Chains of Emancipation")).toBe(82);
    expect(getCapForName("Oni-Goroshi")).toBe(80);
  });

  it("stores only exceptions and uses ilvl 84 when the cap is omitted", () => {
    const dustData = getDustData();
    expect(
      dustData.find((item) => item.name === "Headhunter"),
    ).not.toHaveProperty("itemLevelCap");
    expect(dustData.find((item) => item.name === "Waxen Soul")).toHaveProperty(
      "itemLevelCap",
      83,
    );
    expect(getCapForName("Headhunter")).toBe(84);
    expect(getItemLevelCap({})).toBe(84);
  });

  it("matches the dust formula relative to ilvl 84", () => {
    expect(getItemLevelDustMultiplier(84)).toBe(1);
    expect(getItemLevelDustMultiplier(83)).toBe(0.95);
    expect(getItemLevelDustMultiplier(82)).toBe(0.9);
    expect(getItemLevelDustMultiplier(80)).toBe(0.8);
    expect(getItemLevelDustMultiplier(65)).toBe(0.05);
  });

  it("converts the dust multiplier to a loss percentage", () => {
    expect(getItemLevelDustLossPercentage(84)).toBe(0);
    expect(getItemLevelDustLossPercentage(83)).toBe(5);
    expect(getItemLevelDustLossPercentage(82)).toBe(10);
    expect(getItemLevelDustLossPercentage(80)).toBe(20);
    expect(getItemLevelDustLossPercentage(65)).toBe(95);
  });
});
