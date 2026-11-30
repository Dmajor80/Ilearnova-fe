import { http } from "@/api/baseClient";
import { downloadJobFile, runJob } from "@/lib/jobs/jobs";

/**
 * Upload organization logo
 * @param {File} logoFile - The logo image file
 * @param {string} organizationId - The organization ID
 * @returns {Promise} API response
 */
export const uploadOrganizationLogo = async (logoFile, organizationId) => {
  const formData = new FormData();
  formData.append('logo', logoFile);
  formData.append('organization_id', organizationId);

  const response = await http.post('/api/organizations/upload-logo/', formData, {
    auth: true,
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });

  return response;
};

/**
 * Update organization details
 * @param {string} organizationId - The organization ID
 * @param {Object} organizationData - The organization data to update
 * @returns {Promise} API response
 */
export const updateOrganization = async (organizationId, organizationData) => {
  const response = await http.put(`/api/organizations/${organizationId}/`, organizationData, {
    auth: true,
  });

  return response;
};

/**
 * Get organization details
 * @param {string} organizationId - The organization ID
 * @returns {Promise} API response
 */
export const getOrganization = async (organizationId) => {
  const response = await http.get(`/api/organizations/${organizationId}/`, {
    auth: true,
  });

  return response;
};

/**
 * Upload user profile picture
 * @param {File} profileFile - The profile image file
 * @returns {Promise} API response
 */
export const uploadUserProfilePicture = async (profileFile) => {
  const formData = new FormData();
  formData.append('profile_picture', profileFile);

  const response = await http.post('/api/users/upload-profile-picture/', formData, {
    auth: true,
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });

  return response;
};

/**
 * Update user profile
 * @param {Object} profileData - The user profile data to update
 * @returns {Promise} API response
 */
export const updateUserProfile = async (profileData) => {
  const response = await http.put('/api/users/profile/', profileData, {
    auth: true,
  });

  return response;
};

/**
 * Get current user profile
 * @returns {Promise} API response
 */
export const getUserProfile = async () => {
  const response = await http.get('/api/users/profile/', {
    auth: true,
  });

  return response;
};

/**
 * School dashboard specific API calls
 */

/**
 * Get school dashboard metrics
 * @returns {Promise} API response
 */
export const getSchoolDashboardMetrics = async () => {
  const response = await http.get('/api/admin/school/dashboard/metrics/', {
    auth: true,
  });

  return response;
};

/**
 * Get school performance data
 * @param {Object} params - Query parameters (period, metric)
 * @returns {Promise} API response
 */
export const getSchoolPerformanceData = async (params = {}) => {
  const response = await http.get('/api/admin/school/dashboard/performance/', {
    auth: true,
    params,
  });

  return response;
};

/**
 * Get school teachers data
 * @param {Object} params - Query parameters (limit, include_performance, etc.)
 * @returns {Promise} API response
 */
export const getSchoolTeachers = async (params = {}) => {
  const response = await http.get('/api/admin/school/teachers/', {
    auth: true,
    params,
  });

  return response;
};

/**
 * Get unpaid tuition data
 * @param {Object} params - Query parameters (limit, overdue_only, etc.)
 * @returns {Promise} API response
 */
export const getUnpaidTuition = async (params = {}) => {
  const response = await http.get('/api/admin/school/students/unpaid_tuition/', {
    auth: true,
    params,
  });

  return response;
};

/**
 * Get recent school activities
 * @param {Object} params - Query parameters (limit, type, etc.)
 * @returns {Promise} API response
 */
export const getSchoolActivities = async (params = {}) => {
  const response = await http.get('/api/admin/school/dashboard/activities/', {
    auth: true,
    params,
  });

  return response;
};

/**
 * Get school students data
 * @param {Object} params - Query parameters (limit, search, grade, status, etc.)
 * @returns {Promise} API response
 */
export const getSchoolStudents = async (params = {}) => {
  const response = await http.get('/api/admin/school/students/', {
    auth: true,
    params,
  });

  return response;
};

/**
 * Get individual student details
 * @param {string} studentId - The student ID
 * @returns {Promise} API response
 */
export const getStudentDetails = async (studentId) => {
  const response = await http.get(`/api/admin/school/students/${studentId}/`, {
    auth: true,
  });

  return response;
};

/**
 * Create new student
 * @param {Object} studentData - The student data to create
 * @returns {Promise} API response
 */
export const createStudent = async (studentData) => {
  const response = await http.post('/api/admin/school/students/', studentData, {
    auth: true,
  });

  return response;
};

/**
 * Update student details
 * @param {string} studentId - The student ID
 * @param {Object} studentData - The student data to update
 * @returns {Promise} API response
 */
export const updateStudent = async (studentId, studentData) => {
  const response = await http.put(`/api/admin/school/students/${studentId}/`, studentData, {
    auth: true,
  });

  return response;
};

