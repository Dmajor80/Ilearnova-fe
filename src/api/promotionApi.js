/**
 * End-of-session promotion of a whole school.
 * Backend: /api/admin/school/promotion/ (see ilearnova-be admin_app.promotion).
 */
import { http } from "./baseClient";

const BASE = "/api/admin/school/promotion/";
const unwrap = (payload) => (payload && "data" in payload ? payload.data : payload);

export const GRADUATE = "graduate";
export const STAY = "stay";

export const promotionApi = {
  /** `{ session, closed, classes: [{ id, name, student_count, students, suggested }], warnings }`. */
  preview: async (session) => unwrap(await http.get(`${BASE}preview/`, { auth: true, params: { session } })),
  /** `classes`: [{ class_id, to }]; `students`: [{ student_id, to }]. Returns the run. */
  promote: async ({ session, classes, students }) =>
    unwrap(await http.post(BASE, { session, classes, students }, { auth: true })),
  /** Past runs, newest first. */
  runs: async () => unwrap(await http.get(BASE, { auth: true }))?.runs || [],
  undo: async (runId) => unwrap(await http.post(`${BASE}${runId}/undo/`, {}, { auth: true })),
};

/** The academic session under way on `today` ("2025/2026"; a new one starts in September). */
export function currentSession(today = new Date()) {
  const start = today.getMonth() >= 8 ? today.getFullYear() : today.getFullYear() - 1;
  return `${start}/${start + 1}`;
}

/** The session before `session` ("2024/2025" for "2025/2026"). */
export function previousSession(session) {
  const start = Number(String(session).slice(0, 4)) - 1;
  return `${start}/${start + 1}`;
}
