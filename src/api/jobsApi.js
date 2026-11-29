/**
 * Background jobs (imports, bulk deletes, exports, report cards).
 * Backend: /api/jobs/ (ilearnova-be jobs_app).
 */
import { http } from "./baseClient";

const unwrap = (payload) => (payload && "data" in payload ? payload.data : payload);

export const jobsApi = {
  list: async () => unwrap(await http.get("/api/jobs/", { auth: true })) || [],
  get: async (jobId) => unwrap(await http.get(`/api/jobs/${jobId}/`, { auth: true })),
  /** The file a finished job made, as a Blob. */
  file: (job) => http.get(job.download_url, { auth: true, responseType: "blob" }),
};
