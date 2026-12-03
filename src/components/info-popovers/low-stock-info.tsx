import { AlertCircle } from "lucide-react";

import { Badge } from "@/components/ui/badge";

interface LowStockInfoProps {
  name: string;
  listingCount: number;
  lowStockThreshold: number;
}

export function LowStockInfo({
  name,
  listingCount,
  lowStockThreshold,
}: LowStockInfoProps) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <AlertCircle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
        <h4 className="text-sm font-semibold">Few Listings</h4>
      </div>
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <Badge variant="amber" className="text-xs font-normal">
            <span className="font-semibold">{listingCount}</span>{" "}
            {listingCount === 1 ? "listing" : "listings"}
          </Badge>
        </div>
        <p className="mt-1 leading-relaxed">
          <strong>{name}</strong> has few trade listings, so its displayed price
          may be unreliable.
        </p>
        <p className="text-muted-foreground text-xs leading-relaxed">
          Listing count is below the league&apos;s 10th-percentile threshold of{" "}
          <span className="font-semibold">{lowStockThreshold}</span>.
        </p>
      </div>
    </div>
  );
}
