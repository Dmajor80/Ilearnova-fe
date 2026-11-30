import { useId, useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { NO_CLASS } from "./SubjectFormModal";
import BulkProblems from "./BulkProblems";
import { teacherLabel, useBulkRows } from "./bulkRows";

/**
 * Add one or more subjects in one save. Each subject belongs to a class or
 * has no class (NO_CLASS: its students are enrolled one by one), and may
 * have a teacher picked by name (saved as their school membership id). A new
 * row starts with the class chosen on the row above, so a class's subjects
 * are quick to add.
 *
 * `onSave(subjects)` must return a promise; when it rejects, the server's
 * reasons are shown in the dialog (next to the subject they concern) and the
 * entered values are kept.
 */
export default function SubjectsFormModal({ classes = [], teachers = [], onSave, onClose, saving = false }) {
  const baseId = useId();
  const { rows, rowErrors, messages, setProblems, setField, addRow, removeRow, showFailure } =
    useBulkRows({ name: "", classname: "", teacher_role: "", description: "" });
  const [invalidFields, setInvalidFields] = useState({}); // { rowNumber: ["name", "classname"] }
  const [submitting, setSubmitting] = useState(false);
  const choosable = teachers.filter((teacher) => teacher.membership_id);

  const submit = async (event) => {
    event.preventDefault();
    const problems = {};
    const fields = {};
    rows.forEach((row, index) => {
      const number = index + 1;
      const missing = [];
      const text = [];
      if (!row.name.trim()) {
        missing.push("name");
        text.push("enter a name.");
      }
      if (!row.classname) {
        missing.push("classname");
        text.push(text.length ? "Choose a class, or No class." : "choose a class, or No class.");
      }
      if (missing.length) {
        problems[number] = text.join(" ");
        fields[number] = missing;
      }
    });
    setProblems(problems);
    setInvalidFields(fields);
    if (Object.keys(problems).length) return;
    setSubmitting(true);
    try {
      await onSave(
        rows.map((row) => ({
          name: row.name.trim(),
          classname: row.classname === NO_CLASS ? null : row.classname,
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
          <h3 id={titleId} className="text-xl font-bold text-gray-800">Add subjects</h3>
          <button type="button" onClick={onClose} aria-label="Close dialog" className="text-gray-500 hover:text-gray-800">
            <X className="h-6 w-6" />
          </button>
        </div>
        <form onSubmit={submit} noValidate className="space-y-4">
          <ol className="space-y-3">
            {rows.map((row, index) => {
              const number = index + 1;
              const id = `${baseId}-${row.key}`;
              const invalid = rowErrors[number] ? invalidFields[number] || ["name"] : [];
              return (
                <li key={row.key} className="rounded-lg border border-gray-200 p-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="min-w-0">
                      <label htmlFor={`${id}-name`} className="mb-1 block text-sm font-medium text-gray-700">Subject {number} name</label>
                      <input
                        id={`${id}-name`}
                        value={row.name}
                        onChange={setField(row.key, "name")}
                        required
                        aria-invalid={invalid.includes("name") ? "true" : undefined}
                        placeholder="e.g. Mathematics"
                        className={`min-h-[44px] w-full rounded-lg border p-2.5 ${invalid.includes("name") ? "border-red-500" : "border-gray-300"}`}
                      />
                    </div>
                    <div className="min-w-0">
                      <label htmlFor={`${id}-class`} className="mb-1 block text-sm font-medium text-gray-700">Subject {number} class</label>
                      <select
                        id={`${id}-class`}
                        value={row.classname}
                        onChange={setField(row.key, "classname")}
                        aria-invalid={invalid.includes("classname") ? "true" : undefined}
                        className={`min-h-[44px] w-full rounded-lg border p-2.5 ${invalid.includes("classname") ? "border-red-500" : "border-gray-300"}`}
                      >
                        <option value="">Choose a class</option>
                        {classes.map((item) => (
                          <option key={item.id} value={item.id}>{item.name || item.class_name}</option>
                        ))}
                        <option value={NO_CLASS}>No class (students are enrolled individually)</option>
                      </select>
                    </div>
                    <div className="min-w-0">
                      <label htmlFor={`${id}-teacher`} className="mb-1 block text-sm font-medium text-gray-700">Subject {number} teacher</label>
                      <select
                        id={`${id}-teacher`}
                        value={row.teacher_role}
                        onChange={setField(row.key, "teacher_role")}
                        className="min-h-[44px] w-full rounded-lg border border-gray-300 p-2.5"
                      >
                        <option value="">No teacher yet</option>
                        {choosable.map((teacher) => (
                          <option key={teacher.membership_id} value={teacher.membership_id}>{teacherLabel(teacher)}</option>
                        ))}
                      </select>
                    </div>
                    <div className="min-w-0">
                      <label htmlFor={`${id}-description`} className="mb-1 block text-sm font-medium text-gray-700">
                        Subject {number} description <span className="font-normal text-gray-500">(optional)</span>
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
                        aria-label={`Remove subject ${number}`}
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
            onClick={() => addRow({ classname: rows[rows.length - 1]?.classname || "" })}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-indigo-600 px-4 text-indigo-700 hover:bg-indigo-50"
          >
            <Plus className="h-4 w-4" aria-hidden="true" /> Add another subject
          </button>
          <BulkProblems noun="Subject" rowErrors={rowErrors} messages={messages} />
          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={onClose} className="min-h-[44px] rounded-lg bg-gray-200 px-5 text-gray-700 hover:bg-gray-300">Cancel</button>
            <button
              type="submit"
              disabled={busy}
              className="min-h-[44px] rounded-lg bg-indigo-600 px-5 text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy ? "Creating..." : `Create ${count} ${count === 1 ? "subject" : "subjects"}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
