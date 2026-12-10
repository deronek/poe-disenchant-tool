import type { EfficiencyMode } from "@/lib/efficiency";
import type {
  AppColumnDef,
  AppHeaderContext,
  AppRow,
} from "@/lib/table-features";
import type { ColumnDefTemplate } from "@tanstack/react-table";
import * as React from "react";
import { ExternalLink, Info, PackageMinus, TrendingDown } from "lucide-react";

import { useAdvancedSettings } from "@/components/advanced-settings-context";
import { EfficiencyUnit, useEfficiencySettings } from "@/components/efficiency";
import {
  CatalystIcon,
  ChaosOrbIcon,
  DivineOrbIcon,
  DustIcon,
  GoldIcon,
  Icon,
} from "@/components/icons";
import {
  CatalystInfo,
  DustInfo,
  GoldInfo,
  ItemLevelInfo,
  ItemMarkingInfo,
  LowStockInfo,
  TotalCostInfo,
} from "@/components/info-popovers";
import { useLeagueSession } from "@/components/league-session-context";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useTradeLink } from "@/components/use-trade-link";
import { COLUMN_IDS } from "@/lib/column-ids";
import { getEfficiencyColumnHeaderName } from "@/lib/efficiency";
import { rangeFilterFn } from "@/lib/filters";
import { DEFAULT_ITEM_LEVEL_CAP } from "@/lib/item-level";
import { useRowSelected } from "@/lib/use-row-selected";
import { cn } from "@/lib/utils";

const DustValueHeader: ColumnDefTemplate<AppHeaderContext> = React.memo(
  function DustValueHeaderComponent() {
    return (
      <div className="flex w-full flex-1 items-center">
        <p>Dust Value</p>
        <Tooltip>
          <TooltipTrigger
            className="ml-auto pl-1"
            aria-label="Learn more about dust value calculation"
          >
            <Info className="size-5 text-blue-600 dark:text-blue-400" />
          </TooltipTrigger>
          <TooltipContent className="max-w-[460px] text-sm" variant="popover">
            <DustInfo />
          </TooltipContent>
        </Tooltip>
      </div>
    );
  },
  // Force memoization as we don't use header context,
  // and tooltip context is static
  () => true,
);

const ChaosCell: AppColumnDef["cell"] = function ChaosCellComponent({
  row,
  column,
}) {
  const chaosValue = row.getValue(COLUMN_IDS.CHAOS) as number;
  const divineValue = row.original.divine;
  const threshold = column.columnDef.meta?.divinePriceThreshold;

  // Show the price in divines when:
  // - We have a threshold available (calculated from divine/chaos rate)
  // - Item has a divine price
  // - Chaos value is above the threshold
  if (threshold && divineValue && divineValue > 0 && chaosValue >= threshold) {
    const { element: compactDivine, hasCompactSuffix } = renderCompactNumber(
      divineValue,
      compactFormatterPrice,
      chaosValue,
    );

    // If divine value is in compact representation, show both full divine and chaos in tooltip
    if (hasCompactSuffix) {
      return (
        <span className="inline-flex w-full justify-end gap-1">
          <Tooltip>
            <TooltipTrigger className="select-text">
              {compactDivine}
            </TooltipTrigger>
            <TooltipContent variant="popover" className="px-3 py-1.5 text-xs">
              <div className="flex items-center gap-1">
                {standardFormatterPrice.format(divineValue)}
                <DivineOrbIcon size={16} />
              </div>
              <div className="text-muted-foreground mt-1 flex items-center gap-1">
                {standardFormatterPrice.format(chaosValue)}
                <ChaosOrbIcon size={16} />
              </div>
            </TooltipContent>
          </Tooltip>
          <DivineOrbIcon />
        </span>
      );
    }

    // If divine value has no compact representation, show only chaos in tooltip
    return (
      <span className="inline-flex w-full justify-end gap-1">
        <Tooltip>
          <TooltipTrigger className="select-text">
            <span data-full-value={chaosValue}>
              {standardFormatterPrice.format(divineValue)}
            </span>
          </TooltipTrigger>
          <TooltipContent variant="popover" className="px-3 py-1.5 text-xs">
            <div className="flex items-center gap-1">
              {standardFormatterPrice.format(chaosValue)}
              <ChaosOrbIcon size={16} />
            </div>
          </TooltipContent>
        </Tooltip>
        <DivineOrbIcon />
      </span>
    );
  }

  // Showing only chaos price - component handles tooltip based on compact representation present
  return (
    <span className="inline-flex w-full justify-end gap-1">
      <CompactNumberTooltip
        value={chaosValue}
        compactFormatter={compactFormatterPrice}
        standardFormatter={standardFormatterPrice}
      />
      <ChaosOrbIcon />
    </span>
  );
};

