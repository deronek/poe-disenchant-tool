import { expect, test } from "../../fixtures";

test("caps the trade search and explains the item's dust assumption", async ({
  poePage,
}) => {
  await poePage.setNameFilter("Death's Door");
  await poePage.waitForFilterDebounce();

  const tradeLink = poePage.getTradeLinkLocator("Death's Door");
  await expect(tradeLink).toBeVisible();
  await expect(tradeLink).toHaveAccessibleName(/ilvl 83 cap/);
  await expect(tradeLink).toHaveAccessibleName(/minimum lowered to ilvl 83/);
  const badge = poePage
    .getItemRow("Death's Door")
    .getByText("ilvl 83", { exact: true });
  await expect(badge).toBeVisible();
  await expect(badge).toHaveClass(/bg-blue-50/);
  await expect(badge.locator("svg")).toHaveCount(1);

  const tradeBox = await tradeLink.boundingBox();
  const badgeBox = await badge.boundingBox();
  expect(
    Math.abs(
      badgeBox!.x + badgeBox!.width / 2 - (tradeBox!.x + tradeBox!.width),
    ),
  ).toBeLessThanOrEqual(1);
  expect(
    Math.abs(
      badgeBox!.y + badgeBox!.height / 2 - (tradeBox!.y + tradeBox!.height),
    ),
  ).toBeLessThanOrEqual(1);

  const payload = await poePage.parseTradeLinkPayload(
    await poePage.getTradeLink("Death's Door"),
  );
  expect(payload.query.filters.misc_filters.filters.ilvl.min).toBe(83);

  await tradeLink.hover();
  const info = poePage.page
    .getByRole("tooltip")
    .last()
    .getByTestId("item-level-info");
  await expect(info).toBeVisible();
  await expect(info).toContainText(
    "This item cannot reach ilvl 84, so its maximum Dust Value is lower.",
  );
  await expect(info).toContainText("0.95x dust");
  await expect(info.locator("p strong")).toHaveText("ilvl 83");
  await expect(info).toContainText("Minimum Lowered");
  await expect(info).toContainText("Lower-level items yield less dust.");
  await expect(info).toContainText(
    "Trade Settings use a Minimum Item Level of ilvl 84, above this item's cap of ilvl 83. Searches use ilvl 83+ instead.",
  );
});

test("keeps a lower user minimum unchanged for capped items", async ({
  poePage,
}) => {
  await poePage.openAdvancedSettings();
  await poePage.setMinItemLevel(70);
  await poePage.closeAdvancedSettings();
  await poePage.setNameFilter("Death's Door");
  await poePage.waitForFilterDebounce();

  const payload = await poePage.parseTradeLinkPayload(
    await poePage.getTradeLink("Death's Door"),
  );
  expect(payload.query.filters.misc_filters.filters.ilvl.min).toBe(70);

  const badge = poePage
    .getItemRow("Death's Door")
    .getByText("ilvl 83", { exact: true });
  await expect(badge).toHaveClass(/bg-secondary/);
  await expect(badge.locator("svg")).toHaveCount(0);

  const tradeLink = poePage.getTradeLinkLocator("Death's Door");
  await expect(tradeLink).toHaveAccessibleName(/minimum unchanged/);
  await tradeLink.hover();
  const info = poePage.page
    .getByRole("tooltip")
    .last()
    .getByTestId("item-level-info");
  await expect(info).toContainText("Minimum Unchanged");
  await expect(info).toContainText(
    "Trade Settings use a Minimum Item Level of ilvl 70, at or below this item's cap of ilvl 83. Searches use ilvl 70+.",
  );
});

test("keeps the user minimum unchanged when it matches the cap", async ({
  poePage,
}) => {
  await poePage.openAdvancedSettings();
  await poePage.setMinItemLevel(83);
  await poePage.closeAdvancedSettings();
  await poePage.setNameFilter("Death's Door");
  await poePage.waitForFilterDebounce();

  const payload = await poePage.parseTradeLinkPayload(
    await poePage.getTradeLink("Death's Door"),
  );
  expect(payload.query.filters.misc_filters.filters.ilvl.min).toBe(83);

  const tradeLink = poePage.getTradeLinkLocator("Death's Door");
  await expect(tradeLink).toHaveAccessibleName(/minimum unchanged/);
  await tradeLink.hover();
  const info = poePage.page
    .getByRole("tooltip")
    .last()
    .getByTestId("item-level-info");
  await expect(info).toContainText("Minimum Unchanged");
  await expect(info).toContainText(
    "Trade Settings use a Minimum Item Level of ilvl 83, at or below this item's cap of ilvl 83. Searches use ilvl 83+.",
  );
});

test("keeps trade controls the same size for capped and uncapped items", async ({
  poePage,
}) => {
  await poePage.setNameFilter("Death's Door");
  await poePage.waitForFilterDebounce();
  const capped = await poePage
    .getTradeLinkLocator("Death's Door")
    .boundingBox();

  await poePage.setNameFilter("Headhunter");
  await poePage.waitForFilterDebounce();
  const uncapped = await poePage
    .getTradeLinkLocator("Headhunter")
    .boundingBox();

  expect(capped).not.toBeNull();
  expect(uncapped).not.toBeNull();
  expect(capped!.width).toBe(uncapped!.width);
  expect(capped!.height).toBe(uncapped!.height);
});
