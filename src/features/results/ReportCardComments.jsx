import { useCallback, useEffect, useState } from "react";
import { ChevronDown, ChevronUp, Save } from "lucide-react";
import { resultsApi } from "@/api/resultsApi";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { apiErrorDetails, fmt } from "./resultsUtils";

export const COMMENT_MAX_LENGTH = 1000;
export const PROMOTED_TO_MAX_LENGTH = 120;

const FIELDS = [
  { role: "class_teacher", field: "class_teacher_comment", by: "class_teacher_name", label: "Class teacher's comment" },
  { role: "principal", field: "principal_comment", by: "principal_name", label: "Principal's comment" },
];

const draftsOf = (data) =>
  Object.fromEntries(
    (data?.students || []).map((s) => [
      s.student_id,
      {
        class_teacher_comment: s.class_teacher_comment || "",
        principal_comment: s.principal_comment || "",
        promoted_to: s.promoted_to || "",
      },
    ])
  );

/** "English (2 students), Maths (1 student)" */
const missingText = (missing = []) =>
  missing
    .map(({ subject_name, missing: n }) => `${subject_name} (${n} ${n === 1 ? "student" : "students"})`)
    .join(", ");

/**
 * The class teacher's and principal's comments on each student's report card
 * for one class and term, each row showing the student's results to comment
 * on; the per-student table stays folded until "View per student" is
 * clicked. A comment can also be applied to the whole class at once (optionally
 * skipping students who already have one), then edited per student. It sits under the result sheet and is only shown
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
export default function ReportCardComments({ classId, className, period, refreshKey = 0, defaultExpanded = false }) {
  const [data, setData] = useState(null);
  const [drafts, setDrafts] = useState({});
  // Tracks which exact fields changed per student: { [studentId]: { [field]: true } }
  const [changedFields, setChangedFields] = useState({});
  const [attribution, setAttribution] = useState("self");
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
      setChangedFields({});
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
  const canChooseAttribution =
    allowed.has("principal") && allowed.has("class_teacher") && Boolean(data?.class_teacher_name);

  // One comment / promotion for every student: fills the boxes below, saved with "Save comments".
  const [classWide, setClassWide] = useState({
    class_teacher_comment: "",
    principal_comment: "",
    promoted_to: "",
  });
  const [keepWritten, setKeepWritten] = useState(false);
  // The per-student comments are folded away until asked for (unless defaultExpanded is true).
  const [perStudent, setPerStudent] = useState(defaultExpanded);

  const markChanged = (studentIds, field) => {
    setChangedFields((current) => {
      const next = { ...current };
      for (const id of studentIds) {
        next[id] = { ...(next[id] || {}), [field]: true };
      }
      return next;
    });
  };

  const applyToClass = (field) => {
    const text = (classWide[field] || "").trim();
    if (!text || !data) return;
    const targets = data.students.filter((s) => !keepWritten || !(drafts[s.student_id]?.[field] || "").trim());
    setDrafts((current) => {
      const next = { ...current };
      for (const s of targets) next[s.student_id] = { ...next[s.student_id], [field]: text };
      return next;
    });
    if (targets.length) markChanged(targets.map((s) => s.student_id), field);
    setMessage({
      type: "success",
      text: targets.length
        ? `Added to ${targets.length} student(s). Check them under "View per student", then save the comments.`
        : field === "promoted_to"
          ? "Every student already has a promotion entry."
          : "Every student already has a comment.",
    });
  };

  const edit = (studentId, field, value) => {
    setDrafts((current) => ({ ...current, [studentId]: { ...current[studentId], [field]: value } }));
    markChanged([studentId], field);
  };

  const changedCount = Object.keys(changedFields).length;

  const save = async () => {
    const rows = Object.entries(changedFields)
      .map(([studentId, fields]) => {
        const row = { student_id: String(studentId) };
        for (const { role, field } of FIELDS) {
          if (fields[field] && allowed.has(role)) {
            row[field] = drafts[studentId]?.[field] ?? "";
            if (field === "class_teacher_comment" && canChooseAttribution) {
              row.class_teacher_attribution = attribution;
            }
          }
        }
        if (fields.promoted_to && allowed.size > 0) {
          row.promoted_to = drafts[studentId]?.promoted_to ?? "";
        }
        return Object.keys(row).length > 1 ? row : null;
      })
      .filter(Boolean);
    if (!rows.length) return;
    setBusy(true);
    try {
      const result = await resultsApi.saveReportComments(classId, { session, term }, rows);
      setData(result);
      setDrafts(draftsOf(result));
      setChangedFields({});
      setMessage({ type: "success", text: `Saved comments for ${rows.length} student(s).` });
    } catch (err) {
      setMessage({ type: "error", text: `Nothing was saved. ${apiErrorDetails(err).messages.join(" ")}` });
    } finally {
      setBusy(false);
    }
  };

  // Students with at least one comment, counting unsaved edits.
  const withComment = (data?.students || []).filter((st) =>
    FIELDS.some(({ field }) => (drafts[st.student_id]?.[field] || "").trim())
  ).length;

  const roleText = allowed.has("principal")
    ? "You can write both comments. Each comment keeps its own slot and author name."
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
              disabled={busy || !changedCount}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Save className="h-4 w-4" /> Save comments {changedCount ? `(${changedCount})` : ""}
            </button>
          )}
        </div>
      )}

      {data && open && canChooseAttribution && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-blue-100 bg-blue-50/60 px-3 py-2 text-sm text-gray-800">
          <span className="font-medium">When you write in the class teacher&apos;s comment, show name as:</span>
          <label className="inline-flex items-center gap-1.5">
            <input
              type="radio"
              name={`ct-attribution-${classId}`}
              value="self"
              checked={attribution === "self"}
              onChange={() => setAttribution("self")}
              disabled={busy}
            />
            My name (Principal)
          </label>
          <label className="inline-flex items-center gap-1.5">
            <input
              type="radio"
              name={`ct-attribution-${classId}`}
              value="class_teacher"
              checked={attribution === "class_teacher"}
              onChange={() => setAttribution("class_teacher")}
              disabled={busy}
            />
            Class teacher ({data.class_teacher_name})
          </label>
        </div>
      )}

      {message && (
        <p role={message.type === "error" ? "alert" : "status"} className={`rounded-lg p-3 text-sm ${message.type === "error" ? "bg-red-50 text-red-800" : "bg-green-50 text-green-800"}`}>
          {message.text}
        </p>
      )}

      {data && open && data.students.length > 0 && allowed.size > 0 && (
        <fieldset className="space-y-3 rounded-lg border bg-slate-50 p-3">
          <legend className="px-1 text-sm font-semibold text-gray-800">Same comment for the whole class</legend>
          <div className="grid gap-3 md:grid-cols-2">
            {FIELDS.filter(({ role }) => allowed.has(role)).map(({ field, label }) => (
              <div key={field} className="space-y-2">
                <label className="block text-sm font-medium text-gray-700">
                  {label} for every student
                  <textarea
                    rows={2}
                    maxLength={COMMENT_MAX_LENGTH}
                    value={classWide[field]}
                    disabled={busy}
                    onChange={(e) => setClassWide((current) => ({ ...current, [field]: e.target.value }))}
                    className="mt-1 w-full rounded border bg-white px-2 py-1 font-normal"
                  />
                </label>
                <button
                  type="button"
                  disabled={busy || !classWide[field].trim()}
                  onClick={() => applyToClass(field)}
                  className="rounded-lg border bg-white px-3 py-1.5 text-sm font-medium hover:bg-gray-50 disabled:opacity-50"
                >
                  Apply {label.toLowerCase()} to {keepWritten ? "students without one" : `all ${data.students.length} students`}
                </button>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-end gap-2 border-t border-slate-200 pt-3">
            <label className="min-w-[14rem] flex-1 text-sm font-medium text-gray-700">
              Promoted to (for every student)
              <input
                type="text"
                maxLength={PROMOTED_TO_MAX_LENGTH}
                placeholder="e.g. JSS 2A"
                value={classWide.promoted_to}
                disabled={busy}
                onChange={(e) => setClassWide((current) => ({ ...current, promoted_to: e.target.value }))}
                className="mt-1 w-full rounded border bg-white px-2 py-1.5 font-normal"
              />
            </label>
            <button
              type="button"
              disabled={busy || !classWide.promoted_to.trim()}
              onClick={() => applyToClass("promoted_to")}
              className="rounded-lg border bg-white px-3 py-1.5 text-sm font-medium hover:bg-gray-50 disabled:opacity-50"
            >
              Apply promotion to {keepWritten ? "students without one" : `all ${data.students.length} students`}
            </button>
          </div>
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input type="checkbox" checked={keepWritten} onChange={(e) => setKeepWritten(e.target.checked)} />
            Leave students who already have a comment as they are
          </label>
        </fieldset>
      )}

      {data ? (
        !open ? (
          <p role="note" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
            Comments open once every result for this term is uploaded.
            {data.missing?.length ? ` Still missing: ${missingText(data.missing)}.` : ""}
          </p>
        ) : data.students.length ? (
          <div className="space-y-3">
            <button
              type="button"
              aria-expanded={perStudent}
              aria-controls="per-student-comments"
              onClick={() => setPerStudent((v) => !v)}
              className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50"
            >
              {perStudent ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              {perStudent ? "Hide per student" : "View per student"}
              <span className="font-normal text-gray-500">
                ({data.students.length} student{data.students.length === 1 ? "" : "s"}, {withComment} with a comment)
              </span>
            </button>
            {perStudent && (
              <div id="per-student-comments" className="overflow-x-auto rounded-lg border">
                <table className="min-w-full divide-y divide-gray-200 text-sm">
                  <thead className="bg-gray-50">
                    <tr>
                      <th scope="col" className="px-3 py-3 text-left font-semibold text-gray-700">Student</th>
                      <th scope="col" className="px-3 py-3 text-center font-semibold text-gray-700">Average</th>
                      {FIELDS.map(({ field, label }) => (
                        <th key={field} scope="col" className="px-3 py-3 text-left font-semibold text-gray-700">{label}</th>
                      ))}
                      <th scope="col" className="px-3 py-3 text-left font-semibold text-gray-700">Promoted to</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 bg-white">
                    {data.students.map((s) => (
                      <tr key={s.student_id} className="align-top">
                        <th scope="row" className="px-3 py-2 text-left font-medium text-gray-900">
                          <span className="whitespace-nowrap">{s.student_name}</span>
                          {s.results?.length > 0 && (
                            <ul aria-label={`${s.student_name}'s results`} className="mt-1 space-y-0.5 text-xs font-normal text-gray-600">
                              {s.results.map((r) => (
                                <li key={r.subject_id} className="whitespace-nowrap">
                                  {r.subject_name}: {fmt(r.percentage)}% <span className="font-semibold">{r.grade}</span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </th>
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
                        <td className="min-w-[10rem] px-3 py-2">
                          <input
                            type="text"
                            maxLength={PROMOTED_TO_MAX_LENGTH}
                            placeholder="e.g. JSS 2A"
                            value={drafts[s.student_id]?.promoted_to ?? ""}
                            disabled={busy || !allowed.size}
                            onChange={(e) => edit(s.student_id, "promoted_to", e.target.value)}
                            aria-label={`Promoted to for ${s.student_name}`}
                            className="w-full rounded border px-2 py-1 disabled:bg-gray-50 disabled:text-gray-600"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : (
          <p className="py-8 text-center text-gray-500">No students in this class yet.</p>
        )
      ) : (
        busy && <TableSkeleton rows={5} columns={5} label="Loading comments" />
      )}
    </section>
  );
}
