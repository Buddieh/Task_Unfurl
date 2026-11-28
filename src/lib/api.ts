import type { BreakdownRequest, BreakdownResponse } from "./types";

const PASSCODE_KEY = "task-unfurl-passcode";

export function getPasscode(): string {
  try {
    return localStorage.getItem(PASSCODE_KEY) ?? "";
  } catch {
    return "";
  }
}

export function setPasscode(value: string) {
  try {
    localStorage.setItem(PASSCODE_KEY, value);
  } catch {
    /* storage unavailable */
  }
}

export class BreakdownError extends Error {
  constructor(public code: string) {
    super(code);
  }
}

export const ERROR_TEXT: Record<string, string> = {
  passcode: "Enter your passcode to use the breakdown.",
  daily_limit: "Today's breakdown limit is used up. Your existing steps still work.",
  busy: "Claude is busy right now. Try again in a moment.",
  refused: "Claude couldn't break this one down. Try rewording it.",
  offline: "You're offline. Existing steps still work; new breakdowns need a connection.",
  server_key: "The server's API key isn't set up correctly.",
};

export async function breakdown(req: BreakdownRequest): Promise<BreakdownResponse> {
  let res: Response;
  try {
    res = await fetch("/api/breakdown", {
      method: "POST",
      headers: { "content-type": "application/json", "x-passcode": getPasscode() },
      body: JSON.stringify(req),
    });
  } catch {
    throw new BreakdownError("offline");
  }
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new BreakdownError(data.error ?? "unknown");
  }
  return res.json();
}