/**
 * Delete student
 * @param {string} studentId - The student ID
 * @returns {Promise} API response
 */
export const deleteStudent = async (studentId) => {
  const response = await http.del(`/api/admin/school/students/${studentId}/`, {
    auth: true,
  });

  return response;
};

/**
 * Get available grades/classes
 * @param {Object} params - Query parameters (active_only, etc.)
 * @returns {Promise} API response
 * @note Organization ID is automatically injected via X-Org-Id header by the org_gate system
 */
export const getSchoolGrades = async (params = {}) => {
  const response = await http.get('/api/classes/', {
    auth: true,
    params,
  });

  return response;
};

/**
 * School exams (org admin, scoped server-side to the admin's school).
 * List envelope: { success, data: { exams: [...], pagination: { page, limit, total, pages, has_next, has_prev } } }
 * @param {Object} params - page, page_size, status (draft|published|archived), class_id, subject_id, search, ordering
 */
export const getSchoolExams = (params = {}) =>
  http.get('/api/admin/school/exams/', { auth: true, params });

export const getSchoolExam = (examId) =>
  http.get(`/api/admin/school/exams/${examId}/`, { auth: true });

export const createSchoolExam = (examData) =>
  http.post('/api/admin/school/exams/', examData, { auth: true });

// The backend exam viewset disallows PUT; PATCH is the update method.
export const updateSchoolExam = (examId, examData) =>
  http.patch(`/api/admin/school/exams/${examId}/`, examData, { auth: true });

// Hard-deletes drafts; archives exams that already have attempts.
export const deleteSchoolExam = (examId) =>
  http.del(`/api/admin/school/exams/${examId}/`, { auth: true });

/** Attempt summaries: [{ id, student_name, status, started_at, submitted_at, score, percentage, is_passed, ... }] */
export const getSchoolExamResults = (examId) =>
  http.get(`/api/admin/school/exams/${examId}/results/`, { auth: true });

/** Organization-admin subject list. */
export const getAdminSubjects = () =>
  http.get('/api/admin/school/subjects/', { auth: true });

/**
 * API endpoints being used by the school admin dashboard:
 * 
 * Organization Management:
 * - POST /api/organizations/upload-logo/ - Upload organization logo
 * - PUT /api/organizations/{id}/ - Update organization details
 * - GET /api/organizations/{id}/ - Get organization details
 * 
 * User Profile Management:
 * - POST /api/users/upload-profile-picture/ - Upload user profile picture
 * - PUT /api/users/profile/ - Update user profile
 * - GET /api/users/profile/ - Get current user profile
 * 
 * School Dashboard Data:
 * - GET /api/admin/school/dashboard/metrics/ - School overview metrics
 * - GET /api/admin/school/dashboard/performance/ - Performance analytics
 * - GET /api/admin/school/teachers/ - Teachers data
 * - GET /api/admin/school/students/ - Students data
 * - GET /api/admin/school/students/{id}/ - Individual student details
 * - POST /api/admin/school/students/ - Create new student
 * - PUT /api/admin/school/students/{id}/ - Update student details
 * - DELETE /api/admin/school/students/{id}/ - Delete student
 * - GET /api/classes/ - Available grades/classes (org ID via X-Org-Id header)
 * - GET /api/admin/school/students/unpaid_tuition/ - Unpaid tuition data
 * - GET /api/admin/school/dashboard/activities/ - Recent activities
 * - GET/POST /api/admin/school/exams/ - School exams list / create
 * - GET/PATCH/DELETE /api/admin/school/exams/{id}/ - Exam detail / update / delete (archives if attempted)
 * - GET /api/admin/school/exams/{id}/results/ - Exam attempt summaries
 *
 * Expected API Response Structures:
 * 
 * Organization Data:
 * {
 *   "id": "0a74830d-54ce-49c6-9a22-2ae8ca9f7dae",
 *   "name": "Bytes Analytics",
 *   "code": "CREA80KI",
 *   "logo": "https://cdn.example.com/logos/org_logo.png",
 *   "address": "Lagos",
 *   "phone_number": "081234566",
 *   "email": "super.user@yopmail.com",
 *   "website": null
 * }
 * 
 * User Profile Data:
 * {
 *   "id": "1df9e9c8-98ee-441e-98ed-7a5d58d76958",
 *   "email": "super.user@yopmail.com",
 *   "first_name": "super",
 *   "last_name": "user",
 *   "profile_picture": "https://cdn.example.com/profiles/user_avatar.jpg",
 *   "organizations": [
 *     {
 *       "organization": { ... },
 *       "roles": [...]
 *     }
 *   ]
 * }
 */

/* Announcements a school admin posts to everyone at the school (students,
 * parents and teachers read them on their own Announcements pages). */
const ANNOUNCEMENTS = "/api/admin/school/announcements/";
const unwrapList = (payload) => {
  const body = payload && typeof payload === "object" && "data" in payload ? payload.data : payload;
  return Array.isArray(body) ? body : body?.results || [];
};
const unwrapOne = (payload) =>
  payload && typeof payload === "object" && "data" in payload && !("id" in payload) ? payload.data : payload;

