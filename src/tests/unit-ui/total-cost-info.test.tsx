import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { TotalCostInfo } from "@/components/info-popovers";

const item = {
  chaos: 100,
  acquisitionChaosCost: 100,
  goldCost: 10_000,
  shouldCatalyst: false,
};

const details = {
  goldChaosCost: 5,
  effectiveChaosCost: 105,
};

describe("TotalCostInfo", () => {
  afterEach(cleanup);

  it("only mentions Catalyst Cost for catalyst recommendations", () => {
    const { rerender } = render(
      <TotalCostInfo item={item} details={details} goldValueChaosPer10k={5} />,
    );

    expect(
      screen.getByText(
        "Total Cost is the item price plus the Gold Fee converted to Chaos.",
      ),
    ).toBeTruthy();
    expect(screen.queryByText(/Catalyst Cost/)).toBeNull();

    rerender(
      <TotalCostInfo
        item={{ ...item, acquisitionChaosCost: 120, shouldCatalyst: true }}
        details={{ ...details, effectiveChaosCost: 125 }}
        goldValueChaosPer10k={5}
      />,
    );

    expect(
      screen.getByText(
        "Total Cost is the item price and Catalyst Cost plus the Gold Fee converted to Chaos.",
      ),
    ).toBeTruthy();
    expect(screen.queryByText(/any Catalyst Cost/)).toBeNull();
  });
});
