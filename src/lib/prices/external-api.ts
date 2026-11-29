import type { ErrorObject } from "serialize-error";
import { serializeError } from "serialize-error";

import type { League } from "../leagues";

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

export const createExternalApiError = (
  params: ExternalApiErrorParams,
): ExternalApiError => new ExternalApiError(params);

export type ApiSuccess<T> = {
  ok: true;
  data: T;
  statusCode: number;
};

export type ApiFailure = {
  ok: false;
  error: ExternalApiError;
};

export type ApiResult<T> = ApiSuccess<T> | ApiFailure;

export const getApiResultStatusCode = <T>(
  result: ApiResult<T>,
): number | undefined => {
  return result.ok ? result.statusCode : result.error.status;
};

const FETCH_TIMEOUT_MS = 10_000;
const FETCH_RETRY_DELAY_MS = 250;

type FetchExternalApiJsonOptions = {
  headers: HeadersInit;
  attempts?: number;
  timeoutMs?: number;
  retryDelayMs?: number;
};

type ExternalApiJsonResult =
  | {
      ok: true;
      data: unknown;
      response: Response;
      attemptCount: number;
    }
  | {
      ok: false;
      kind: "http";
      response: Response;
      attemptCount: number;
    }
  | {
      ok: false;
      kind: "json";
      response: Response;
      error: SyntaxError;
      attemptCount: number;
    }
  | {
      ok: false;
      kind: "network";
      response?: Response;
      error: unknown;
      attemptCount: number;
    };

const discardResponseBody = async (response: Response) => {
  try {
    await response.body?.cancel();
  } catch {
    // Preserve the original HTTP or network failure.
  }
};

export const fetchExternalApiJson = async (
  url: string,
  {
    headers,
    attempts = 1,
    timeoutMs = FETCH_TIMEOUT_MS,
    retryDelayMs = FETCH_RETRY_DELAY_MS,
  }: FetchExternalApiJsonOptions,
): Promise<ExternalApiJsonResult> => {
  const waitForRetry = () =>
    new Promise<void>((resolve) => setTimeout(resolve, retryDelayMs));

  for (let attempt = 1; ; attempt += 1) {
    const signal = AbortSignal.timeout(timeoutMs);
    let response: Response | undefined;

    try {
      response = await fetch(url, { headers, signal });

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

        return { ok: false, kind: "http", response, attemptCount: attempt };
      }

      const data: unknown = await response.json();
      return { ok: true, data, response, attemptCount: attempt };
    } catch (error) {
      if (response?.ok && error instanceof SyntaxError) {
        return {
          ok: false,
          kind: "json",
          response,
          error,
          attemptCount: attempt,
        };
      }

      if (response) {
        await discardResponseBody(response);
      }
      if (attempt >= attempts) {
        return {
          ok: false,
          kind: "network",
          response,
          error,
          attemptCount: attempt,
        };
      }

      await waitForRetry();
    }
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
