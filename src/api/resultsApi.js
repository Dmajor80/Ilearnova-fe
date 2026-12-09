/**
 * Term results: score components, score sheets, publishing, report cards.
 * Backend: /api/results/ (see ilearnova-be results_app).
 */
import { http } from "./baseClient";
import { jobsApi } from "./jobsApi";
import { runJob } from "@/lib/jobs/jobs";

const RESULTS = "/api/results";

/** Most responses are `{ success, data }`; return the `data` part. */
export const unwrap = (payload) => (payload && "data" in payload ? payload.data : payload);

const savedScores = (payload) => ({
  results: unwrap(payload) || [],
  unpublished: payload?.unpublished ?? 0,
});

const get = async (path, params) => unwrap(await http.get(path, { auth: true, params }));

const reportCard = async (path, period) => {
  const job = await runJob(http.post(path, {}, { auth: true, params: period }));
  return jobsApi.file(job);
};

export const resultsApi = {
  // Rubrics
  defaults: () => get(`${RESULTS}/grading/`),
  schoolPolicy: () => get(`${RESULTS}/school/grading-policy/`),
  saveSchoolPolicy: async (changes) =>
    unwrap(await http.patch(`${RESULTS}/school/grading-policy/`, changes, { auth: true })),
  subjectAssessment: (subjectId) => get(`${RESULTS}/subjects/${subjectId}/assessment/`),
  saveSubjectAssessment: async (subjectId, components) =>
    unwrap(
      await http.put(`${RESULTS}/subjects/${subjectId}/assessment/`, { components }, { auth: true })
    ),
  resetSubjectAssessment: async (subjectId) =>
    unwrap(await http.del(`${RESULTS}/subjects/${subjectId}/assessment/`, { auth: true })),

  // Teachers
  mySubjects: () => get(`${RESULTS}/subjects/`),
  myClasses: () => get(`${RESULTS}/classes/`),
  scoreSheet: (subjectId, period) => get(`${RESULTS}/subjects/${subjectId}/scores/`, period),
  /** Returns { results, unpublished }: `unpublished` counts published
   * results this edit hid again until the teacher republishes. */
  saveScores: async (subjectId, period, results) =>
    savedScores(
      await http.post(`${RESULTS}/subjects/${subjectId}/scores/`, { ...period, results }, { auth: true })
    ),
  /** Saved by the server in the background; `onProgress(job)` hears how far
   * it got. Row problems come back as `field_errors.rows`, as for a save. */
  uploadScores: async (subjectId, period, file, { onProgress } = {}) => {
    const form = new FormData();
    form.append("session", period.session);
    form.append("term", period.term);
    form.append("file", file);
    const job = await runJob(http.post(`${RESULTS}/subjects/${subjectId}/upload/`, form, { auth: true }), {
      onProgress,
    });
    return savedScores(job.result);
  },
  scoreTemplate: (subjectId, period, fileFormat = "xlsx") =>
    http.get(`${RESULTS}/subjects/${subjectId}/template/`, {
      auth: true,
      params: { ...period, file_format: fileFormat },
      responseType: "blob",
    }),
  publish: async (subjectId, period, publish = true) =>
    unwrap(
      await http.post(`${RESULTS}/subjects/${subjectId}/publish/`, { ...period, publish }, { auth: true })
    ),
  /** Delete one saved result, e.g. for a student who no longer takes the subject. */
  deleteResult: (resultId) => http.del(`${RESULTS}/entries/${resultId}/`, { auth: true }),
  broadsheet: (classId, period) => get(`${RESULTS}/classes/${classId}/broadsheet/`, period),
  /** The class's students with their average and report card comments. */
  reportComments: (classId, period) => get(`${RESULTS}/classes/${classId}/comments/`, period),
  /** `comments`: [{ student_id, class_teacher_comment?, principal_comment?, promoted_to?, class_teacher_attribution? }]. */
  saveReportComments: async (classId, period, comments, extra = {}) =>
    unwrap(
      await http.put(
        `${RESULTS}/classes/${classId}/comments/`,
        { ...period, ...extra, comments },
        { auth: true }
      )
    ),

  // Students and parents
  myReports: (period) => get(`${RESULTS}/me/`, period),
  /** The PDF is built in the background; resolves with it as a Blob. */
  myReportCard: (period) => reportCard(`${RESULTS}/me/report-card/`, period),
  childReports: (childId, period) => get(`${RESULTS}/children/${childId}/`, period),
  childReportCard: (childId, period) => reportCard(`${RESULTS}/children/${childId}/report-card/`, period),
  /** School branding image ("signature" or "stamp") as a Blob for report cards. */
  organizationAsset: (organizationId, asset) =>
    http.get(`${RESULTS}/organizations/${organizationId}/${asset}/`, { auth: true, responseType: "blob" }),
};
