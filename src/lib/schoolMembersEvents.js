/**
 * A window event announcing that the school's people changed: someone was
 * verified, rejected, added, edited, suspended, reinstated or removed, or a
 * parent link request was approved. Anything showing counts of people (e.g.
 * the dashboard's pending badges) listens and reloads, so it never goes stale
 * after the admin acts on another screen.
 */
export const SCHOOL_MEMBERS_CHANGED = "ilearnova:school-members-changed";

/**
 * `detail.kind` says whose list changed ("student", "teacher", "parent");
 * `detail.source` lets an announcer skip its own event, having reloaded.
 */
export function announceSchoolMembersChanged(detail = {}) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(SCHOOL_MEMBERS_CHANGED, { detail }));
}
