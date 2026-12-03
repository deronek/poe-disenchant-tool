import type { ReactNode } from "react";

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

export function StatusPill({
  children,
  content,
}: {
  children: ReactNode;
  content: ReactNode;
}) {
  return (
    <>
      {/* Desktop lg+: tooltip */}
      <span className="hidden items-center lg:inline-flex">
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="inline-flex cursor-help items-center gap-1">
              {children}
            </span>
          </TooltipTrigger>
          <TooltipContent
            side="bottom"
            variant="popover"
            className="max-w-xs text-sm text-wrap"
          >
            {content}
          </TooltipContent>
        </Tooltip>
      </span>

      {/* Mobile: popover */}
      <span className="inline-flex items-center lg:hidden">
        <Popover>
          <PopoverTrigger asChild>
            <span className="inline-flex cursor-pointer items-center gap-1">
              {children}
            </span>
          </PopoverTrigger>
          <PopoverContent className="max-w-xs text-sm">
            {content}
          </PopoverContent>
        </Popover>
      </span>
    </>
  );
}

export function StatusPillItem({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      <span className="text-muted-foreground/50 select-none">·</span>
      {children}
    </span>
  );
}

export function StatusPillGroup({
  visibleCount,
  children,
}: {
  visibleCount: number;
  children: ReactNode;
}) {
  if (visibleCount === 0) return null;

  if (visibleCount > 1) {
    return (
      <span className="inline-flex flex-wrap items-center gap-2">
        {children}
      </span>
    );
  }

  return <span className="contents">{children}</span>;
}
