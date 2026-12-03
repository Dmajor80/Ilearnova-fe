import { useCallback, useEffect, useState } from "react";
import { Save } from "lucide-react";
import { resultsApi } from "@/api/resultsApi";
import { FormSkeleton, TableSkeleton } from "@/components/ui/Skeleton";
import { TERMS, apiErrorDetails, currentSession, fmt, sessionOptions } from "./resultsUtils";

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

/**
 * The class teacher and the principal comment on each student's report card
 * for a term. The class teacher (or a school admin) writes the class
 * teacher's comment; a school admin writes the principal's. Others who can
 * see the class read them. Students and parents see them on the report card.
 */
export default function ReportCardComments() {
  const [classes, setClasses] = useState([]);
  const [classId, setClassId] = useState("");
  const [period, setPeriod] = useState({ session: currentSession(), term: "first" });
  const [data, setData] = useState(null);
  const [drafts, setDrafts] = useState({});
  const [changed, setChanged] = useState(() => new Set());
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null); // { type, text }

  useEffect(() => {
    let active = true;
    resultsApi
      .myClasses()
      .then((list) => {
        if (!active) return;
        setClasses(list || []);
        if (list?.length) setClassId(String(list[0].id));
      })
      .catch((err) => active && setMessage({ type: "error", text: apiErrorDetails(err).messages.join(" ") }))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  const load = useCallback(async () => {
    if (!classId) return;
    setBusy(true);
    try {
      const result = await resultsApi.reportComments(classId, period);
      setData(result);
      setDrafts(draftsOf(result));
      setChanged(new Set());
    } catch (err) {
      setData(null);
      setMessage({ type: "error", text: apiErrorDetails(err).messages.join(" ") });
    } finally {
      setBusy(false);
    }
  }, [classId, period]);

  useEffect(() => {
    setMessage(null);
    load();
  }, [load]);

  const allowed = new Set(data?.can_comment_as || []);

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
      const result = await resultsApi.saveReportComments(classId, period, rows);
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

  if (loading) {
    return (
      <section className="space-y-5 rounded-xl bg-white p-4 shadow-sm md:p-6">
        <FormSkeleton fields={3} label="Loading classes" />
      </section>
    );
  }
  if (!classes.length) {
    return (
      <section className="mx-auto max-w-2xl rounded-xl bg-white p-6 text-center shadow-sm">
        <h2 className="text-xl font-bold text-gray-900">Report card comments</h2>
        <p className="mt-2 text-gray-600">You have no classes yet. Class teachers comment on their own class's report cards.</p>
      </section>
    );
  }

  const roleText = allowed.has("principal")
    ? "You can write both comments."
    : allowed.has("class_teacher")
      ? "You are this class's teacher: write the class teacher's comment. The principal writes theirs."
      : "Only this class's teacher and the principal can write comments.";

  return (
    <section className="space-y-5 rounded-xl bg-white p-4 shadow-sm md:p-6">
      <header className="flex flex-col gap-1 border-b pb-4">
        <h2 className="text-xl font-bold text-gray-900 sm:text-2xl">Report card comments</h2>
        <p className="text-sm text-gray-600">Students and parents see these on the report card once results are published.</p>
      </header>

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="text-sm font-medium text-gray-700">
          Class
          <select value={classId} onChange={(e) => setClassId(e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2">
            {classes.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium text-gray-700">
          Session
          <select value={period.session} onChange={(e) => setPeriod((p) => ({ ...p, session: e.target.value }))} className="mt-1 w-full rounded-lg border px-3 py-2">
            {sessionOptions().map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium text-gray-700">
          Term
          <select value={period.term} onChange={(e) => setPeriod((p) => ({ ...p, term: e.target.value }))} className="mt-1 w-full rounded-lg border px-3 py-2">
            {TERMS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-gray-600">{data ? roleText : ""}</p>
        {allowed.size > 0 && (
          <button
            type="button"
            onClick={save}
            disabled={busy || !changed.size}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            <Save className="h-4 w-4" /> Save {changed.size ? `(${changed.size})` : ""}
          </button>
        )}
      </div>

      {message && (
        <p role={message.type === "error" ? "alert" : "status"} className={`rounded-lg p-3 text-sm ${message.type === "error" ? "bg-red-50 text-red-800" : "bg-green-50 text-green-800"}`}>
          {message.text}
        </p>
      )}

      {data ? (
        data.students.length ? (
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
