import { useEffect, useId, useState } from "react";
import { X } from "lucide-react";
import { http } from "@/api/baseClient";
import { fieldErrorsOf, keepShown } from "@/lib/apiHelpers";
import { teacherLabel } from "./bulkRows";

const FIELDS = ["name", "teacher_role", "description", "is_active"];

const teachersOf = (payload) => {
  const data = payload?.data ?? payload;
  const list = Array.isArray(data?.teachers) ? data.teachers : Array.isArray(data?.results) ? data.results : [];
  return list.filter((teacher) => teacher.membership_id);
};

/**
 * Fix a class: its name (e.g. "JSS1 A" -> "JSS1A"), class teacher (picked by
 * name, or none), description and whether it is active. `onSave(changes)`
 * returns a promise; when it rejects the server's reasons show here, under
 * the field they concern, and what was typed is kept.
 */
export default function ClassEditModal({ schoolClass, onSave, onClose }) {
  const baseId = useId();
  const [form, setForm] = useState({
    name: schoolClass.name || "",
    teacher_role: schoolClass.teacher_role || "",
    description: schoolClass.description || "",
    is_active: schoolClass.is_active !== false,
  });
  const [teachers, setTeachers] = useState([]);
  const [teachersError, setTeachersError] = useState("");
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    http
      .get("/api/admin/school/teachers/", { auth: true, params: { page_size: 100, status: "active" } })
      .then((payload) => active && setTeachers(teachersOf(payload)))
      .catch(() => active && setTeachersError("Could not load the school's teachers, so the class teacher can't be changed right now."));
    return () => {
      active = false;
    };
  }, []);

  // The current teacher stays selectable even if they are not in the active list.
  const options = teachers.some((t) => t.membership_id === schoolClass.teacher_role) || !schoolClass.teacher_role
    ? teachers
    : [{ membership_id: schoolClass.teacher_role, full_name: schoolClass.teacher_name || "Current teacher" }, ...teachers];

  const set = (field) => (event) => {
    const value = event.target.type === "checkbox" ? event.target.checked : event.target.value;
    setForm((current) => ({ ...current, [field]: value }));
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!form.name.trim()) {
      setErrors({ name: "Enter the class name." });
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      await onSave({
        name: form.name.trim(),
        teacher_role: form.teacher_role || null,
        description: form.description,
        is_active: form.is_active,
      });
    } catch (err) {
      setErrors(keepShown(fieldErrorsOf(err?.context?.originalError ?? err), FIELDS));
    } finally {
      setSaving(false);
    }
  };

  const titleId = `${baseId}-title`;
  const fieldError = (field) =>
    errors[field] ? (
      <p id={`${baseId}-${field}-error`} className="mt-1 text-sm text-red-700">{errors[field]}</p>
    ) : null;
  const invalidProps = (field) =>
    errors[field] ? { "aria-invalid": "true", "aria-describedby": `${baseId}-${field}-error` } : {};

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-4">
      <div role="dialog" aria-modal="true" aria-labelledby={titleId} className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white p-4 shadow-2xl sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h3 id={titleId} className="text-xl font-bold text-gray-800">Edit {schoolClass.name}</h3>
          <button type="button" onClick={onClose} aria-label="Close dialog" className="text-gray-500 hover:text-gray-800">
            <X className="h-6 w-6" />
          </button>
        </div>
        <form onSubmit={submit} noValidate className="space-y-4">
          {teachersError && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">{teachersError}</p>}
          <div>
            <label htmlFor={`${baseId}-name`} className="mb-1 block text-sm font-medium text-gray-700">Class name</label>
            <input
              id={`${baseId}-name`}
              value={form.name}
              onChange={set("name")}
              className={`min-h-[44px] w-full rounded-lg border p-2.5 ${errors.name ? "border-red-500" : "border-gray-300"}`}
              {...invalidProps("name")}
            />
            {fieldError("name")}
          </div>
          <div>
            <label htmlFor={`${baseId}-teacher`} className="mb-1 block text-sm font-medium text-gray-700">Class teacher</label>
            <select
              id={`${baseId}-teacher`}
              value={form.teacher_role}
              onChange={set("teacher_role")}
              disabled={Boolean(teachersError)}
              className={`min-h-[44px] w-full rounded-lg border p-2.5 ${errors.teacher_role ? "border-red-500" : "border-gray-300"}`}
              {...invalidProps("teacher_role")}
            >
              <option value="">No teacher yet</option>
              {options.map((teacher) => (
                <option key={teacher.membership_id} value={teacher.membership_id}>{teacherLabel(teacher)}</option>
              ))}
            </select>
            {fieldError("teacher_role")}
          </div>
          <div>
            <label htmlFor={`${baseId}-description`} className="mb-1 block text-sm font-medium text-gray-700">
              Description <span className="font-normal text-gray-500">(optional)</span>
            </label>
            <input
              id={`${baseId}-description`}
              value={form.description}
              onChange={set("description")}
              className="min-h-[44px] w-full rounded-lg border border-gray-300 p-2.5"
              {...invalidProps("description")}
            />
            {fieldError("description")}
          </div>
          <label className="flex min-h-[44px] items-center gap-2 text-sm text-gray-700">
            <input type="checkbox" checked={form.is_active} onChange={set("is_active")} className="h-4 w-4" />
            Active <span className="text-gray-500">(inactive classes are kept with their records but hidden from new work)</span>
          </label>
          {errors._general && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{errors._general}</p>}
          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={onClose} className="min-h-[44px] rounded-lg bg-gray-200 px-5 text-gray-700 hover:bg-gray-300">Cancel</button>
            <button type="submit" disabled={saving} className="min-h-[44px] rounded-lg bg-indigo-600 px-5 text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50">
              {saving ? "Saving..." : "Save changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
