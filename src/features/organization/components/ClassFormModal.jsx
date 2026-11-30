import { useEffect, useId, useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { http } from "@/api/baseClient";
import BulkProblems from "./BulkProblems";
import { teacherLabel, useBulkRows } from "./bulkRows";

const listOf = (payload, key) => {
  const data = payload?.data ?? payload;
  if (Array.isArray(data?.[key])) return data[key];
  if (Array.isArray(data?.results)) return data.results;
  return Array.isArray(data) ? data : [];
};

/**
 * Add one or more classes in one save. Each class has a name, an optional
 * class teacher picked by name from the school's active teachers (saved as
 * their school membership id) and an optional short description.
 *
 * `onSave(classes)` must return a promise; when it rejects, the server's
 * reasons are shown in the dialog (next to the class they concern) and the
 * entered values are kept.
 */
export default function ClassFormModal({ onSave, onClose, saving = false }) {
  const baseId = useId();
  const { rows, rowErrors, messages, setProblems, setField, addRow, removeRow, showFailure } =
    useBulkRows({ name: "", teacher_role: "", description: "" });
  const [teachers, setTeachers] = useState([]);
  const [teachersError, setTeachersError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    http
      .get("/api/admin/school/teachers/", { auth: true, params: { page_size: 100, status: "active" } })
      .then((payload) => {
        if (active) setTeachers(listOf(payload, "teachers").filter((teacher) => teacher.membership_id));
      })
      .catch(() => {
        if (active) setTeachersError("Could not load the school's teachers. You can add classes now and set their teacher later.");
      });
    return () => {
      active = false;
    };
  }, []);

  const submit = async (event) => {
    event.preventDefault();
    const blank = {};
    rows.forEach((row, index) => {
      if (!row.name.trim()) blank[index + 1] = "enter a name.";
    });
    setProblems(blank);
    if (Object.keys(blank).length) return;
    setSubmitting(true);
    try {
      await onSave(
        rows.map((row) => ({
          name: row.name.trim(),
          teacher_role: row.teacher_role || null,
          description: row.description,
        }))
      );
    } catch (err) {
      showFailure(err);
    } finally {
      setSubmitting(false);
    }
  };

  const busy = saving || submitting;
  const titleId = `${baseId}-title`;
  const count = rows.length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white p-4 shadow-2xl sm:p-6"
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h3 id={titleId} className="text-xl font-bold text-gray-800">Add classes</h3>
          <button type="button" onClick={onClose} aria-label="Close dialog" className="text-gray-500 hover:text-gray-800">
            <X className="h-6 w-6" />
          </button>
        </div>
        <form onSubmit={submit} noValidate className="space-y-4">
          {teachersError && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">{teachersError}</p>}
          <ol className="space-y-3">
            {rows.map((row, index) => {
              const number = index + 1;
              const id = `${baseId}-${row.key}`;
              const invalid = Boolean(rowErrors[number]);
              return (
                <li key={row.key} className="rounded-lg border border-gray-200 p-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="min-w-0">
                      <label htmlFor={`${id}-name`} className="mb-1 block text-sm font-medium text-gray-700">Class {number} name</label>
                      <input
                        id={`${id}-name`}
                        value={row.name}
                        onChange={setField(row.key, "name")}
                        required
                        aria-invalid={invalid ? "true" : undefined}
                        placeholder="e.g. JSS1A"
                        className={`min-h-[44px] w-full rounded-lg border p-2.5 ${invalid ? "border-red-500" : "border-gray-300"}`}
                      />
                    </div>
                    <div className="min-w-0">
                      <label htmlFor={`${id}-teacher`} className="mb-1 block text-sm font-medium text-gray-700">Class {number} teacher</label>
                      <select
                        id={`${id}-teacher`}
                        value={row.teacher_role}
                        onChange={setField(row.key, "teacher_role")}
                        className="min-h-[44px] w-full rounded-lg border border-gray-300 p-2.5"
                      >
                        <option value="">No teacher yet</option>
                        {teachers.map((teacher) => (
                          <option key={teacher.membership_id} value={teacher.membership_id}>{teacherLabel(teacher)}</option>
                        ))}
                      </select>
                    </div>
                    <div className="min-w-0 sm:col-span-2">
                      <label htmlFor={`${id}-description`} className="mb-1 block text-sm font-medium text-gray-700">
                        Class {number} description <span className="font-normal text-gray-500">(optional)</span>
                      </label>
                      <input
                        id={`${id}-description`}
                        value={row.description}
                        onChange={setField(row.key, "description")}
                        className="min-h-[44px] w-full rounded-lg border border-gray-300 p-2.5"
                      />
                    </div>
                  </div>
                  {count > 1 && (
                    <div className="mt-2 flex justify-end">
                      <button
                        type="button"
                        onClick={() => removeRow(row.key)}
                        aria-label={`Remove class ${number}`}
                        className="inline-flex min-h-[40px] items-center gap-1 rounded-lg px-3 text-sm text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" /> Remove
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
          <button
            type="button"
            onClick={() => addRow()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-indigo-600 px-4 text-indigo-700 hover:bg-indigo-50"
          >
            <Plus className="h-4 w-4" aria-hidden="true" /> Add another class
          </button>
          <BulkProblems noun="Class" rowErrors={rowErrors} messages={messages} />
          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={onClose} className="min-h-[44px] rounded-lg bg-gray-200 px-5 text-gray-700 hover:bg-gray-300">Cancel</button>
            <button
              type="submit"
              disabled={busy}
              className="min-h-[44px] rounded-lg bg-indigo-600 px-5 text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy ? "Creating..." : `Create ${count} ${count === 1 ? "class" : "classes"}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
