import type { CatalystItem } from "@/lib/prices";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { CatalystInfo } from "@/components/info-popovers";
import { LeagueSessionProvider } from "@/components/league-session-context";

function renderInfo(catalyst: CatalystItem | null) {
  return render(
    <LeagueSessionProvider
      league="standard"
      lowStockThreshold={5}
      catalyst={catalyst}
    >
      <CatalystInfo />
    </LeagueSessionProvider>,
  );
}

describe("CatalystInfo", () => {
  afterEach(cleanup);

  it("shows the cheapest catalyst, its cost, and the raw price distinction", () => {
    const { container } = renderInfo({
      id: "abrasive-catalyst",
      primaryValue: 0.4,
      name: "Abrasive Catalyst",
      icon: "https://example.com/abrasive-catalyst.png",
    });

    expect(screen.getByText("Abrasive Catalyst")).toBeTruthy();
    expect(
      screen.getByText(
        "This item is valuable enough to use catalysts for quality.",
      ),
    ).toBeTruthy();
    expect(
      container.querySelector(
        'img[src="https://example.com/abrasive-catalyst.png"]',
      ),
    ).toBeTruthy();
    const cost = screen.getByText("Catalyst cost").nextElementSibling;
    expect(cost?.textContent).toBe("20 × 0.4 = 8");
    expect(cost?.querySelectorAll('img[alt="Chaos Orb"]')).toHaveLength(2);
    expect(screen.getByText(/Price is the raw trade listing/)).toBeTruthy();
    expect(screen.queryByText(/Dust \/ Gold/)).toBeNull();
  });

  it("preserves price precision without synthesizing missing metadata", () => {
    renderInfo({ id: "abrasive-catalyst", primaryValue: 0.1125 });

    expect(
      screen.getByText("Catalyst cost").nextElementSibling?.textContent,
    ).toBe("20 × 0.1125 = 2.25");
    expect(screen.queryByText("Cheapest catalyst")).toBeNull();
    expect(screen.queryByText("Abrasive Catalyst")).toBeNull();
  });

  it("labels the fallback catalyst cost as estimated", () => {
    renderInfo(null);

    expect(screen.getByText("Estimated cost")).toBeTruthy();
    expect(
      screen.getByText("Estimated cost").nextElementSibling?.textContent,
    ).toBe("20 × 1 = 20");
    expect(screen.queryByText("Cheapest catalyst")).toBeNull();
  });
});
