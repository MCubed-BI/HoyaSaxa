import { createHmac, timingSafeEqual } from "crypto";
import { getHeadCoachCredentials, isHeadCoachUsername } from "@/lib/head-coach";
import { allStaffUsernames, isAdminUsername, staffUsernamesFromEnv } from "@/lib/roles";

export const SESSION_COOKIE = "ga_session";
export const COACH_ROLE = "coach" as const;
export const DEFAULT_COACH_USERNAME = "Hoyas";
export const DEFAULT_COACH_PASSWORD = "Sgarlata35";

/** Marker segment for DB-backed Development / staff_roles password sessions. */
export const STAFF_DB_SESSION_MARKER = "staff";

export function getCoachCredentials() {
  return {
    username: process.env.COACH_USERNAME?.trim() || DEFAULT_COACH_USERNAME,
    password: process.env.COACH_PASSWORD || DEFAULT_COACH_PASSWORD,
  };
}

function hmac(secret: string, value: string) {
  return createHmac("sha256", secret).update(value).digest("hex");
}

function safeEqual(a: string, b: string) {
  const left = hmac("georgetown-alum-cmp", a);
  const right = hmac("georgetown-alum-cmp", b);
  return timingSafeEqual(Buffer.from(left), Buffer.from(right));
}

function sessionSecret() {
  const { username, password } = getCoachCredentials();
  return hmac("georgetown-alum-session", `${username}:${password}`);
}

function allowedStaffUsernames() {
  return allStaffUsernames(getCoachCredentials().username);
}

function isAllowedStaffUsername(username: string) {
  const needle = username.trim().toLowerCase();
  return allowedStaffUsernames().some((item) => item.toLowerCase() === needle);
}

function boardPassword() {
  return process.env.HOYA_BOARD_PASSWORD || getCoachCredentials().password;
}

/** Env-list staff session (classic `username.issuedAt.sig`). */
export function createSessionToken(username?: string) {
  const staffUsername = (username?.trim() || getCoachCredentials().username).trim();
  const issuedAt = Date.now().toString();
  const payload = `${staffUsername}.${issuedAt}`;
  return `${payload}.${hmac(sessionSecret(), payload)}`;
}

/**
 * DB-backed Development admin session (`username.issuedAt.staff.sig`).
 * Middleware can validate sync without consulting Neon.
 */
export function createDbStaffSessionToken(username: string) {
  const staffUsername = username.trim();
  if (!staffUsername) throw new Error("Username is required.");
  const issuedAt = Date.now().toString();
  const payload = `${staffUsername}.${issuedAt}.${STAFF_DB_SESSION_MARKER}`;
  return `${payload}.${hmac(sessionSecret(), payload)}`;
}

export function readSessionUsername(token: string | undefined | null) {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length < 3) return null;
  const signature = parts[parts.length - 1];
  if (!signature) return null;

  // Parse from the end so usernames may contain periods (e.g. Dev.Admin).
  if (parts.length >= 4 && parts[parts.length - 2] === STAFF_DB_SESSION_MARKER) {
    const issuedAt = parts[parts.length - 3];
    const username = parts.slice(0, -3).join(".");
    if (!username || !issuedAt || !/^\d+$/.test(issuedAt)) return null;
    const expected = hmac(sessionSecret(), `${username}.${issuedAt}.${STAFF_DB_SESSION_MARKER}`);
    if (!safeEqual(signature, expected)) return null;
    return username;
  }

  const issuedAt = parts[parts.length - 2];
  const username = parts.slice(0, -2).join(".");
  if (!username || !issuedAt || !/^\d+$/.test(issuedAt)) return null;
  const expected = hmac(sessionSecret(), `${username}.${issuedAt}`);
  if (!safeEqual(signature, expected)) return null;
  if (!isAllowedStaffUsername(username)) return null;
  return username;
}

export function getSessionUsername(token: string | undefined | null) {
  return readSessionUsername(token);
}

export function isValidSessionToken(token: string | undefined | null) {
  return Boolean(readSessionUsername(token));
}

export function isDbStaffSessionToken(token: string | undefined | null) {
  if (!token) return false;
  const parts = token.split(".");
  return (
    parts.length >= 4 &&
    parts[parts.length - 2] === STAFF_DB_SESSION_MARKER &&
    Boolean(readSessionUsername(token))
  );
}

export function verifyCredentials(username: string, password: string) {
  const trimmed = username.trim();
  if (!isAllowedStaffUsername(trimmed)) return false;
  if (isHeadCoachUsername(trimmed)) {
    return safeEqual(password, getHeadCoachCredentials().password);
  }
  const { username: coachUsername, password: coachPassword } = getCoachCredentials();
  const boardNames = staffUsernamesFromEnv(coachUsername).board.map((item) => item.toLowerCase());
  const useBoardPassword =
    Boolean(process.env.HOYA_BOARD_PASSWORD) &&
    !isAdminUsername(trimmed, coachUsername) &&
    boardNames.includes(trimmed.toLowerCase());
  return safeEqual(password, useBoardPassword ? boardPassword() : coachPassword);
}

/**
 * Env credentials first, then Development staff_roles password_hash.
 * Returns which session token shape to mint.
 */
export async function authenticateStaffLogin(username: string, password: string) {
  const trimmed = username.trim();
  if (!trimmed || !password) return null;
  if (isHeadCoachUsername(trimmed)) {
    try {
      const { ensureHeadCoachAccount } = await import("@/lib/head-coach-account");
      await ensureHeadCoachAccount();
    } catch {
      // Login still works from env credentials if Neon is unreachable.
    }
  }
  if (verifyCredentials(trimmed, password)) {
    return { username: trimmed, session: "env" as const };
  }
  try {
    const { verifyDevelopmentStaffCredentials } = await import("@/lib/development-staff");
    const matched = await verifyDevelopmentStaffCredentials(trimmed, password);
    if (!matched) return null;
    return { username: matched.username, session: "db" as const };
  } catch {
    return null;
  }
}

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 14,
  };
}
