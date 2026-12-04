import { useEffect, useState } from "react";
import { getTeacherSubjects } from "@/api/teacher";
import { schoolSubjectsApi } from "@/api/schoolAdminApi";
import { apiErrorDetails } from "@/lib/apiHelpers";
import { teacherSubjectLabel } from "@/hooks/teacher/teacherSubjects";

export const QUESTION_TYPES = [
  { id: "mcq", label: "Multiple choice (one answer)" },
  { id: "mcq_multi", label: "Multiple choice (several answers)" },
  { id: "true_false", label: "True / false" },
  { id: "short_answer", label: "Short answer" },
  { id: "fill_blank", label: "Fill in the blank" },
  { id: "essay", label: "Essay" },
];

export const typeLabel = (type) => QUESTION_TYPES.find((t) => t.id === type)?.label || type || "Question";

/** Types whose options are choices; one correct for mcq/true_false. */
export const CHOICE_TYPES = ["mcq", "mcq_multi", "true_false"];
export const SINGLE_ANSWER_TYPES = ["mcq", "true_false"];
/** Types whose options are the accepted written answers (all correct). */
export const TEXT_ANSWER_TYPES = ["short_answer", "fill_blank"];

export const subjectLabel = (subject) =>
  teacherSubjectLabel({ name: subject?.name, class_name: subject?.class_name ?? null });

/** "Mathematics — JSS1A" for a question, from its own subject fields. */
export const questionSubjectLabel = (question) =>
  question?.subject_name
    ? teacherSubjectLabel({ name: question.subject_name, class_name: question.class_name ?? null })
    : "";

export const marksLabel = (marks) => {
  const value = Number(marks ?? 0);
  return `${value} mark${value === 1 ? "" : "s"}`;
};

export const totalMarks = (questions) =>
  questions.reduce((sum, question) => sum + (Number(question?.marks) || 0), 0);

export const errorText = (error) => apiErrorDetails(error?.context?.originalError ?? error).messages.join(" ");

const listOf = (payload) => {
  const data = payload?.data ?? payload;
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.subjects)) return data.subjects;
  if (Array.isArray(data?.results)) return data.results;
  return [];
};

/** Subjects the user may keep questions for: the teacher's own, or all of the school's. */
export function useBankSubjects(role) {
  const [state, setState] = useState({ subjects: [], loading: true, error: "" });
  useEffect(() => {
    let active = true;
    const load = role === "admin" ? schoolSubjectsApi.list({ page_size: 100 }) : getTeacherSubjects();
    load
      .then((payload) => active && setState({ subjects: listOf(payload), loading: false, error: "" }))
      .catch((err) => active && setState({ subjects: [], loading: false, error: errorText(err) }));
    return () => {
      active = false;
    };
  }, [role]);
  return state;
}
