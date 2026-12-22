import { classYearLabel, displayName } from "@/lib/format";
import { toNameFields } from "@/lib/locker-classify";
import type { FeedPost } from "@/lib/locker-data";
import { athleteHref } from "@/lib/locker-paths";
import type { LockerPerson } from "@/lib/locker-types";
import {
  FEED_SECTIONS,
  canPostToFeedSection,
  canonicalizeFeedSection,
  type FeedSection,
} from "@/lib/feed-sections";
import type { HeadCoachIdentity } from "@/lib/head-coach";
import type { PlatformRole } from "@/lib/platform-roles";

export { FEED_SECTIONS };
export type { FeedSection };

export type ForYouCardPost = {
  id: string;
  authorLabel: string;
  createdAt: string;
  body: string;
  title?: string | null;
  mediaUrl?: string | null;
  section: FeedSection;
  alumniId?: string | null;
  officialHref?: string | null;
};

export type ForYouIdentity = {
  name: string;
  classYear: string | null;
  lockerHref: string;
  photoUrl: string | null;
  firstName: string | null;
  lastName: string;
  preferredName: string | null;
  fullName: string | null;
};

/**
 * For You compose boxes. Same ACL as `POST /api/feed/posts` —
 * alum → brothers; board → brothers+board; HeadCoach admin → all including sgarlata.
 */
export function forYouComposableSections(role: PlatformRole, poster?: HeadCoachIdentity | null): FeedSection[] {
  return FEED_SECTIONS.filter((section) => canPostToFeedSection(role, section, poster));
}

export const FOR_YOU_FILTERS = ["all", "brothers", "board", "sgarlata"] as const;
export type ForYouFilter = (typeof FOR_YOU_FILTERS)[number];

/** Visible For You headings. Keys stay `brothers` | `board` | `sgarlata`. */
export function forYouHeading(section: FeedSection) {
  if (section === "brothers") return "From Your Brothers";
  if (section === "board") return "From Your Board";
  return "From Your Headcoach";
}

export function forYouFilterLabel(filter: ForYouFilter) {
  if (filter === "all") return "All";
  if (filter === "brothers") return "Your Brothers";
  if (filter === "board") return "Board";
  return "From Your Headcoach";
}

export function forYouFilterAriaLabel(filter: ForYouFilter) {
  if (filter === "sgarlata") return "From Your Headcoach (Sgarlata)";
  return forYouFilterLabel(filter);
}

export function forYouFilterHref(filter: ForYouFilter) {
  return filter === "all" ? "/feed" : `/feed?section=${filter}`;
}

export function parseForYouFilter(value: string | string[] | null | undefined): ForYouFilter {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw || raw.trim().toLowerCase() === "all") return "all";
  const section = canonicalizeFeedSection(raw);
  return section ?? "all";
}

export function forYouSectionsForFilter(filter: ForYouFilter): FeedSection[] {
  return filter === "all" ? [...FEED_SECTIONS] : [filter];
}

export function forYouEmptyCopy(section: FeedSection) {
  if (section === "brothers") {
    return "When verified alumni or players post, their notes show here.";
  }
  if (section === "board") {
    return "When the Georgetown Board publishes, alumni will see it here.";
  }
  return "When the Head Coach posts, the note will show here.";
}

export function feedPostToCard(post: FeedPost): ForYouCardPost {
  const section: FeedSection = post.section ?? (post.source === "newsflash" ? "board" : "brothers");
  return {
    id: post.id,
    authorLabel: post.author_label,
    createdAt: post.created_at,
    body: post.body,
    title: post.title,
    mediaUrl: post.media_url ?? null,
    section,
    alumniId: post.author_alumni_id ?? null,
    officialHref: section === "sgarlata" ? "/messages/sgarlata" : null,
  };
}

export function identityFromPerson(
  person: Pick<
    LockerPerson,
    "firstName" | "lastName" | "preferredName" | "fullName" | "photoUrl" | "classYear" | "classLabel" | "id"
  >,
  fallbackName: string,
  photoUrl?: string | null,
): ForYouIdentity {
  return {
    name: displayName(toNameFields(person)) || fallbackName,
    classYear: person.classLabel || classYearLabel(person.classYear),
    lockerHref: athleteHref(person.id),
    photoUrl: photoUrl || person.photoUrl,
    firstName: person.firstName,
    lastName: person.lastName,
    preferredName: person.preferredName,
    fullName: person.fullName,
  };
}

export function identityFromLabel(name: string, lockerHref = "/home"): ForYouIdentity {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return {
    name: name.trim() || "Hoya",
    classYear: null,
    lockerHref,
    photoUrl: null,
    firstName: parts[0] ?? name,
    lastName: parts.slice(1).join(" ") || name,
    preferredName: null,
    fullName: name,
  };
}
