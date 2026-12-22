import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { hashAlumniPassword, verifyAlumniPassword } from "./alumni-auth";
import { allowRequest } from "./access";
import { authenticateStaffLogin, createSessionToken, readSessionUsername, verifyCredentials } from "./auth";
import { canPostToFeedSection, deniedFeedSectionMessage } from "./feed-sections";
import {
  DEFAULT_HEAD_COACH_PASSWORD,
  HEAD_COACH_USERNAME,
  canPostHeadCoachSpots,
  getHeadCoachCredentials,
  isHeadCoachIdentity,
  isHeadCoachUsername,
} from "./head-coach";
import { ENSURE_HEAD_COACH_INSERT_SQL, ENSURE_HEAD_COACH_UPDATE_SQL } from "./head-coach-account";
import { jsonAccessDenied } from "./messages-api";
import { canPostSgarlata } from "./messages-auth";
import { canPostToMessageChannel } from "./messages-dm";
import { canPostSgarlataOrCoachBoard } from "./platform-roles";
import { resolveRoleFromEnv } from "./roles";

const originalEnv = { ...process.env };

afterEach(() => {
  process.env = { ...originalEnv };
});

const headCoachAccess = {
  role: "owner" as const,
  mode: "admin" as const,
  source: "staff" as const,
  label: HEAD_COACH_USERNAME,
  alumniId: null,
  verifiedHoya: false,
};

const otherAdminAccess = {
  role: "owner" as const,
  mode: "admin" as const,
  source: "staff" as const,
  label: "Mike",
  alumniId: null,
  verifiedHoya: false,
};

const sgarlataChannel = {
  slug: "sgarlata",
  kind: "official",
};

describe("HeadCoach account", () => {
  it("logs in with the configured HeadCoach credentials", async () => {
    assert.equal(getHeadCoachCredentials().username, "HeadCoach");
    assert.equal(getHeadCoachCredentials().password, "Sgar35");
    assert.equal(verifyCredentials("HeadCoach", "Sgar35"), true);
    assert.equal(verifyCredentials("headcoach", DEFAULT_HEAD_COACH_PASSWORD), true);
    assert.equal(verifyCredentials("HeadCoach", "Sgarlata35"), false);
    assert.equal(verifyCredentials("Hoyas", "Sgar35"), false);

    const authenticated = await authenticateStaffLogin("HeadCoach", "Sgar35");
    assert.deepEqual(authenticated, { username: "HeadCoach", session: "env" });
    assert.equal(await authenticateStaffLogin("HeadCoach", "wrong"), null);

    const token = createSessionToken("HeadCoach");
    assert.equal(readSessionUsername(token), "HeadCoach");
    assert.equal(resolveRoleFromEnv("HeadCoach", "Hoyas"), "owner");
  });

  it("hashes the HeadCoach password with the app scrypt scheme", () => {
    const stored = hashAlumniPassword(DEFAULT_HEAD_COACH_PASSWORD);
    assert.match(stored, /^scrypt:/);
    assert.equal(verifyAlumniPassword("Sgar35", stored), true);
    assert.equal(verifyAlumniPassword("Sgarlata35", stored), false);
    assert.match(ENSURE_HEAD_COACH_UPDATE_SQL, /password_hash/);
    assert.match(ENSURE_HEAD_COACH_INSERT_SQL, /HeadCoach|username/i);
    assert.match(ENSURE_HEAD_COACH_INSERT_SQL, /NOT EXISTS/);
  });

  it("lets only HeadCoach post to head coach spots", () => {
    const poster = { username: "HeadCoach", label: "HeadCoach" };
    const otherAdmin = { username: "Mike", label: "Mike" };

    assert.equal(isHeadCoachUsername("HeadCoach"), true);
    assert.equal(isHeadCoachIdentity(poster), true);
    assert.equal(canPostHeadCoachSpots("admin", poster), true);
    assert.equal(canPostHeadCoachSpots("admin", otherAdmin), false);
    assert.equal(canPostSgarlataOrCoachBoard("admin", poster), true);
    assert.equal(canPostSgarlataOrCoachBoard("admin"), false);
    assert.equal(canPostSgarlataOrCoachBoard("admin", otherAdmin), false);

    assert.equal(canPostToFeedSection("admin", "sgarlata", poster), true);
    assert.equal(canPostToFeedSection("admin", "sgarlata", otherAdmin), false);
    assert.equal(canPostToFeedSection("admin", "sgarlata"), false);
    assert.equal(canPostToFeedSection("admin", "board", otherAdmin), true);
    assert.equal(canPostToFeedSection("admin", "brothers", otherAdmin), true);
    assert.match(deniedFeedSectionMessage("admin", "sgarlata", otherAdmin) ?? "", /HeadCoach/);
    assert.equal(deniedFeedSectionMessage("admin", "sgarlata", poster), null);

    assert.equal(
      allowRequest(headCoachAccess, "/api/messages/channels/sgarlata/posts", "POST"),
      true,
    );
    assert.equal(
      allowRequest(headCoachAccess, "/api/portal/coach-messages", "POST"),
      true,
    );
    assert.equal(
      allowRequest(otherAdminAccess, "/api/messages/channels/sgarlata/posts", "POST"),
      false,
    );
    assert.equal(allowRequest(otherAdminAccess, "/api/portal/coach-messages", "POST"), false);
    assert.equal(allowRequest(otherAdminAccess, "/api/messages/channels/sgarlata/posts", "GET"), true);
  });

  it("returns 403 when other admins or non-HeadCoach users post to sgarlata", () => {
    const headCoach = {
      kind: "staff" as const,
      label: "HeadCoach",
      viewerKey: "staff:headcoach",
      canPost: true,
      isAdmin: true,
      alumniId: null,
    };
    const otherAdmin = {
      kind: "staff" as const,
      label: "Hoyas",
      viewerKey: "staff:hoyas",
      canPost: true,
      isAdmin: true,
      alumniId: null,
    };
    const alum = {
      kind: "alum" as const,
      label: "Patrick Finnegan",
      viewerKey: "alum:x",
      canPost: false,
      alumniId: "11111111-1111-4111-8111-111111111111",
    };

    assert.equal(canPostSgarlata(headCoach), true);
    assert.equal(canPostSgarlata(otherAdmin), false);
    assert.equal(canPostToMessageChannel(sgarlataChannel, headCoach), true);
    assert.equal(canPostToMessageChannel(sgarlataChannel, otherAdmin), false);
    assert.equal(canPostToMessageChannel(sgarlataChannel, alum), false);
    assert.equal(jsonAccessDenied({ viewer: headCoach, channel: sgarlataChannel, action: "post" }), null);
    assert.deepEqual(jsonAccessDenied({ viewer: otherAdmin, channel: sgarlataChannel, action: "post" }), {
      status: 403,
      error: "Forbidden",
    });
    assert.deepEqual(jsonAccessDenied({ viewer: alum, channel: sgarlataChannel, action: "post" }), {
      status: 403,
      error: "Forbidden",
    });
  });

  it("honors HOYA_HEAD_COACH_PASSWORD without dropping admin status", () => {
    process.env.HOYA_HEAD_COACH_PASSWORD = "CustomCoach99";
    process.env.HOYA_ADMIN_USERNAMES = "Pat";
    assert.equal(verifyCredentials("HeadCoach", "CustomCoach99"), true);
    assert.equal(verifyCredentials("HeadCoach", "Sgar35"), false);
    assert.equal(resolveRoleFromEnv("HeadCoach", "Hoyas"), "owner");
    assert.equal(resolveRoleFromEnv("Pat", "Hoyas"), "owner");
  });
});
