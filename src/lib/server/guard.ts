import { createHash, timingSafeEqual } from "node:crypto";
import { getPasscode } from "./config";
import { ApiFailure } from "./http";

/**
 * Protection for the routes that spend money on third-party APIs.
 *
 * The app has no accounts, so anyone who finds a deployment could otherwise
 * use its keys. Three cheap layers keep that in check:
 *  1. an optional shared passcode (APP_PASSCODE),
 *  2. a same-origin check, so other websites cannot call the routes from a browser,
 *  3. a per-address rate limit.
 *
 * The rate limit lives in memory, so on serverless hosting it applies per
 * running instance. That is enough to stop a runaway loop or casual abuse.
 * A product with real users should add accounts and a shared store.
 */

export const PASSCODE_HEADER = "x-app-passcode";

function digest(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

export function passcodeMatches(given: string | null, expected: string): boolean {
  if (!given) return false;
  return timingSafeEqual(digest(given), digest(expected));
}

/** Whether a passcode is required, and whether this request carries the right one. */
export function passcodeState(request: Request): { required: boolean; authorized: boolean } {
  const expected = getPasscode();
  if (!expected) return { required: false, authorized: true };
  return { required: true, authorized: passcodeMatches(request.headers.get(PASSCODE_HEADER), expected) };
}

export function clientAddress(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim() || "unknown";
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  // Requests without an Origin header are not sent by a web page on another site.
  if (!origin) return true;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

interface Bucket {
  /** Start times of the requests inside the window. */
  hits: number[];
}

const buckets = new Map<string, Bucket>();
const MAX_BUCKETS = 5000;

export interface RateRule {
  name: string;
  limit: number;
  windowMs: number;
}

/** Returns the seconds to wait when the limit is exceeded, or null when the request may pass. */
export function hitRateLimit(key: string, rule: RateRule, now: number = Date.now()): number | null {
  const id = `${rule.name}:${key}`;
  let bucket = buckets.get(id);
  if (!bucket) {
    if (buckets.size >= MAX_BUCKETS) {
      // Drop the oldest entries. Map keeps insertion order.
      let drop = Math.ceil(MAX_BUCKETS / 10);
      for (const old of buckets.keys()) {
        buckets.delete(old);
        if (--drop <= 0) break;
      }
    }
    bucket = { hits: [] };
    buckets.set(id, bucket);
  }
  const cutoff = now - rule.windowMs;
  bucket.hits = bucket.hits.filter((t) => t > cutoff);
  if (bucket.hits.length >= rule.limit) {
    return Math.max(1, Math.ceil((bucket.hits[0] + rule.windowMs - now) / 1000));
  }
  bucket.hits.push(now);
  return null;
}

/** For tests. */
export function resetRateLimits(): void {
  buckets.clear();
}

/** Throws an `ApiFailure` unless the request may use a paid route. */
export function assertAllowed(request: Request, rule: RateRule): void {
  if (!sameOrigin(request)) {
    throw new ApiFailure(403, "forbidden_origin", "This request did not come from the app.");
  }
  const { required, authorized } = passcodeState(request);
  if (required && !authorized) {
    // Wrong guesses are limited much harder than normal use.
    const wait = hitRateLimit(clientAddress(request), { name: "passcode", limit: 10, windowMs: 10 * 60_000 });
    if (wait !== null) {
      throw new ApiFailure(429, "rate_limited", "Too many attempts. Try again later.", { "Retry-After": String(wait) });
    }
    throw new ApiFailure(401, "passcode_required", "This app needs its access code. Enter it in Settings.");
  }
  const wait = hitRateLimit(clientAddress(request), rule);
  if (wait !== null) {
    throw new ApiFailure(429, "rate_limited", "You are going a little fast. Try again in a moment.", {
      "Retry-After": String(wait),
    });
  }
}

/** A session is three takes. These limits allow about ten sessions in ten minutes per address. */
export const TRANSCRIBE_RULE: RateRule = { name: "transcribe", limit: 30, windowMs: 10 * 60_000 };
export const EVALUATE_RULE: RateRule = { name: "evaluate", limit: 40, windowMs: 10 * 60_000 };
