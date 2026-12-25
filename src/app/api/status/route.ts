import {
  ConfigError,
  describeCoach,
  describeStt,
  getCoachConfig,
  getSttConfig,
} from "@/lib/server/config";
import { connection } from "next/server";
import { passcodeState } from "@/lib/server/guard";
import { jsonResponse } from "@/lib/server/http";
import type { ServerStatus } from "@/lib/types";

/**
 * Tells the app what the server can do: which services are connected, whether
 * it is in demo mode and whether an access code is needed. Never returns keys.
 */
export async function GET(request: Request): Promise<Response> {
  // The answer depends on the server's settings at the time of the request,
  // so it must never be worked out once at build time and reused.
  await connection();
  const { required, authorized } = passcodeState(request);
  try {
    const stt = getSttConfig();
    const coach = getCoachConfig(process.env, stt);
    const status: ServerStatus = {
      demo: stt.provider === "mock",
      stt: describeStt(stt),
      coach: describeCoach(coach),
      passcodeRequired: required,
      authorized,
    };
    return jsonResponse(status);
  } catch (error) {
    if (!(error instanceof ConfigError)) throw error;
    const status: ServerStatus = {
      demo: true,
      stt: { provider: "mock", model: null },
      coach: { provider: "mock", model: null },
      passcodeRequired: required,
      authorized,
      configError: error.message,
    };
    return jsonResponse(status);
  }
}