const GoldFeeHeader: ColumnDefTemplate<AppHeaderContext> = React.memo(
  function GoldFeeHeaderComponent() {
    return (
      <div className="flex w-full flex-1 items-center">
        <p>Gold Fee</p>
        <Tooltip>
          <TooltipTrigger
            className="ml-auto pl-1"
            aria-label="Learn more about gold fee"
          >
            <Info className="size-5 text-blue-600 dark:text-blue-400" />
          </TooltipTrigger>
          <TooltipContent className="max-w-[460px] text-sm" variant="popover">
            <GoldInfo />
          </TooltipContent>
        </Tooltip>
      </div>
    );
  },
  // Force memoization as we don't use header context,
  // and tooltip context is static
  () => true,
);

const GoldCell: AppColumnDef["cell"] = function GoldCellComponent({ row }) {
  const value = row.getValue(COLUMN_IDS.GOLD_FEE) as number;
  return (
    <span className="inline-flex w-full justify-end gap-1">
      <CompactNumberTooltip
        value={value}
        compactFormatter={compactFormatterGlobal}
        standardFormatter={standardFormatterGlobal}
      />
      <GoldIcon />
    </span>
  );
};

const CalculatedDustValueCell: AppColumnDef["cell"] =
  function CalculatedDustValueCellComponent({ row }) {
    const value = row.getValue(COLUMN_IDS.CALCULATED_DUST_VALUE) as number;
    const qualityType = row.original.qualityType;
    const shouldCatalyst = row.original.shouldCatalyst;
    return (
      <div
        className={cn(
          "flex w-full justify-between",
          shouldCatalyst &&
            "bg-radial from-purple-400/30 to-transparent to-80%",
        )}
      >
        {shouldCatalyst && (
          <Tooltip>
            <TooltipTrigger
              className="shrink-0"
              aria-label={`Catalyst recommendation details for ${row.original.name}`}
            >
              <CatalystIcon size={24} />
            </TooltipTrigger>
            <TooltipContent
              className="w-80 max-w-[calc(100vw-2rem)] text-sm"
              variant="popover"
            >
              <CatalystInfo />
            </TooltipContent>
          </Tooltip>
        )}
        <span className="ml-auto inline-flex items-center gap-1">
          <CompactNumberTooltip
            value={value}
            compactFormatter={compactFormatterGlobal}
            standardFormatter={standardFormatterGlobal}
          />
          <DustIcon />
          <span className="text-muted-foreground w-6 text-left text-xs">
            ({qualityType})
          </span>
        </span>
      </div>
    );
  };

const DustPerChaosCell: AppColumnDef["cell"] =
  function DustPerChaosCellComponent({ row }) {
    const value = row.getValue(COLUMN_IDS.DUST_PER_CHAOS) as number;
    return (
      <span className="block w-full">
        <span className="float-right inline-flex items-center gap-1 align-baseline">
          <CompactNumberTooltip
            value={value}
            compactFormatter={compactFormatterGlobal}
            standardFormatter={standardFormatterGlobal}
          />
          <DustIcon />
          <span className="text-muted-foreground">/</span>
          <ChaosOrbIcon />
        </span>
      </span>
    );
  };

