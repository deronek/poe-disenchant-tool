import { expect, testMobile as test } from "../../fixtures";

test("shows the item-level exception and a working trade search", async ({
  poePage,
}) => {
  await poePage.setNameFilter("Death's Door");
  await poePage.waitForFilterDebounce();

  const payload = await poePage.parseTradeLinkPayload(
    await poePage.getTradeLink("Death's Door"),
  );
  expect(payload.query.filters.misc_filters.filters.ilvl.min).toBe(83);

  const badge = poePage.mobileCard("Death's Door").getByRole("button", {
    name: "ilvl 83, item level details for Death's Door",
  });
  await expect(badge).toHaveText("ilvl 83");
  await expect(badge).toHaveClass(/bg-blue-50/);
  const baseType = poePage
    .mobileCard("Death's Door")
    .getByText("Crusader Boots", { exact: true });
  expect(
    await baseType.evaluate(
      (element) => element.scrollWidth <= element.clientWidth,
    ),
  ).toBe(true);

  const popover = await poePage.openCardInfoPopover(
    "Death's Door",
    "ilvl 83, item level details for Death's Door",
  );
  await expect(popover).toContainText(
    "This item has a lower maximum item level than other items.",
  );
  await expect(popover).toContainText("0.95x dust");
  await expect(popover).toContainText("Override Active");
  await expect(popover).toContainText(
    "Your minimum of ilvl 84 is above the cap, so searches use ilvl 83+ instead.",
  );

  const cardBox = await poePage.mobileCard("Death's Door").boundingBox();
  const badgeBox = await badge.boundingBox();
  expect(cardBox).not.toBeNull();
  expect(badgeBox).not.toBeNull();
  expect(badgeBox!.x).toBeGreaterThanOrEqual(cardBox!.x);
  expect(badgeBox!.x + badgeBox!.width).toBeLessThanOrEqual(
    cardBox!.x + cardBox!.width,
  );
});

test("keeps cards and trade buttons the same size for capped and uncapped items", async ({
  poePage,
}) => {
  await poePage.setNameFilter("Death's Door");
  await poePage.waitForFilterDebounce();
  const capped = await poePage
    .getTradeLinkLocator("Death's Door")
    .boundingBox();
  const cappedCard = await poePage.mobileCard("Death's Door").boundingBox();

  await poePage.setNameFilter("Headhunter");
  await poePage.waitForFilterDebounce();
  const uncapped = await poePage
    .getTradeLinkLocator("Headhunter")
    .boundingBox();
  const uncappedCard = await poePage.mobileCard("Headhunter").boundingBox();

  expect(capped).not.toBeNull();
  expect(uncapped).not.toBeNull();
  expect(capped!.width).toBe(uncapped!.width);
  expect(capped!.height).toBe(uncapped!.height);
  expect(cappedCard!.height).toBe(uncappedCard!.height);
});
