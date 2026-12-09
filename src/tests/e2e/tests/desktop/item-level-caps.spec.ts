import { expect, test } from "../../fixtures";

test("caps the trade search and explains the item's dust assumption", async ({
  poePage,
}) => {
  await poePage.setNameFilter("Death's Door");
  await poePage.waitForFilterDebounce();

  const tradeLink = poePage.getTradeLinkLocator("Death's Door");
  await expect(tradeLink).toBeVisible();
  await expect(tradeLink).toHaveAccessibleName(/ilvl 83/);
  const badge = poePage
    .getItemRow("Death's Door")
    .getByText("ilvl 83", { exact: true });
  await expect(badge).toBeVisible();
  await expect(badge).toHaveClass(/bg-blue-50/);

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
    "This item has a lower maximum item level than other items.",
  );
  await expect(info).toContainText("0.95x dust");
  await expect(info).toContainText("Override Active");
  await expect(info).toContainText(
    "Your minimum of ilvl 84 is above the cap, so searches use ilvl 83+ instead.",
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

  await expect(
    poePage.getItemRow("Death's Door").getByText("ilvl 83", { exact: true }),
  ).toHaveClass(/bg-secondary/);

  await poePage.getTradeLinkLocator("Death's Door").hover();
  const info = poePage.page
    .getByRole("tooltip")
    .last()
    .getByTestId("item-level-info");
  await expect(info).toContainText("Override Inactive");
  await expect(info).toContainText(
    "Your minimum of ilvl 70 is within the cap, so searches use ilvl 70+.",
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
