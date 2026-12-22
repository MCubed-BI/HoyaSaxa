/**
 * Idempotent Neon seed for the HeadCoach staff_roles row.
 * Safe to re-run: never deletes other accounts; only upserts HeadCoach + password_hash.
 */
import { hashAlumniPassword } from "@/lib/alumni-auth";
import { getDatabaseUrl, getSql } from "@/lib/db";
import { getHeadCoachCredentials, HEAD_COACH_USERNAME } from "@/lib/head-coach";

export const ENSURE_HEAD_COACH_UPDATE_SQL = `
UPDATE staff_roles
SET role = CASE
      WHEN staff_roles.role IN ('owner', 'admin') THEN staff_roles.role
      ELSE 'admin'
    END,
    password_hash = $2
WHERE lower(username) = lower($1)
RETURNING id, username, role
`;

export const ENSURE_HEAD_COACH_INSERT_SQL = `
INSERT INTO staff_roles (username, role, password_hash)
SELECT $1, 'admin', $2
WHERE NOT EXISTS (
  SELECT 1 FROM staff_roles WHERE lower(username) = lower($1)
)
RETURNING id, username, role
`;

function isUniqueViolation(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const code = "code" in error ? String(error.code) : "";
  if (code === "23505") return true;
  const message = error instanceof Error ? error.message : "";
  return /duplicate key value violates unique constraint|staff_roles_username_lower/i.test(message);
}

/**
 * Create or refresh the HeadCoach admin row with a scrypt password hash.
 * Called from `ensurePortalTables` (first portal DB touch) and HeadCoach login.
 */
export async function ensureHeadCoachAccount() {
  if (!getDatabaseUrl()) return;
  const sql = getSql();
  const { username, password } = getHeadCoachCredentials();
  const passwordHash = hashAlumniPassword(password);
  const params = [username || HEAD_COACH_USERNAME, passwordHash];

  const updated = (await sql.query(ENSURE_HEAD_COACH_UPDATE_SQL, params)) as unknown[];
  if (updated.length > 0) return;

  try {
    await sql.query(ENSURE_HEAD_COACH_INSERT_SQL, params);
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    await sql.query(ENSURE_HEAD_COACH_UPDATE_SQL, params);
  }
}
