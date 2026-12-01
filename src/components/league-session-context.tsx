"use client";

import type { CatalystPrice } from "@/lib/item-data";
import type { League } from "@/lib/leagues";
import * as React from "react";

interface LeagueSessionContextValue {
  league: League;
  lowStockThreshold: number;
  catalyst: CatalystPrice;
}

const LeagueSessionContext =
  React.createContext<LeagueSessionContextValue | null>(null);

interface LeagueSessionProviderProps {
  league: League;
  lowStockThreshold: number;
  catalyst: CatalystPrice;
  children: React.ReactNode;
}

export function LeagueSessionProvider({
  league,
  lowStockThreshold,
  catalyst,
  children,
}: LeagueSessionProviderProps) {
  // Stable value: league data only changes across page navigation, so the
  // context value is referentially stable for the lifetime of a league page.
  const value = React.useMemo(
    () => ({ league, lowStockThreshold, catalyst }),
    [league, lowStockThreshold, catalyst],
  );

  return (
    <LeagueSessionContext.Provider value={value}>
      {children}
    </LeagueSessionContext.Provider>
  );
}

export function useLeagueSession(): LeagueSessionContextValue {
  const ctx = React.useContext(LeagueSessionContext);
  if (!ctx) {
    throw new Error(
      "useLeagueSession must be used within a LeagueSessionProvider",
    );
  }
  return ctx;
}
