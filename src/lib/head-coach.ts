/**
 * Special Head Coach admin account.
 *
 * Login: `HeadCoach` / `Sgar35` (override password with HOYA_HEAD_COACH_PASSWORD).
 * Full admin tools stay on. Posting to head-coach spots (For You `sgarlata`,
 * `/messages/sgarlata`, `POST /api/portal/coach-messages`) is this account only.
 */
export const HEAD_COACH_USERNAME = "HeadCoach";
export const DEFAULT_HEAD_COACH_PASSWORD = "Sgar35";

export type HeadCoachIdentity = {
  username?: string | null;
  label?: string | null;
  name?: string | null;
};

export function getHeadCoachCredentials() {
  return {
    username: HEAD_COACH_USERNAME,
    password: process.env.HOYA_HEAD_COACH_PASSWORD || DEFAULT_HEAD_COACH_PASSWORD,
  };
}

export function isHeadCoachUsername(value: string | null | undefined) {
  return Boolean(value && value.trim().toLowerCase() === HEAD_COACH_USERNAME.toLowerCase());
}

export function isHeadCoachIdentity(identity: HeadCoachIdentity | null | undefined) {
  if (!identity) return false;
  return (
    isHeadCoachUsername(identity.username) ||
    isHeadCoachUsername(identity.label) ||
    isHeadCoachUsername(identity.name)
  );
}

/** Admin tools stay on for every admin; compose rights are username-gated. */
export function canPostHeadCoachSpots(
  role: string | null | undefined,
  identity: HeadCoachIdentity | null | undefined,
) {
  if (role !== "admin" && role !== "owner" && role !== "coach") return false;
  return isHeadCoachIdentity(identity);
}
