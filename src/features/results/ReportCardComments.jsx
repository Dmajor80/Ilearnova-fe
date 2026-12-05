import { useCallback, useEffect, useState } from "react";
import { Save } from "lucide-react";
import { resultsApi } from "@/api/resultsApi";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { apiErrorDetails, fmt } from "./resultsUtils";

export const COMMENT_MAX_LENGTH = 1000;

const FIELDS = [
  { role: "class_teacher", field: "class_teacher_comment", by: "class_teacher_name", label: "Class teacher's comment" },
  { role: "principal", field: "principal_comment", by: "principal_name", label: "Principal's comment" },
];

const draftsOf = (data) =>
  Object.fromEntries(
    (data?.students || []).map((s) => [
      s.student_id,
      { class_teacher_comment: s.class_teacher_comment || "", principal_comment: s.principal_comment || "" },
    ])
  );

/** "English (2 students), Maths (1 student)" */
const missingText = (missing = []) =>
  missing
    .map(({ subject_name, missing: n }) => `${subject_name} (${n} ${n === 1 ? "student" : "students"})`)
    .join(", ");

/**
 * The class teacher's and principal's comments on each student's report card
 * for one class and term. It sits under the result sheet and is only shown
 * to whoever may comment on the class (its class teacher, and school
 * admins/the principal), never to subject teachers. The class teacher writes
 * the class teacher's comment; a school admin writes the principal's.
 * Comments open once every subject's result for the term is uploaded; until
 * then it lists what is still missing. Students and parents see the comments
 * on the report card.
 *
 * `refreshKey` changes whenever the result sheet above reloads (scores saved,
 * uploaded or deleted; subject, session or term changed), which re-fetches
 * the comments and whether results are complete.
 */
export default function ReportCardComments({ classId, className, period, refreshKey = 0 }) {
  const [data, setData] = useState(null);
  const [drafts, setDrafts] = useState({});
  const [changed, setChanged] = useState(() => new Set());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null); // { type, text }

  const { session, term } = period;

  const load = useCallback(async () => {
    if (!classId) return;
    setBusy(true);
    try {
      const result = await resultsApi.reportComments(classId, { session, term });
      setData(result);
      setDrafts(draftsOf(result));
      setChanged(new Set());
    } catch (err) {
      setData(null);
      setMessage({ type: "error", text: apiErrorDetails(err).messages.join(" ") });
    } finally {
      setBusy(false);
    }
    // refreshKey: reload whenever the result sheet reloads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classId, session, term, refreshKey]);

  useEffect(() => {
    setMessage(null);
    load();
  }, [load]);

  const allowed = new Set(data?.can_comment_as || []);
  const open = data?.results_complete !== false;

  const edit = (studentId, field, value) => {
    setDrafts((current) => ({ ...current, [studentId]: { ...current[studentId], [field]: value } }));
    setChanged((current) => new Set(current).add(studentId));
  };

  const save = async () => {
    const rows = [...changed].map((studentId) => {
      const row = { student_id: String(studentId) };
      for (const { role, field } of FIELDS) {
        if (allowed.has(role)) row[field] = drafts[studentId]?.[field] ?? "";
      }
      return row;
    });
    if (!rows.length) return;
    setBusy(true);
    try {
      const result = await resultsApi.saveReportComments(classId, { session, term }, rows);
      setData(result);
      setDrafts(draftsOf(result));
      setChanged(new Set());
      setMessage({ type: "success", text: `Saved comments for ${rows.length} student(s).` });
    } catch (err) {
      setMessage({ type: "error", text: `Nothing was saved. ${apiErrorDetails(err).messages.join(" ")}` });
    } finally {
      setBusy(false);
    }
  };

  const roleText = allowed.has("principal")
    ? "You can write both comments."
    : allowed.has("class_teacher")
      ? "You are this class's teacher: write the class teacher's comment. The principal writes theirs."
      : "Only this class's teacher and the principal can write comments.";

  return (
    <section aria-label={`Report card comments for ${className}`} className="space-y-4 border-t pt-5">
      <header className="flex flex-col gap-1">
        <h3 className="text-lg font-bold text-gray-900">Report card comments · {className}</h3>
        <p className="text-sm text-gray-600">Students and parents see these on the report card once results are published.</p>
      </header>

      {data && open && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-gray-600">{roleText}</p>
          {allowed.size > 0 && (
            <button
              type="button"
              onClick={save}
              disabled={busy || !changed.size}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Save className="h-4 w-4" /> Save comments {changed.size ? `(${changed.size})` : ""}
            </button>
          )}
        </div>
      )}

      {message && (
        <p role={message.type === "error" ? "alert" : "status"} className={`rounded-lg p-3 text-sm ${message.type === "error" ? "bg-red-50 text-red-800" : "bg-green-50 text-green-800"}`}>
          {message.text}
        </p>
      )}

      {data ? (
        !open ? (
          <p role="note" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
            Comments open once every result for this term is uploaded.
            {data.missing?.length ? ` Still missing: ${missingText(data.missing)}.` : ""}
          </p>
        ) : data.students.length ? (
          <div className="overflow-x-auto rounded-lg border">
            <table className="min-w-full divide-y divide-gray-200 text-sm">
              <thead className="bg-gray-50">
                <tr>
                  <th scope="col" className="px-3 py-3 text-left font-semibold text-gray-700">Student</th>
                  <th scope="col" className="px-3 py-3 text-center font-semibold text-gray-700">Average</th>
                  {FIELDS.map(({ field, label }) => (
                    <th key={field} scope="col" className="px-3 py-3 text-left font-semibold text-gray-700">{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 bg-white">
                {data.students.map((s) => (
                  <tr key={s.student_id} className="align-top">
                    <th scope="row" className="whitespace-nowrap px-3 py-2 text-left font-medium text-gray-900">{s.student_name}</th>
                    <td className="whitespace-nowrap px-3 py-2 text-center">
                      {s.average == null ? (
                        <span className="text-gray-400">No scores</span>
                      ) : (
                        <>
                          {fmt(s.average)}% <span className="font-semibold">{s.average_grade}</span>
                        </>
                      )}
                    </td>
                    {FIELDS.map(({ role, field, by, label }) => (
                      <td key={field} className="min-w-[16rem] px-3 py-2">
                        <textarea
                          rows={2}
                          maxLength={COMMENT_MAX_LENGTH}
                          value={drafts[s.student_id]?.[field] ?? ""}
                          disabled={busy || !allowed.has(role)}
                          onChange={(e) => edit(s.student_id, field, e.target.value)}
                          aria-label={`${label} for ${s.student_name}`}
                          className="w-full rounded border px-2 py-1 disabled:bg-gray-50 disabled:text-gray-600"
                        />
                        {s[by] && s[field] && <span className="text-xs text-gray-500">by {s[by]}</span>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="py-8 text-center text-gray-500">No students in this class yet.</p>
        )
      ) : (
        busy && <TableSkeleton rows={5} columns={4} label="Loading comments" />
      )}
    </section>
  );
}