const EfficiencyCell: AppColumnDef["cell"] = function EfficiencyCellComponent({
  row,
}) {
  const { settings } = useEfficiencySettings();
  const item = row.original;
  const details = item.totalCostDetails;
  const value = row.getValue(COLUMN_IDS.EFFICIENCY) as number;

  return (
    <span className="flex w-full items-center justify-end gap-1">
      {details !== null && (
        <Tooltip>
          <TooltipTrigger
            aria-label={`Show total cost breakdown for ${item.name}`}
            className="mr-auto"
          >
            <Info className="size-4 text-blue-600 dark:text-blue-400" />
          </TooltipTrigger>

          <TooltipContent variant="popover" className="max-w-[340px] text-sm">
            <TotalCostInfo
              item={item}
              details={details}
              goldValueChaosPer10k={settings.goldValueChaosPer10k}
            />
          </TooltipContent>
        </Tooltip>
      )}

      <CompactNumberTooltip
        value={value}
        compactFormatter={compactFormatterGlobal}
        standardFormatter={standardFormatterGlobal}
      />

      <EfficiencyUnit mode={settings.mode} slots={item.slots} size="md" />
    </span>
  );
};

const MarkHeader: ColumnDefTemplate<AppHeaderContext> = React.memo(
  function MarkHeaderComponent() {
    return (
      <div className="flex w-full items-center">
        <p>Mark</p>
        <Tooltip>
          <TooltipTrigger
            className="ml-auto"
            aria-label="Learn more about item marking"
          >
            <Info className="size-5 text-blue-600 dark:text-blue-400" />
          </TooltipTrigger>
          <TooltipContent className="max-w-[280px] text-sm" variant="popover">
            <ItemMarkingInfo />
          </TooltipContent>
        </Tooltip>
      </div>
    );
  },
  // Force memoization as we don't use header context,
  // and tooltip context is static
  () => true,
);

const compactFormatterGlobal = new Intl.NumberFormat("en", {
  notation: "compact",
  compactDisplay: "short",
  maximumFractionDigits: 1,
});

const standardFormatterGlobal = new Intl.NumberFormat("en", {
  notation: "standard",
  maximumFractionDigits: 1,
});

const compactFormatterPrice = new Intl.NumberFormat("en", {
  notation: "compact",
  compactDisplay: "short",
  maximumFractionDigits: 2,
});

const standardFormatterPrice = new Intl.NumberFormat("en", {
  notation: "standard",
  maximumFractionDigits: 2,
});

// Reusable tooltip wrapper for compact numbers
const CompactNumberTooltip = React.memo(function CompactNumberTooltip({
  value,
  compactFormatter,
  standardFormatter,
}: {
  value: number;
  compactFormatter: Intl.NumberFormat;
  standardFormatter: Intl.NumberFormat;
}) {
  const { element: compact, hasCompactSuffix } = renderCompactNumber(
    value,
    compactFormatter,
  );

  if (!hasCompactSuffix) {
    return (
      <span data-full-value={value}>{standardFormatter.format(value)}</span>
    );
  }

  const full = standardFormatter.format(value);

  return (
    <Tooltip>
      <TooltipTrigger className="select-text">{compact}</TooltipTrigger>
      <TooltipContent variant="popover" className="px-3 py-1.5 text-xs">
        <div className="flex items-center gap-1">{full}</div>
      </TooltipContent>
    </Tooltip>
  );
});

const ItemIcon = React.memo(function ItemIcon({ src }: { src: string }) {
  return (
    <div className="flex items-center justify-center">
      <Icon src={src} size={36} loading="lazy" className="rounded-sm" />
    </div>
  );
});