export const schoolAnnouncementsApi = {
  list: async () => unwrapList(await http.get(ANNOUNCEMENTS, { auth: true })),
  create: async (body) => unwrapOne(await http.post(ANNOUNCEMENTS, body, { auth: true })),
  remove: (id) => http.del(`${ANNOUNCEMENTS}${encodeURIComponent(id)}/`, { auth: true }),
};

/* Subjects in the admin's school. A subject may have no class (classname
 * null): its students are then enrolled one by one. Students are identified
 * by user id, the `id` from /api/admin/school/students/. Enrolment calls
 * answer { subject_id, classless, count, students: [{ id, student_role_id,
 * name, username, email, admission_number }] }. */
const SUBJECTS = "/api/admin/school/subjects/";
const body = (payload) => payload?.data ?? payload;

export const schoolSubjectsApi = {
  list: async (params = {}) => body(await http.get(SUBJECTS, { auth: true, params })),
  create: async (subject) => body(await http.post(SUBJECTS, subject, { auth: true })),
  /** Create several at once; all are created, or none (field_errors.rows says why). */
  createMany: async (subjects) => body(await http.post(`${SUBJECTS}bulk/`, { subjects }, { auth: true })),
  update: async (id, subject) =>
    body(await http.patch(`${SUBJECTS}${encodeURIComponent(id)}/`, subject, { auth: true })),
  students: async (id) =>
    body(await http.get(`${SUBJECTS}${encodeURIComponent(id)}/students/`, { auth: true })),
  enroll: async (id, studentIds) =>
    body(await http.post(`${SUBJECTS}${encodeURIComponent(id)}/students/`, { student_ids: studentIds }, { auth: true })),
  unenroll: async (id, studentId) =>
    body(await http.del(`${SUBJECTS}${encodeURIComponent(id)}/students/${encodeURIComponent(studentId)}/`, { auth: true })),
};

// Extra permissions one teacher has for their own classes and subjects:
// { permissions: [codes], available: [{ code, label, description }] }.
export const teacherPermissionsApi = {
  get: async (teacherId) =>
    body(await http.get(`/api/admin/school/teachers/${encodeURIComponent(teacherId)}/permissions/`, { auth: true })),
  set: async (teacherId, permissions) =>
    body(
      await http.put(
        `/api/admin/school/teachers/${encodeURIComponent(teacherId)}/permissions/`,
        { permissions },
        { auth: true }
      )
    ),
};

/* Weekly timetable slots. A slot is for a class (optionally one of its
 * subjects) or for a subject without a class, then `class_obj` is null. A
 * classless subject's slot is refused (field_errors.start_time) when it clashes
 * with its teacher's or its enrolled students' other slots. */
const TIMETABLE = "/api/admin/school/timetable/";

export const schoolTimetableApi = {
  list: async (params = {}) => body(await http.get(TIMETABLE, { auth: true, params })),
  create: async (slot) => body(await http.post(TIMETABLE, slot, { auth: true })),
  update: async (id, slot) =>
    body(await http.patch(`${TIMETABLE}${encodeURIComponent(id)}/`, slot, { auth: true })),
  remove: (id) => http.del(`${TIMETABLE}${encodeURIComponent(id)}/`, { auth: true }),
};

/* Course materials of the whole school (documents only, as for teachers).
 * Upload with FormData: title, description, content_type "file",
 * is_published, file, and `subject` and/or `class_obj`. The admin may edit
 * or delete any material, whoever uploaded it. */
const MATERIALS = "/api/admin/school/materials/";

export const schoolMaterialsApi = {
  list: async (params = {}) => body(await http.get(MATERIALS, { auth: true, params })),
  upload: async (formData) => body(await http.post(MATERIALS, formData, { auth: true })),
  update: async (id, changes) =>
    body(await http.patch(`${MATERIALS}${encodeURIComponent(id)}/`, changes, { auth: true })),
  remove: (id) => http.del(`${MATERIALS}${encodeURIComponent(id)}/`, { auth: true }),
};

/** What a school admin can export (CSV). */
export const SCHOOL_EXPORTS = [
  { type: "students", label: "Students" },
  { type: "teachers", label: "Teachers" },
  { type: "financial", label: "Fee records" },
];

/**
 * Export the school's `type` data ("students", "teachers", "financial") as
 * CSV. The server builds it in the background; this waits (`onProgress(job)`
 * hears how far it got), then saves the file. Resolves with the job.
 */
export const exportSchoolData = async (type, { onProgress } = {}) => {
  const job = await runJob(
    http.post(`/api/admin/school/export/${encodeURIComponent(type)}/`, {}, { auth: true }),
    { onProgress }
  );
  await downloadJobFile(job);
  return job;
};
