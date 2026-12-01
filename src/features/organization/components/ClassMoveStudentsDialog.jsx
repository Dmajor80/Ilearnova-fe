import { useEffect, useId, useState } from "react";
import { http } from "@/api/baseClient";
import { fieldErrorsOf } from "@/lib/apiHelpers";

const classesOf = (payload) => {
  const data = payload?.data ?? payload;
  if (Array.isArray(data?.classes)) return data.classes;
  if (Array.isArray(data?.results)) return data.results;
  return Array.isArray(data) ? data : [];
};

/**
 * Move every student in a class to another class, e.g. the 30 pupils put in
 * "JSS1 A" by mistake go to "JSS1A". Their results and records go with them.
 * `onMove(toClassId)` returns a promise; when it rejects the reason shows here.
 */
export default function ClassMoveStudentsDialog({ schoolClass, onMove, onClose }) {
  const baseId = useId();
  const titleId = `${baseId}-title`;
  const [classes, setClasses] = useState(null);
  const [target, setTarget] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    http
      .get("/api/admin/school/classes/", { auth: true, params: { page_size: 100, ordering: "name" } })
      .then((payload) => active && setClasses(classesOf(payload).filter((c) => c.id !== schoolClass.id)))
      .catch(() => {
        if (!active) return;
        setClasses([]);
        setError("Could not load the school's classes. Please try again.");
      });
    return () => {
      active = false;
    };
  }, [schoolClass.id]);

  const count = Number(schoolClass.student_count) || 0;
  const who = count === 1 ? "1 student" : count ? `all ${count} students` : "all students";

  const submit = async (event) => {
    event.preventDefault();
    if (!target) {
      setError("Choose the class to move them to.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await onMove(target);
    } catch (err) {
      const errors = fieldErrorsOf(err?.context?.originalError ?? err);
      setError(errors.to_class || errors._general || Object.values(errors)[0]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div role="dialog" aria-modal="true" aria-labelledby={titleId} className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl">
        <h3 id={titleId} className="mb-3 text-xl font-semibold text-gray-800">Move students out of {schoolClass.name}</h3>
        <form onSubmit={submit} noValidate className="space-y-4">
          <p className="text-gray-700">
            Move {who} in {schoolClass.name} to another class. Their results and records go with them.
          </p>
          <div>
            <label htmlFor={`${baseId}-target`} className="mb-1 block text-sm font-medium text-gray-700">Move them to</label>
            <select
              id={`${baseId}-target`}
              value={target}
              onChange={(event) => setTarget(event.target.value)}
              disabled={!classes}
              aria-invalid={error ? "true" : undefined}
              className={`min-h-[44px] w-full rounded-lg border p-2.5 ${error ? "border-red-500" : "border-gray-300"}`}
            >
              <option value="">{classes ? "Choose a class" : "Loading classes…"}</option>
              {(classes || []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}{c.is_active === false ? " (inactive)" : ""}
                </option>
              ))}
            </select>
            {classes && !classes.length && !error && (
              <p className="mt-1 text-sm text-gray-600">There is no other class yet. Add one first.</p>
            )}
          </div>
          {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={onClose} className="min-h-[44px] rounded-lg bg-gray-200 px-4 text-gray-700 hover:bg-gray-300">Cancel</button>
            <button type="submit" disabled={busy || !classes?.length} className="min-h-[44px] rounded-lg bg-indigo-600 px-4 text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50">
              {busy ? "Moving..." : "Move students"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
