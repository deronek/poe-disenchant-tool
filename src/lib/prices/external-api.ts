import type { ErrorObject } from "serialize-error";
import type { ZodType } from "zod";
import { serializeError } from "serialize-error";

import type { PriceFetchContext } from "./prices";
import { getLeagueApiName, League } from "../leagues";

export type ExternalApiSource = "prices" | "currency";

export type ExternalApiErrorKind = "http" | "network" | "schema" | "empty-data";

export type ExternalApiErrorParams = {
  source: ExternalApiSource;
  league: League | string;
  resource: string;
  kind: ExternalApiErrorKind;
  message: string;
  status?: number;
  cause?: unknown;
  context?: Record<string, unknown>;
};

export class ExternalApiError extends Error {
  readonly source: ExternalApiSource;
  readonly league: League | string;
  readonly resource: string;
  readonly kind: ExternalApiErrorKind;
  readonly status?: number;
  readonly context?: Record<string, unknown>;
  override readonly cause?: unknown;

  constructor({
    source,
    league,
    resource,
    kind,
    message,
    status,
    cause,
    context,
  }: ExternalApiErrorParams) {
    super(message, { cause });
    this.name = "ExternalApiError";
    this.source = source;
    this.league = league;
    this.resource = resource;
    this.kind = kind;
    this.status = status;
    this.cause = cause;
    this.context = context;
  }
}

export type PriceDataUnavailableError = ExternalApiError & {
  context: { prices: PriceFetchContext };
};

export const isPriceDataUnavailableError = (
  error: unknown,
): error is PriceDataUnavailableError =>
  error instanceof ExternalApiError &&
  error.source === "prices" &&
  error.context?.prices !== undefined;

export const createExternalApiError = (
  params: ExternalApiErrorParams,
): ExternalApiError => new ExternalApiError(params);

export type ApiSuccess<T> = {
  ok: true;
  data: T;
  statusCode: number;
  attemptCount: number;
};

export type ApiFailure = {
  ok: false;
  error: ExternalApiError;
  attemptCount: number;
};

export type ApiResult<T> = ApiSuccess<T> | ApiFailure;

const FETCH_TIMEOUT_MS = 10_000;
const FETCH_RETRY_DELAY_MS = 250;

type FetchExternalApiJsonOptions<T> = {
  schema: ZodType<T>;
  headers: HeadersInit;
  attempts?: number;
  source: ExternalApiSource;
  league: League;
  resource: string;
  name: string;
  payloadName?: string;
};

const discardResponseBody = async (response: Response) => {
  try {
    await response.body?.cancel();
  } catch {
    // Preserve the original HTTP or network failure.
  }
};

export const fetchExternalApiJson = async <T>(
  url: string,
  {
    schema,
    headers,
    attempts = 1,
    source,
    league,
    resource,
    name,
    payloadName = name,
  }: FetchExternalApiJsonOptions<T>,
): Promise<ApiResult<T>> => {
  const leagueApiName = getLeagueApiName(league);
  const createError = (
    kind: ExternalApiErrorKind,
    message: string,
    status?: number,
    cause?: unknown,
  ) =>
    createExternalApiError({
      source,
      league,
      resource,
      kind,
      message,
      status,
      cause,
    });
  const waitForRetry = () =>
    new Promise<void>((resolve) => setTimeout(resolve, FETCH_RETRY_DELAY_MS));

  for (let attempt = 1; ; attempt += 1) {
    const signal = AbortSignal.timeout(FETCH_TIMEOUT_MS);
    let response: Response | undefined;
    let statusCode: number;
    let json: unknown;

    try {
      response = await fetch(url, { headers, signal });
      statusCode = response.status;

      if (!response.ok) {
        const shouldRetry =
          (response.status === 429 ||
            (response.status >= 500 && response.status <= 599)) &&
          attempt < attempts;
        await discardResponseBody(response);

        if (shouldRetry) {
          await waitForRetry();
          continue;
        }

        return {
          ok: false,
          error: createError(
            "http",
            `Failed to fetch ${name} for ${leagueApiName}: ${response.status} ${response.statusText}`,
            response.status,
          ),
          attemptCount: attempt,
        };
      }

      json = await response.json();
    } catch (error) {
      if (response?.ok && error instanceof SyntaxError) {
        return {
          ok: false,
          error: createError(
            "schema",
            `Malformed JSON for ${payloadName} payload for ${leagueApiName}`,
            response.status,
            error,
          ),
          attemptCount: attempt,
        };
      }

      if (response) {
        await discardResponseBody(response);
      }
      if (attempt >= attempts) {
        return {
          ok: false,
          error: createError(
            "network",
            `Failed to fetch ${name} for ${leagueApiName}`,
            response?.status,
            error,
          ),
          attemptCount: attempt,
        };
      }

      await waitForRetry();
      continue;
    }

    const parsed = schema.safeParse(json);
    if (!parsed.success) {
      return {
        ok: false,
        error: createError(
          "schema",
          `Invalid ${payloadName} payload for ${leagueApiName}`,
          statusCode,
          parsed.error,
        ),
        attemptCount: attempt,
      };
    }

    return {
      ok: true,
      data: parsed.data,
      statusCode,
      attemptCount: attempt,
    };
  }
};

export type ExternalApiErrorContext = {
  source: ExternalApiSource;
  league: League | string;
  resource: string;
  kind: ExternalApiErrorKind;
  status_code?: number;
  message: string;
  cause?: ErrorObject;
};

export const toExternalApiErrorContext = (
  error: ExternalApiError,
): ExternalApiErrorContext => {
  return {
    source: error.source,
    league: error.league,
    resource: error.resource,
    kind: error.kind,
    status_code: error.status,
    message: error.message,
    cause: serializeError(error.cause),
  };
};
