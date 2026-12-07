import { expect, testMobile as test } from "../../fixtures";

test("shows the item-level exception beside a working trade search", async ({
  poePage,
}) => {
  await poePage.setNameFilter("Death's Door");
  await poePage.waitForFilterDebounce();

  const payload = await poePage.parseTradeLinkPayload(
    await poePage.getTradeLink("Death's Door"),
  );
  expect(payload.query.filters.misc_filters.filters.ilvl.min).toBe(83);

  const popover = await poePage.openCardInfoPopover(
    "Death's Door",
    "Item level details for Death's Door",
  );
  await expect(popover).toContainText("0.95x dust");
  await expect(popover).toContainText("ilvl 83+");
  await expect(popover).toContainText("Reduced from your setting of 84.");

  const cardBox = await poePage.mobileCard("Death's Door").boundingBox();
  const badgeBox = await poePage
    .mobileCard("Death's Door")
    .getByRole("button", { name: "Item level details for Death's Door" })
    .boundingBox();
  expect(cardBox).not.toBeNull();
  expect(badgeBox).not.toBeNull();
  expect(badgeBox!.x).toBeGreaterThanOrEqual(cardBox!.x);
  expect(badgeBox!.x + badgeBox!.width).toBeLessThanOrEqual(
    cardBox!.x + cardBox!.width,
  );
});
