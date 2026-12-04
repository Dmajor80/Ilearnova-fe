import { useState } from "react";
import { Download, FileUp, X } from "lucide-react";
import { apiErrorDetails, saveBlob } from "@/lib/apiHelpers";
import QuestionSummary from "./QuestionSummary";
import { subjectLabel, totalMarks } from "./questionBankUtils";

const MAX_BYTES = 2 * 1024 * 1024;
const ACCEPT = ".csv,.xlsx,.docx,.pdf";
const TEMPLATES = [
  ["csv", "CSV template"],
  ["xlsx", "Excel template"],
  ["docx", "Word template"],
];

const WORD_EXAMPLE = `1. What is 2 + 2?
A. 3
B. 4
Answer: B
Marks: 2`;

/** Template downloads for the bank's CSV, Excel and Word layouts. */
export function TemplateButtons({ api, onError }) {
  const download = async (format) => {
    try {
      const blob = await api.template(format);
      saveBlob(blob, `question-bank-template.${format}`);
    } catch (err) {
      onError(apiErrorDetails(err).messages.join(" "));
    }
  };
  return (
    <div className="flex flex-wrap gap-2">
      {TEMPLATES.map(([format, label]) => (
        <button key={format} type="button" onClick={() => download(format)} className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm hover:bg-gray-50">
          <Download className="h-4 w-4" /> {label}
        </button>
      ))}
    </div>
  );
}

/**
 * Add many questions to one subject from a file. "Check file" parses it
 * without saving and shows what was read; "Upload" saves them all, or none
 * when a question has a problem (listed by question number).
 */
export default function QuestionUpload({ api, subjects, defaultSubject = "", onUploaded, onClose }) {
  const [subject, setSubject] = useState(defaultSubject ? String(defaultSubject) : "");
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(null);
  const [messages, setMessages] = useState([]);
  const [rowErrors, setRowErrors] = useState([]);

  const reset = () => {
    setPreview(null);
    setMessages([]);
    setRowErrors([]);
  };

  const chooseFile = (event) => {
    reset();
    const chosen = event.target.files?.[0] || null;
    if (chosen && chosen.size > MAX_BYTES) {
      setFile(null);
      event.target.value = "";
      setMessages(["That file is larger than 2 MB. Split it into smaller files."]);
      return;
    }
    setFile(chosen);
  };

  const send = async (dryRun) => {
    reset();
    if (!subject || !file) {
      setMessages(["Choose a subject and a file first."]);
      return;
    }
    setBusy(true);
    try {
      const result = await api.upload(subject, file, { dryRun });
      if (dryRun) {
        setPreview(result.questions);
      } else {
        onUploaded(result);
        setFile(null);
      }
    } catch (err) {
      const { messages: problems, rows } = apiErrorDetails(err);
      setMessages(
        Object.keys(rows).length
          ? ["Nothing was saved. Fix these questions in the file and try again.", ...problems]
          : problems
      );
      setRowErrors(
        Object.entries(rows)
          .sort(([a], [b]) => Number(a) - Number(b))
          .map(([number, problems]) => ({
            number,
            text: (Array.isArray(problems) ? problems : [problems]).join("; "),
          }))
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label="Upload questions" className="space-y-4 rounded-xl border bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="font-semibold">Upload questions from a file</h4>
        <button type="button" onClick={onClose} aria-label="Close" title="Close" className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-800"><X className="h-5 w-5" /></button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-medium">Subject for these questions
          <select value={subject} onChange={(event) => { setSubject(event.target.value); reset(); }} className="mt-1 w-full rounded-lg border p-3 font-normal">
            <option value="">Choose a subject</option>
            {subjects.map((s) => <option key={s.id} value={String(s.id)}>{subjectLabel(s)}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium">File (.csv, .xlsx, .docx or .pdf, up to 2 MB)
          <input type="file" accept={ACCEPT} onChange={chooseFile} className="mt-1 block w-full rounded-lg border p-2 text-sm font-normal" />
        </label>
      </div>

      <details className="rounded-lg bg-gray-50 p-3 text-sm text-gray-700">
        <summary className="cursor-pointer font-medium">How to lay out the file</summary>
        <div className="mt-2 space-y-2">
          <p>
            <strong>CSV or Excel:</strong> one question per row with the columns{" "}
            <code>question_text, question_type, marks, option_a … option_f, answer, explanation</code>.
            The answer is the option letter (<code>B</code>), several letters for multiple answers (<code>A,C</code>),
            the accepted answers separated by <code>|</code> for short answer or fill in the blank, and blank for essay.
            Question types: <code>mcq, mcq_multi, true_false, short_answer, fill_blank, essay</code>.
          </p>
          <p><strong>Word or PDF:</strong> number each question, list its options by letter, then the answer and marks:</p>
          <pre className="rounded bg-white p-2 text-xs">{WORD_EXAMPLE}</pre>
          <p>
            Use <code>Answer: A, C</code> for several answers and <code>Answer: X | Y</code> for written answers.
            A question with no options and no answer is an essay.
          </p>
        </div>
      </details>

      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={() => send(true)} className="rounded-lg border px-4 py-2 text-sm font-medium hover:bg-gray-50 disabled:opacity-50">
          Check file
        </button>
        <button type="button" disabled={busy} onClick={() => send(false)} className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
          <FileUp className="h-4 w-4" /> {busy ? "Working..." : "Upload"}
        </button>
      </div>

      {messages.length > 0 && (
        <div role="alert" className="space-y-1 rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {messages.map((message) => <p key={message}>{message}</p>)}
          {rowErrors.length > 0 && (
            <ul aria-label="Problems by question" className="list-disc pl-5">
              {rowErrors.map((row) => <li key={row.number}>Question {row.number}: {row.text}</li>)}
            </ul>
          )}
        </div>
      )}

      {preview && (
        <div className="space-y-2">
          <p role="status" className="rounded-lg bg-green-50 p-3 text-sm text-green-800">
            {preview.length
              ? `The file looks good: ${preview.length} question${preview.length === 1 ? "" : "s"} (${totalMarks(preview)} marks) will be added. Nothing has been saved yet.`
              : "No questions were found in this file."}
          </p>
          {preview.length > 0 && (
            <ol aria-label="Questions in the file" className="divide-y rounded-lg border">
              {preview.map((question, index) => (
                <li key={index} className="p-3"><QuestionSummary question={question} number={index + 1} showSubject={false} /></li>
              ))}
            </ol>
          )}
        </div>
      )}
    </section>
  );
}
