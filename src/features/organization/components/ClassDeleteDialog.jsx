import { useEffect, useId, useState } from "react";
import { serverReasonOf } from "@/lib/apiHelpers";

const listOf = (counts = {}) =>
  Object.entries(counts).map(([label, n]) => `${n} ${n === 1 ? label.replace(/ies$/, "y").replace(/(ss|ch|sh|x)es$/, "$1").replace(/s$/, "") : label}`);

/**
 * Delete a class added by mistake. First asks the server what deleting it
 * would do: an unused class is deleted with its subjects and timetable slots
 * (after a confirm that names them); a class with students or recorded work
 * can't be, and the dialog says why and offers to mark it inactive instead,
 * or (when students are the reason) to move them to another class first.
 */
export default function ClassDeleteDialog({ schoolClass, onCheck, onDelete, onDeactivate, onMoveStudents, onClose }) {
  const titleId = `${useId()}-title`;
  const [check, setCheck] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    onCheck(schoolClass.id)
      .then((result) => active && setCheck(result))
      .catch((err) => active && setError(serverReasonOf(err) || "Could not check this class. Please try again."));
    return () => {
      active = false;
    };
  }, [onCheck, schoolClass.id]);

  const run = async (action) => {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (err) {
      const status = err?.status ?? err?.context?.originalError?.status;
      // Someone added students or work since the check: show the new reason.
      if (status === 409) setCheck({ can_delete: false, reason: serverReasonOf(err) });
      else setError(serverReasonOf(err) || "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const extras = listOf(check?.related);
  const canDeactivate = check && !check.can_delete && schoolClass.is_active !== false;
  const hasStudents = Boolean(check && !check.can_delete && check.blockers?.students);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div role="alertdialog" aria-modal="true" aria-labelledby={titleId} className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl">
        <h3 id={titleId} className="mb-3 text-xl font-semibold text-gray-800">Delete {schoolClass.name}?</h3>
        {!check && !error && <p role="status" className="text-gray-600">Checking whether {schoolClass.name} is in use…</p>}
        {check?.can_delete && (
          <p className="text-gray-700">
            {extras.length
              ? `This also removes its ${extras.join(" and ")}. This can't be undone.`
              : "It has no students, subjects or records. This can't be undone."}
          </p>
        )}
        {check && !check.can_delete && (
          <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{check.reason}</p>
        )}
        {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button type="button" onClick={onClose} className="min-h-[44px] rounded-lg bg-gray-200 px-4 text-gray-700 hover:bg-gray-300">
            {check?.can_delete ? "Cancel" : "Close"}
          </button>
          {hasStudents && onMoveStudents && (
            <button type="button" disabled={busy} onClick={onMoveStudents} className="min-h-[44px] rounded-lg border border-indigo-600 px-4 text-indigo-700 hover:bg-indigo-50 disabled:opacity-50">
              Move students first
            </button>
          )}
          {canDeactivate && (
            <button type="button" disabled={busy} onClick={() => run(onDeactivate)} className="min-h-[44px] rounded-lg bg-indigo-600 px-4 text-white hover:bg-indigo-700 disabled:opacity-50">
              {busy ? "Saving..." : "Mark inactive instead"}
            </button>
          )}
          {check?.can_delete && (
            <button type="button" disabled={busy} onClick={() => run(onDelete)} className="min-h-[44px] rounded-lg bg-red-600 px-4 text-white hover:bg-red-700 disabled:opacity-50">
              {busy ? "Deleting..." : `Delete ${schoolClass.name}`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
