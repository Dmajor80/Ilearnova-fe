/**
 * Per-subject question bank. Teachers see their own subjects' questions
 * (/api/teacher/question-bank/), school admins every subject in the school
 * (/api/admin/school/question-bank/); both speak the same API.
 *
 * A question: { id, subject, subject_name, class_name, question_text,
 * question_type, marks, explanation, options: [{ option_text, is_correct }],
 * created_by_name, created_at, updated_at }. Exams pick bank questions by
 * sending `question_ids` when they are created or edited; each one is copied
 * into the exam.
 */
import { http } from "./baseClient";

const unwrap = (payload) =>
  payload && typeof payload === "object" && "data" in payload ? payload.data : payload;

export const PAGE_SIZE = 20;

/** One page of the list: { questions, count (over all pages), pagination }. */
const pageOf = (payload) => {
  const data = unwrap(payload);
  const questions = Array.isArray(data) ? data : data?.questions || data?.results || [];
  return {
    questions,
    count: data?.count ?? data?.pagination?.total ?? questions.length,
    pagination: data?.pagination || null,
  };
};

export function makeQuestionBankApi(prefix) {
  const one = (id) => `${prefix}${encodeURIComponent(id)}/`;
  return {
    /** params: subject_id, question_type, search, page, page_size (20 by
     * default, at most 100). Answers one page (see pageOf). */
    list: async (params = {}) => pageOf(await http.get(prefix, { auth: true, params })),
    get: async (id) => unwrap(await http.get(one(id), { auth: true })),
    create: async (question) => unwrap(await http.post(prefix, question, { auth: true })),
    update: async (id, changes) => unwrap(await http.patch(one(id), changes, { auth: true })),
    remove: (id) => http.del(one(id), { auth: true }),
    /**
     * Add every question in a .csv, .xlsx, .docx or .pdf file to a subject.
     * All are saved or none (field_errors.rows maps question number to its
     * problems). With dryRun nothing is saved: the parsed questions come back
     * for a preview. Answers { created, questions }.
     */
    upload: async (subjectId, file, { dryRun = false } = {}) => {
      const form = new FormData();
      form.append("subject", subjectId);
      form.append("file", file);
      if (dryRun) form.append("dry_run", "true");
      const data = unwrap(await http.post(`${prefix}upload/`, form, { auth: true }));
      return { created: data?.created ?? 0, questions: Array.isArray(data?.questions) ? data.questions : [] };
    },
    /** A blank file to fill in: csv, xlsx or docx. */
    template: (fileFormat = "csv") =>
      http.get(`${prefix}template/`, {
        auth: true,
        params: { file_format: fileFormat },
        responseType: "blob",
      }),
  };
}

export const teacherQuestionBankApi = makeQuestionBankApi("/api/teacher/question-bank/");
export const adminQuestionBankApi = makeQuestionBankApi("/api/admin/school/question-bank/");

export const questionBankApiFor = (role) => (role === "admin" ? adminQuestionBankApi : teacherQuestionBankApi);