export function renderCompactNumber(
  value: number,
  formatter: Intl.NumberFormat,
  fullValue?: number,
) {
  const parts = formatter.formatToParts(value);
  const hasCompactSuffix = parts.some((part) => part.type === "compact");

  const element = (
    <span data-full-value={fullValue ?? value}>
      {parts.map(({ type, value: partValue }, index) => {
        if (type === "compact") {
          return (
            <span key={index} className="text-muted-foreground ml-1 text-xs">
              {partValue}
            </span>
          );
        }
        return <span key={index}>{partValue}</span>;
      })}
    </span>
  );

  return { element, hasCompactSuffix };
}

const TradeLinkCell: AppColumnDef["cell"] = function TradeLinkCellComponent({
  row,
}) {
  const name = row.getValue(COLUMN_IDS.NAME) as string;
  const { settings } = useAdvancedSettings();
  const { lowStockThreshold } = useLeagueSession();
  const itemLevelCap = row.original.tradeItemLevelCap;
  const hasItemLevelCap = itemLevelCap < DEFAULT_ITEM_LEVEL_CAP;
  const isOverrideActive = settings.minItemLevel > itemLevelCap;
  const link = useTradeLink(name, itemLevelCap);
  const listingCount = row.original.listingCount;
  const isLowStock = listingCount < lowStockThreshold;

  const linkElement = (
    <a
      href={link}
      target="_blank"
      rel="noreferrer"
      aria-label={`Open trade search for ${name} in new tab${isLowStock ? " (few listings)" : ""}${hasItemLevelCap ? ` (normal cap ilvl ${itemLevelCap}, ${isOverrideActive ? `minimum lowered to ilvl ${itemLevelCap}` : "minimum unchanged"})` : ""}`}
      title={`Open trade search for ${name}`}
      className="inline-flex items-center gap-2"
    >
      <ExternalLink className="size-5" />
      {hasItemLevelCap && (
        <Badge
          variant={isOverrideActive ? "blue" : "secondary"}
          className="absolute right-0 bottom-0 translate-x-1/2 translate-y-1/2 px-1.5 py-0 text-[11px] leading-4"
          aria-hidden="true"
        >
          {isOverrideActive && <TrendingDown />}
          ilvl {itemLevelCap}
        </Badge>
      )}
      {isLowStock && (
        <Badge
          variant="amber"
          className="absolute -top-1 -right-2 size-4 border-none bg-transparent p-0"
          aria-hidden="true"
        >
          <PackageMinus />
        </Badge>
      )}
    </a>
  );

  const button = (
    <Button
      asChild
      variant="default"
      size="lg"
      className="text-primary bg-primary/10 hover:bg-primary/20 border-input hover:border-primary relative mx-auto gap-2 border border-solid"
    >
      {linkElement}
    </Button>
  );

  const content =
    isLowStock || hasItemLevelCap ? (
      <Tooltip>
        <TooltipTrigger asChild className="cursor-pointer">
          {button}
        </TooltipTrigger>
        <TooltipContent className="max-w-[320px] text-sm" variant="popover">
          <div className="flex flex-col gap-3">
            {hasItemLevelCap && <ItemLevelInfo itemLevelCap={itemLevelCap} />}
            {hasItemLevelCap && isLowStock && <div className="border-t" />}
            {isLowStock && (
              <LowStockInfo
                name={name}
                listingCount={listingCount}
                lowStockThreshold={lowStockThreshold}
              />
            )}
          </div>
        </TooltipContent>
      </Tooltip>
    ) : (
      button
    );

  return <div className="flex w-full flex-1 items-center">{content}</div>;
};

function MarkCheckbox({ row, name }: { row: AppRow; name: string }) {
  const selected = useRowSelected(row);

  return (
    <div className="flex items-center justify-center">
      <Checkbox
        className="border-primary/30 hover:border-primary/40 size-7"
        checked={selected}
        onCheckedChange={(v) => row.toggleSelected(v === true)}
        aria-label={`Mark ${name} as purchased`}
      />
    </div>
  );
}

