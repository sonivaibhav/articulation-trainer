import type { ApiErrorBody } from "../types";

/** An error that is safe to show to the user, with the HTTP status to send. */
export class ApiFailure extends Error {
  readonly status: number;
  readonly code: string;
  readonly headers?: Record<string, string>;

  constructor(status: number, code: string, message: string, headers?: Record<string, string>) {
    super(message);
    this.name = "ApiFailure";
    this.status = status;
    this.code = code;
    this.headers = headers;
  }
}

const NO_STORE = { "Cache-Control": "no-store" };

export function jsonResponse(data: unknown, status = 200): Response {
  return Response.json(data, { status, headers: NO_STORE });
}

export function errorResponse(
  status: number,
  code: string,
  message: string,
  headers?: Record<string, string>,
): Response {
  const body: ApiErrorBody = { error: { code, message } };
  return Response.json(body, { status, headers: { ...NO_STORE, ...headers } });
}

/**
 * Turns anything thrown inside a route into a response. Known failures keep
 * their message; everything else is logged and reported without details, so
 * provider errors and keys never reach the browser.
 */
export function toErrorResponse(error: unknown, where: string): Response {
  if (error instanceof ApiFailure) {
    return errorResponse(error.status, error.code, error.message, error.headers);
  }
  console.error(`[${where}] unexpected error`, error);
  return errorResponse(500, "internal_error", "Something went wrong on the server. Please try again.");
}

/** Maps a failed call to an upstream provider onto a user-safe failure. */
export function upstreamFailure(what: string, status: number, detail: string): ApiFailure {
  console.error(`[upstream] ${what} failed with ${status}: ${detail.slice(0, 500)}`);
  if (status === 401 || status === 403) {
    return new ApiFailure(502, "provider_auth", `The ${what} key was rejected. Check the key in the server settings.`);
  }
  if (status === 402) {
    return new ApiFailure(502, "provider_billing", `The ${what} account is out of credit.`);
  }
  if (status === 429) {
    return new ApiFailure(429, "provider_rate_limited", `The ${what} service is busy. Try again in a minute.`, {
      "Retry-After": "30",
    });
  }
  if (status === 408 || status === 504) {
    return new ApiFailure(504, "provider_timeout", `The ${what} service took too long. Try again.`);
  }
  return new ApiFailure(502, "provider_error", `The ${what} service returned an error. Try again.`);
}

/** Wraps fetch so that timeouts and network errors become user-safe failures. */
export async function fetchUpstream(what: string, url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs), cache: "no-store" });
  } catch (error) {
    const name = error instanceof Error ? error.name : "";
    if (name === "TimeoutError" || name === "AbortError") {
      throw new ApiFailure(504, "provider_timeout", `The ${what} service took too long. Try again.`);
    }
    console.error(`[upstream] ${what} request failed`, error);
    throw new ApiFailure(502, "provider_unreachable", `Could not reach the ${what} service. Try again.`);
  }
}
