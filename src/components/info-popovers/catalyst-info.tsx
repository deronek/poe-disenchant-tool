import { Orbit } from "lucide-react";

import { ChaosOrbIcon, Icon } from "@/components/icons";
import { useLeagueSession } from "@/components/league-session-context";
import { Separator } from "@/components/ui/separator";

const numberFormatter = new Intl.NumberFormat("en", {
  maximumFractionDigits: 2,
});

function formatCatalystName(id: string) {
  return id
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

export function CatalystInfo() {
  const { catalyst } = useLeagueSession();
  const unitPrice = catalyst?.primaryValue ?? 1;
  const totalPrice = unitPrice * 20;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <Orbit className="size-4 text-purple-500 dark:text-purple-400" />
        <h4 className="text-sm font-semibold">Catalyst Recommendation</h4>
      </div>

      <p className="text-sm">
        This item is valuable enough to use catalysts for quality.
      </p>

      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-2 text-sm">
        {catalyst && (
          <>
            <span className="text-muted-foreground">Cheapest catalyst</span>
            <span className="flex min-w-0 items-center justify-end gap-1.5 text-right font-medium">
              {catalyst.icon && <Icon src={catalyst.icon} size={20} />}
              <span className="min-w-0">
                {catalyst.name ?? formatCatalystName(catalyst.id)}
              </span>
            </span>
          </>
        )}
        <span className="text-muted-foreground">
          {catalyst ? "Catalyst cost" : "Estimated cost"}
        </span>
        <span className="inline-flex items-center justify-end gap-1 font-medium whitespace-nowrap tabular-nums">
          {numberFormatter.format(20)} × {numberFormatter.format(unitPrice)}
          <ChaosOrbIcon size={14} /> = {numberFormatter.format(totalPrice)}
          <ChaosOrbIcon size={14} />
        </span>
      </div>

      <Separator />

      <p className="text-muted-foreground text-xs leading-relaxed">
        Price is the raw trade listing. Catalyst cost is included in chaos-based
        calculations.
      </p>
    </div>
  );
}
