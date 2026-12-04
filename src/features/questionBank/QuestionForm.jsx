import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import {
  CHOICE_TYPES,
  QUESTION_TYPES,
  SINGLE_ANSWER_TYPES,
  TEXT_ANSWER_TYPES,
  errorText,
  subjectLabel,
} from "./questionBankUtils";

const blankOptions = () => Array.from({ length: 4 }, () => ({ option_text: "", is_correct: false }));

/** Options a question type starts with when the teacher switches to it. */
const optionsFor = (type) => {
  if (type === "true_false") return [{ option_text: "True", is_correct: false }, { option_text: "False", is_correct: false }];
  if (CHOICE_TYPES.includes(type)) return blankOptions();
  if (TEXT_ANSWER_TYPES.includes(type)) return [{ option_text: "", is_correct: true }];
  return [];
};

const formFrom = (question, defaultSubject) =>
  question
    ? {
        subject: String(question.subject ?? ""),
        question_text: question.question_text || "",
        question_type: question.question_type || "mcq",
        marks: question.marks ?? 1,
        explanation: question.explanation || "",
        options: Array.isArray(question.options) && question.options.length
          ? question.options.map((o) => ({ option_text: o.option_text || "", is_correct: Boolean(o.is_correct) }))
          : optionsFor(question.question_type),
      }
    : {
        subject: defaultSubject ? String(defaultSubject) : "",
        question_text: "",
        question_type: "mcq",
        marks: 1,
        explanation: "",
        options: blankOptions(),
      };

/** Add or edit one bank question. `onSubmit(payload)` saves it and may throw. */
export default function QuestionForm({ subjects, question = null, defaultSubject = "", onSubmit, onCancel }) {
  const [form, setForm] = useState(() => formFrom(question, defaultSubject));
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const type = form.question_type;
  const isChoice = CHOICE_TYPES.includes(type);
  const isText = TEXT_ANSWER_TYPES.includes(type);
  const single = SINGLE_ANSWER_TYPES.includes(type);

  const setField = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));

  const changeType = (event) => {
    const next = event.target.value;
    setForm((current) => ({ ...current, question_type: next, options: optionsFor(next) }));
  };

  const updateOption = (index, field, value) =>
    setForm((current) => ({
      ...current,
      options: current.options.map((option, i) => {
        if (field === "is_correct" && single) return { ...option, is_correct: value ? i === index : option.is_correct && i !== index };
        return i === index ? { ...option, [field]: value } : option;
      }),
    }));

  const removeOption = (index) =>
    setForm((current) => ({ ...current, options: current.options.filter((_, i) => i !== index) }));

  const addOption = () =>
    setForm((current) => ({ ...current, options: [...current.options, { option_text: "", is_correct: isText }] }));

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    if (!form.subject) return setError("Choose a subject.");
    if (!form.question_text.trim()) return setError("Enter the question text.");
    const options = form.options
      .map((option) => ({ option_text: option.option_text.trim(), is_correct: isText ? true : option.is_correct }))
      .filter((option) => option.option_text);
    if (isChoice && options.length < 2) return setError("Add at least two answer options.");
    if (isChoice && !options.some((option) => option.is_correct)) return setError("Mark at least one answer as correct.");
    if (isText && !options.length) return setError("Add at least one accepted answer.");

    setSaving(true);
    try {
      await onSubmit({
        subject: form.subject,
        question_text: form.question_text.trim(),
        question_type: type,
        marks: Number(form.marks),
        explanation: form.explanation.trim(),
        options: isChoice || isText ? options : [],
      });
    } catch (err) {
      setError(errorText(err) || "Unable to save this question.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} aria-label={question ? "Edit question" : "Add question"} className="space-y-3 rounded-xl border bg-white p-4">
      <h4 className="font-semibold">{question ? "Edit question" : "Add a question"}</h4>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="text-sm font-medium">Subject
          <select required value={form.subject} onChange={setField("subject")} className="mt-1 w-full rounded-lg border p-3 font-normal">
            <option value="">Choose a subject</option>
            {subjects.map((subject) => <option key={subject.id} value={String(subject.id)}>{subjectLabel(subject)}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium">Question type
          <select value={type} onChange={changeType} className="mt-1 w-full rounded-lg border p-3 font-normal">
            {QUESTION_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium">Marks
          <input type="number" min="0.01" step="0.01" required value={form.marks} onChange={setField("marks")} className="mt-1 w-full rounded-lg border p-3 font-normal" />
        </label>
      </div>
      <label className="block text-sm font-medium">Question text
        <textarea required rows="2" value={form.question_text} onChange={setField("question_text")} className="mt-1 w-full rounded-lg border p-3 font-normal" />
      </label>

      {isChoice && (
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">
            Options <span className="font-normal text-gray-500">({single ? "pick the correct one" : "tick every correct one"})</span>
          </legend>
          {form.options.map((option, index) => (
            <div key={index} className="flex items-center gap-2">
              <input
                type={single ? "radio" : "checkbox"}
                name="bank-correct-option"
                checked={option.is_correct}
                onChange={(event) => updateOption(index, "is_correct", event.target.checked)}
                aria-label={`Option ${index + 1} is correct`}
              />
              <input
                maxLength={500}
                value={option.option_text}
                onChange={(event) => updateOption(index, "option_text", event.target.value)}
                readOnly={type === "true_false"}
                aria-label={`Option ${index + 1}`}
                className="w-full rounded-lg border p-2"
              />
              {type !== "true_false" && (
                <button type="button" onClick={() => removeOption(index)} aria-label={`Remove option ${index + 1}`} className="rounded p-2 text-gray-500 hover:bg-red-50 hover:text-red-700">
                  <Trash2 size={15} />
                </button>
              )}
            </div>
          ))}
          {type !== "true_false" && (
            <button type="button" onClick={addOption} className="inline-flex items-center gap-1 text-sm font-medium text-blue-700"><Plus size={15} /> Add option</button>
          )}
        </fieldset>
      )}

      {isText && (
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Accepted answers <span className="font-normal text-gray-500">(any of these is marked correct)</span></legend>
          {form.options.map((option, index) => (
            <div key={index} className="flex items-center gap-2">
              <input
                maxLength={500}
                value={option.option_text}
                onChange={(event) => updateOption(index, "option_text", event.target.value)}
                aria-label={`Accepted answer ${index + 1}`}
                className="w-full rounded-lg border p-2"
              />
              {form.options.length > 1 && (
                <button type="button" onClick={() => removeOption(index)} aria-label={`Remove accepted answer ${index + 1}`} className="rounded p-2 text-gray-500 hover:bg-red-50 hover:text-red-700">
                  <Trash2 size={15} />
                </button>
              )}
            </div>
          ))}
          <button type="button" onClick={addOption} className="inline-flex items-center gap-1 text-sm font-medium text-blue-700"><Plus size={15} /> Add accepted answer</button>
        </fieldset>
      )}

      {type === "essay" && <p className="text-sm text-gray-500">Essay answers are marked by hand, so there are no options.</p>}

      <label className="block text-sm font-medium">Explanation (optional)
        <textarea rows="2" value={form.explanation} onChange={setField("explanation")} className="mt-1 w-full rounded-lg border p-3 font-normal" />
      </label>
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={saving} className="rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
          {saving ? "Saving..." : question ? "Save changes" : "Save question"}
        </button>
        <button type="button" onClick={onCancel} className="rounded-lg border px-4 py-2 hover:bg-gray-50">Cancel</button>
      </div>
    </form>
  );
}