const MarkCell: AppColumnDef["cell"] = ({ row }) => (
  <MarkCheckbox row={row} name={row.getValue(COLUMN_IDS.NAME) as string} />
);

export const createColumns = (
  divinePriceThreshold: number | null,
  efficiencyMode: EfficiencyMode,
): AppColumnDef[] => {
  return [
    {
      accessorKey: COLUMN_IDS.ICON,
      header: "",
      size: 40,
      enableSorting: false,
      enableHiding: false,
      cell: ({ row }) => {
        const icon = row.getValue(COLUMN_IDS.ICON) as string;
        return <ItemIcon src={icon} />;
      },
    },
    {
      accessorKey: COLUMN_IDS.NAME,
      header: "Name",
      size: 140,
      filterFn: (row, _columnId, filterValue) => {
        const query = String(filterValue ?? "")
          .trim()
          .toLowerCase();
        if (query === "") return true;
        const nameVal = String(
          row.getValue(COLUMN_IDS.NAME) ?? "",
        ).toLowerCase();
        const variantVal = String(row.original.variant ?? "").toLowerCase();
        return nameVal.includes(query) || variantVal.includes(query);
      },
      cell: ({ row }) => {
        const name = row.getValue(COLUMN_IDS.NAME) as string;
        const variant = row.original.variant;
        return (
          <div
            className="truncate"
            title={name + (variant ? ` — ${variant}` : "")}
          >
            <p className={`truncate font-semibold tracking-[0.015em]`}>
              {name}
            </p>
            {variant && (
              <p className={`text-muted-foreground truncate`}>{variant}</p>
            )}
          </div>
        );
      },
    },
    {
      accessorKey: COLUMN_IDS.CHAOS,
      header: () => <span>Price</span>,
      size: 85,
      meta: {
        className: "text-right tabular-nums",
        divinePriceThreshold: divinePriceThreshold,
        headerName: "Price",
      },
      filterFn: rangeFilterFn,
      cell: ChaosCell,
    },
    {
      accessorKey: COLUMN_IDS.CALCULATED_DUST_VALUE,
      header: DustValueHeader,
      size: 130,
      meta: { className: "text-right tabular-nums", headerName: "Dust Value" },
      filterFn: rangeFilterFn,
      cell: CalculatedDustValueCell,
    },
    {
      accessorKey: COLUMN_IDS.DUST_PER_CHAOS,
      header: () => <span>Dust / Chaos</span>,
      size: 115,
      meta: {
        className:
          "text-right tabular-nums relative " +
          "bg-gradient-to-l from-primary/6 to-transparent dark:from-primary/7 dark:to-transparent " +
          "after:content-[''] after:absolute after:inset-y-0 after:right-0 after:w-px after:bg-border",
        headerName: "Dust / Chaos",
      },
      cell: DustPerChaosCell,
    },
    {
      accessorKey: COLUMN_IDS.EFFICIENCY,
      header: getEfficiencyColumnHeaderName(efficiencyMode),
      size: 155,
      meta: {
        className:
          "text-right tabular-nums bg-gradient-to-r from-primary/6 to-transparent dark:from-primary/7 dark:to-transparent",
      },
      cell: EfficiencyCell,
    },
    {
      accessorKey: COLUMN_IDS.GOLD_FEE,
      header: GoldFeeHeader,
      size: 115,
      meta: { className: "text-right tabular-nums", headerName: "Gold Fee" },
      filterFn: rangeFilterFn,
      cell: GoldCell,
    },
    {
      id: COLUMN_IDS.TRADE_LINK,
      header: "Trade Search",
      size: 80,
      enableSorting: false,
      cell: TradeLinkCell,
    },
    {
      id: COLUMN_IDS.SELECT,
      header: MarkHeader,
      size: 75,
      enableSorting: false,
      enableHiding: false,
      cell: MarkCell,
    },
  ];
};
