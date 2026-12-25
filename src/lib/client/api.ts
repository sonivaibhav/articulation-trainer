import type { ApiErrorBody, Coaching, EvaluateRequest, RoundKind, ServerStatus, Transcript } from "../types";

const PASSCODE_HEADER = "x-app-passcode";

/** A failed call to the app's own server routes. */
export class ApiError extends Error {
  /** HTTP status, or 0 when the server could not be reached at all. */
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }

  /** No connection: worth trying again when the device is back online. */
  get offline(): boolean {
    return this.status === 0;
  }

  /** Temporary failures that a second attempt may get past. */
  get retryable(): boolean {
    return this.status === 0 || this.status === 429 || this.status >= 500;
  }

  get needsPasscode(): boolean {
    return this.code === "passcode_required";
  }
}

async function call(path: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(path, { ...init, signal: AbortSignal.timeout(timeoutMs), cache: "no-store" });
  } catch (error) {
    const name = error instanceof Error ? error.name : "";
    if (name === "TimeoutError" || name === "AbortError") {
      throw new ApiError(504, "timeout", "The server took too long to answer.");
    }
    throw new ApiError(0, "offline", "You appear to be offline.");
  }
  if (response.ok) return response;

  let code = "http_error";
  let message = `The server answered with an error (${response.status}).`;
  try {
    const body = (await response.json()) as Partial<ApiErrorBody>;
    if (body.error?.code) code = body.error.code;
    if (body.error?.message) message = body.error.message;
  } catch {
    // Not JSON: keep the generic message.
  }
  throw new ApiError(response.status, code, message);
}

function passcodeHeaders(passcode: string): Record<string, string> {
  return passcode ? { [PASSCODE_HEADER]: passcode } : {};
}

export async function fetchServerStatus(passcode: string): Promise<ServerStatus> {
  const response = await call("/api/status", { headers: passcodeHeaders(passcode) }, 10_000);
  return (await response.json()) as ServerStatus;
}

export async function requestTranscript(input: {
  audio: ArrayBuffer;
  mimeType: string;
  durationMs: number;
  roundKind: RoundKind;
  passcode: string;
}): Promise<Transcript> {
  const response = await call(
    "/api/transcribe",
    {
      method: "POST",
      headers: {
        "Content-Type": input.mimeType || "audio/webm",
        "X-Duration-Ms": String(Math.round(input.durationMs)),
        "X-Round-Kind": input.roundKind,
        ...passcodeHeaders(input.passcode),
      },
      body: input.audio,
    },
    75_000,
  );
  return (await response.json()) as Transcript;
}

export async function requestCoaching(body: EvaluateRequest, passcode: string): Promise<Coaching> {
  const response = await call(
    "/api/evaluate",
    {
      method: "POST",
      headers: { "Content-Type": "application/json", ...passcodeHeaders(passcode) },
      body: JSON.stringify(body),
    },
    75_000,
  );
  return (await response.json()) as Coaching;
}
