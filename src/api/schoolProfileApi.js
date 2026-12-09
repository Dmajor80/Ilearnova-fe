/**
 * The school's own profile (logo, motto, contact details, report card note),
 * which school admins edit and report card PDFs show.
 * Backend: /api/admin/school/profile/.
 */
import { http } from "./baseClient";

const PROFILE = "/api/admin/school/profile";

/** Most responses are `{ success, data }`; return the `data` part. */
const unwrap = (payload) => (payload && "data" in payload ? payload.data : payload);

/**
 * `changes` holds only the fields to change. With any File/Blob (logo,
 * principal_signature, school_stamp) it goes as multipart form data;
 * otherwise as JSON.
 */
const toBody = (changes) => {
  if (!Object.values(changes).some((value) => value instanceof Blob)) return changes;
  const form = new FormData();
  Object.entries(changes).forEach(([key, value]) => {
    if (value !== undefined && value !== null) form.append(key, value);
  });
  return form;
};

export const schoolProfileApi = {
  get: async () => unwrap(await http.get(`${PROFILE}/`, { auth: true })),
  save: async (changes) => unwrap(await http.patch(`${PROFILE}/`, toBody(changes), { auth: true })),
  /** The logo image as a Blob; rejects with status 404 when there is none. */
  logo: () => http.get(`${PROFILE}/logo/`, { auth: true, responseType: "blob" }),
  /** The principal's signature image as a Blob; rejects with status 404 when there is none. */
  signature: () => http.get(`${PROFILE}/signature/`, { auth: true, responseType: "blob" }),
  /** The school stamp image as a Blob; rejects with status 404 when there is none. */
  stamp: () => http.get(`${PROFILE}/stamp/`, { auth: true, responseType: "blob" }),
  /** A report card PDF filled with sample data, to preview the branding. */
  sampleReportCard: () => http.get(`${PROFILE}/sample-report-card/`, { auth: true, responseType: "blob" }),
};
