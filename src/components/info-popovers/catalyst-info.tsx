import { Orbit } from "lucide-react";

import { ChaosOrbIcon, Icon } from "@/components/icons";
import { useLeagueSession } from "@/components/league-session-context";
import { Separator } from "@/components/ui/separator";

const numberFormatter = new Intl.NumberFormat("en", {
  maximumFractionDigits: 2,
});

export function CatalystInfo() {
  const { catalyst } = useLeagueSession();
  const { primaryValue: unitPrice, estimated } = catalyst;
  const totalPrice = unitPrice * 20;

  return (
    <div className="flex flex-col gap-3 text-wrap">
      <div className="flex items-center gap-2">
        <Orbit className="size-4 text-purple-500 dark:text-purple-400" />
        <h4 className="text-sm font-semibold">Catalyst Recommendation</h4>
      </div>

      <p className="text-sm">
        Use the cheapest catalyst to reach 20% quality. This improves Dust /
        Chaos and chaos-based Efficiency.
      </p>

      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-2 text-sm">
        {catalyst.details && (
          <>
            <span className="text-muted-foreground">Cheapest catalyst</span>
            <span className="flex min-w-0 items-center justify-end gap-1.5 text-right font-medium">
              <Icon src={catalyst.details.icon} size={20} />
              <span className="min-w-0">{catalyst.details.name}</span>
            </span>
          </>
        )}
        <span className="text-muted-foreground">
          {estimated ? "Estimated cost" : "Catalyst cost"}
        </span>
        <span className="inline-flex items-center justify-end gap-1 font-medium whitespace-nowrap tabular-nums">
          {numberFormatter.format(20)} × {numberFormatter.format(unitPrice)}
          <ChaosOrbIcon size={14} /> ≈ {numberFormatter.format(totalPrice)}
          <ChaosOrbIcon size={14} />
        </span>
      </div>

      <Separator />

      <p className="text-muted-foreground text-xs leading-relaxed">
        Price is the raw trade listing. Dust / Chaos and chaos-based Efficiency
        include Catalyst Cost.
      </p>
    </div>
  );
}
