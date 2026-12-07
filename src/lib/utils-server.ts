import "server-only";

export const isDevelopment = process.env.NODE_ENV !== "production";
export const isBuildTime = process.env.NEXT_PHASE === "phase-production-build";
export const isUnavailablePrerenderAllowed =
  isBuildTime && process.env.ALLOW_UNAVAILABLE_PRERENDER === "1";
