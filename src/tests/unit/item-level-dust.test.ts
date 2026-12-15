import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  unstable_cache: (fn: () => unknown) => fn,
}));
vi.mock("next/server", () => ({
  after: (task: Promise<unknown> | (() => unknown)) => {
    if (typeof task === "function") return task();
    return task;
  },
}));
vi.mock("@/lib/axiom/server", () => ({
  emitWideEvent: vi.fn().mockResolvedValue(undefined),
  normalizeError: (error: unknown) => ({ message: String(error) }),
}));
vi.mock("@/lib/dust", () => ({
  getDustData: () => [
    {
      name: "Waxen Soul",
      itemLevelCap: 83,
      slots: 6,
      goldCost: 100,
      dustValIlvl84: 100,
      dustValIlvl84Q20: 140,
    },
    {
      name: "Chains of Emancipation",
      itemLevelCap: 82,
      slots: 2,
      goldCost: 100,
      dustValIlvl84: 100,
      dustValIlvl84Q20: 140,
    },
    {
      name: "Oni-Goroshi",
      itemLevelCap: 80,
      slots: 6,
      goldCost: 100,
      dustValIlvl84: 100,
      dustValIlvl84Q20: 140,
    },
  ],
}));
vi.mock("@/lib/prices", () => ({
  getPriceData: vi.fn().mockResolvedValue({
    status: "complete",
    error: null,
    items: [
      {
        type: "UniqueArmour",
        name: "Waxen Soul",
        chaos: 10,
        baseType: "Base",
        icon: "https://example.com/waxen.png",
        listingCount: 5,
        itemType: "Body Armour",
      },
      {
        type: "UniqueAccessory",
        name: "Chains of Emancipation",
        chaos: 10,
        baseType: "Base",
        icon: "https://example.com/chains.png",
        listingCount: 5,
        itemType: "Belt",
      },
      {
        type: "UniqueWeapon",
        name: "Oni-Goroshi",
        chaos: 10,
        baseType: "Base",
        icon: "https://example.com/oni.png",
        listingCount: 5,
        itemType: "Sword",
      },
    ],
    context: { resources_failed: [], invalid_line_count: 0 },
  }),
  getCurrencyData: vi.fn().mockResolvedValue({
    data: {
      catalyst: { id: "expensive-catalyst", primaryValue: 1000 },
      divineRate: null,
    },
    context: {},
  }),
}));

beforeEach(() => {
  vi.resetModules();
});

describe("dust values at item level caps", () => {
  it("scales dust and keeps quality selection consistent", async () => {
    const { getItems } = await import("@/lib/item-data/item-data");
    const result = (await getItems("standard"))!;
    const items = new Map(result.items.map((item) => [item.name, item]));

    expect(items.get("Waxen Soul")).toMatchObject({
      calculatedDustValue: 133,
      dustPerChaos: 13,
      qualityType: "q20",
      itemLevelCap: 83,
    });
    expect(items.get("Chains of Emancipation")).toMatchObject({
      calculatedDustValue: 90,
      dustPerChaos: 9,
      qualityType: "q0",
      itemLevelCap: 82,
    });
    expect(items.get("Oni-Goroshi")).toMatchObject({
      calculatedDustValue: 112,
      dustPerChaos: 11,
      qualityType: "q20",
      itemLevelCap: 80,
    });
  });
});
