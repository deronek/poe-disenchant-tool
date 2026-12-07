import type { CatalystPrice } from "@/lib/item-data";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { CatalystInfo } from "@/components/info-popovers";
import { LeagueSessionProvider } from "@/components/league-session-context";

function renderInfo(catalyst: CatalystPrice) {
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
      primaryValue: 0.4,
      estimated: false,
      details: {
        name: "Abrasive Catalyst",
        icon: "https://example.com/abrasive-catalyst.png",
      },
    });

    expect(screen.getByText("Abrasive Catalyst")).toBeTruthy();
    expect(
      screen.getByText(
        /Use the cheapest catalyst to reach 20% quality\. This improves Dust \/ Chaos and chaos-based Efficiency\./,
      ),
    ).toBeTruthy();
    expect(
      container.querySelector(
        'img[src="https://example.com/abrasive-catalyst.png"]',
      ),
    ).toBeTruthy();
    const cost = screen.getByText("Catalyst cost").nextElementSibling;
    expect(cost?.textContent).toBe("20 × 0.4 ≈ 8");
    expect(cost?.querySelectorAll('img[alt="Chaos Orb"]')).toHaveLength(2);
    expect(
      screen.getByText(
        /Price is the raw trade listing\. Dust \/ Chaos and chaos-based Efficiency include Catalyst Cost\./,
      ),
    ).toBeTruthy();
    expect(screen.queryByText(/Dust \/ Gold/)).toBeNull();
  });

  it("rounds prices without synthesizing missing metadata", () => {
    renderInfo({ primaryValue: 0.1125, estimated: false });

    expect(
      screen.getByText("Catalyst cost").nextElementSibling?.textContent,
    ).toBe("20 × 0.11 ≈ 2.25");
    expect(screen.queryByText("Cheapest catalyst")).toBeNull();
    expect(screen.queryByText("Abrasive Catalyst")).toBeNull();
  });

  it("labels the fallback catalyst cost as estimated", () => {
    renderInfo({ primaryValue: 1, estimated: true });

    expect(screen.getByText("Estimated cost")).toBeTruthy();
    expect(
      screen.getByText("Estimated cost").nextElementSibling?.textContent,
    ).toBe("20 × 1 ≈ 20");
    expect(screen.queryByText("Cheapest catalyst")).toBeNull();
  });
});
