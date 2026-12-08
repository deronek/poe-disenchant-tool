import { expect, test } from "../../fixtures";

test("caps the trade search and explains the item's dust assumption", async ({
  poePage,
}) => {
  await poePage.setNameFilter("Death's Door");
  await poePage.waitForFilterDebounce();

  const tradeLink = poePage.getTradeLinkLocator("Death's Door");
  await expect(tradeLink).toBeVisible();
  await expect(
    poePage.getItemRow("Death's Door").getByText("ilvl 83", { exact: true }),
  ).toBeVisible();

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
  await expect(info).toContainText("0.95x dust");
  await expect(info).toContainText("ilvl 83+");
  await expect(info).toContainText("Reduced from your setting of 84.");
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

  await poePage.getTradeLinkLocator("Death's Door").hover();
  await expect(
    poePage.page.getByRole("tooltip").last().getByTestId("item-level-info"),
  ).toContainText("Your setting of 70 is unchanged.");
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
