/** Addresses and values shared by the Playwright configuration and the tests. */

export const PORT = Number(process.env.E2E_PORT ?? 3217);

/** The app in demo mode: sample transcripts and sample coaching, no keys needed. */
export const APP_URL = `http://localhost:${PORT}`;

/** A second copy of the same build that asks for an access code. */
export const LOCKED_URL = `http://localhost:${PORT + 1}`;
export const ACCESS_CODE = "open-sesame";
