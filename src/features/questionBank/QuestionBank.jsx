import { useCallback, useEffect, useMemo, useState } from "react";
import { FileUp, Library, Pencil, Plus, RefreshCw, Search, Trash2 } from "lucide-react";
import { PAGE_SIZE, questionBankApiFor } from "@/api/questionBankApi";
import ActionsMenu from "@/components/ui/ActionsMenu";
import { Pagination } from "@/components/admin/AdminUI";
import QuestionForm from "./QuestionForm";
import QuestionSummary from "./QuestionSummary";
import QuestionUpload, { TemplateButtons } from "./QuestionUpload";
import { QUESTION_TYPES, errorText, subjectLabel, useBankSubjects } from "./questionBankUtils";

/**
 * A reusable bank of questions per subject. Exams pick from it instead of
 * re-typing questions. `role` is "teacher" (own subjects) or "admin" (every
 * subject in the school).
 */
export default function QuestionBank({ role = "teacher" }) {
  const api = questionBankApiFor(role);
  const { subjects, loading: subjectsLoading, error: subjectsError } = useBankSubjects(role);
  const [subjectId, setSubjectId] = useState("");
  const [questionType, setQuestionType] = useState("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [questions, setQuestions] = useState([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState({ type: "", text: "" });
  const [panel, setPanel] = useState(null); // "add" | "upload" | null
  const [editingId, setEditingId] = useState(null);
  const [confirmingId, setConfirmingId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const result = await api.list({
        subject_id: subjectId || undefined,
        question_type: questionType || undefined,
        search: query || undefined,
        page,
        page_size: PAGE_SIZE,
      });
      setQuestions(result.questions);
      setCount(result.count);
    } catch (err) {
      // E.g. the last page emptied by a delete: go back to the first.
      if (page > 1) {
        setPage(1);
        return;
      }
      setQuestions([]);
      setCount(0);
      setLoadError(errorText(err) || "Could not load the question bank.");
    } finally {
      setLoading(false);
    }
  }, [api, subjectId, questionType, query, page]);

  // A new filter starts again at page 1.
  useEffect(() => {
    setPage(1);
  }, [subjectId, questionType, query]);

  useEffect(() => {
    load();
  }, [load]);

  // Search as the user types, once they pause.
  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const say = (type, text) => setNotice({ type, text });

  const create = async (payload) => {
    await api.create(payload);
    setPanel(null);
    say("success", "Question added to the bank.");
    await load();
  };

  const update = async (id, payload) => {
    await api.update(id, payload);
    setEditingId(null);
    say("success", "Question updated.");
    await load();
  };

  const remove = async (id) => {
    setDeletingId(id);
    try {
      await api.remove(id);
      setConfirmingId(null);
      say("success", "Question deleted.");
      await load();
    } catch (err) {
      say("error", errorText(err) || "Could not delete the question.");
    } finally {
      setDeletingId(null);
    }
  };

  const uploaded = async ({ created }) => {
    setPanel(null);
    say("success", `${created} question${created === 1 ? "" : "s"} added to the bank.`);
    await load();
  };

  const filtered = Boolean(subjectId || questionType || query);
  const summary = useMemo(() => `${count} question${count === 1 ? "" : "s"}`, [count]);

  return (
    <div className="space-y-5 rounded-xl bg-white p-3 shadow-sm sm:p-4 md:p-6">
      <div className="flex flex-col justify-between gap-4 border-b pb-4 lg:flex-row lg:items-start">
        <div>
          <h2 className="text-lg font-bold text-gray-800 sm:text-2xl">Question bank</h2>
          <p className="text-sm text-gray-600">
            Keep questions for each subject here, then pick them when you create an exam.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => { setPanel(panel === "add" ? null : "add"); setEditingId(null); }} className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700">
            <Plus className="h-4 w-4" /> Add question
          </button>
          <button type="button" onClick={() => { setPanel(panel === "upload" ? null : "upload"); setEditingId(null); }} className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium hover:bg-gray-50">
            <FileUp className="h-4 w-4" /> Upload file
          </button>
          <button type="button" onClick={load} aria-label="Refresh questions" className="min-h-[40px] rounded-lg border px-3 text-gray-700 hover:bg-gray-50">
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-2 rounded-lg bg-gray-50 p-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-gray-700">Blank templates to fill in and upload:</p>
        <TemplateButtons api={api} onError={(text) => say("error", text || "Could not download the template.")} />
      </div>

      {notice.text && (
        <p role={notice.type === "error" ? "alert" : "status"} className={`rounded-lg p-3 text-sm ${notice.type === "error" ? "bg-red-50 text-red-700" : "bg-green-50 text-green-700"}`}>
          {notice.text}
        </p>
      )}
      {subjectsError && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{subjectsError}</p>}
      {!subjectsLoading && !subjectsError && !subjects.length && (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
          {role === "admin" ? "Your school has no subjects yet. Add subjects first." : "You have no subjects yet. Ask your school admin to assign you a subject."}
        </p>
      )}

      {panel === "add" && (
        <QuestionForm subjects={subjects} defaultSubject={subjectId} onSubmit={create} onCancel={() => setPanel(null)} />
      )}
      {panel === "upload" && (
        <QuestionUpload api={api} subjects={subjects} defaultSubject={subjectId} onUploaded={uploaded} onClose={() => setPanel(null)} />
      )}

      <div className="grid gap-3 sm:grid-cols-[1fr_1fr_1.5fr]">
        <select value={subjectId} onChange={(event) => setSubjectId(event.target.value)} aria-label="Filter questions by subject" className="min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm">
          <option value="">All subjects</option>
          {subjects.map((subject) => <option key={subject.id} value={String(subject.id)}>{subjectLabel(subject)}</option>)}
        </select>
        <select value={questionType} onChange={(event) => setQuestionType(event.target.value)} aria-label="Filter questions by type" className="min-h-[44px] rounded-lg border border-gray-300 px-3 text-sm">
          <option value="">All types</option>
          {QUESTION_TYPES.map((type) => <option key={type.id} value={type.id}>{type.label}</option>)}
        </select>
        <label className="flex items-center gap-2 rounded-lg border border-gray-300 px-3 focus-within:border-indigo-500 focus-within:ring-1 focus-within:ring-indigo-500">
          <Search className="h-4 w-4 text-gray-500" aria-hidden="true" />
          <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search question text" aria-label="Search questions" className="min-h-[44px] w-full bg-transparent text-sm outline-none" />
        </label>
      </div>

      {loadError && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{loadError}</p>}
      {loading && <p className="py-4 text-center text-gray-500">Loading questions...</p>}
      {!loading && !loadError && !questions.length && (
        <div className="rounded-xl border border-dashed p-8 text-center text-gray-600">
          <Library className="mx-auto mb-3 h-8 w-8 text-gray-400" />
          <p className="font-medium">No questions found</p>
          <p className="text-sm">{filtered ? "Try a different subject, type or search." : "Add a question or upload a file to start the bank."}</p>
        </div>
      )}
      {!loading && questions.length > 0 && (
        <>
          <p className="text-sm text-gray-500">{summary}</p>
          <ul aria-label="Bank questions" className="divide-y rounded-lg border">
            {questions.map((question) => (
              <li key={question.id} className="space-y-3 p-4">
                {editingId === question.id ? (
                  <QuestionForm
                    subjects={subjects}
                    question={question}
                    onSubmit={(payload) => update(question.id, payload)}
                    onCancel={() => setEditingId(null)}
                  />
                ) : (
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <QuestionSummary question={question} />
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      {confirmingId === question.id ? (
                        <>
                          <span className="text-sm text-gray-700">Delete this question?</span>
                          <button type="button" disabled={deletingId === question.id} onClick={() => remove(question.id)} className="rounded-lg bg-red-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50">
                            {deletingId === question.id ? "Deleting..." : "Yes, delete"}
                          </button>
                          <button type="button" onClick={() => setConfirmingId(null)} className="rounded-lg border px-3 py-1.5 text-sm hover:bg-gray-50">Cancel</button>
                        </>
                      ) : (
                        <>
                          <ActionsMenu
                            label={`Actions for question: ${question.question_text}`}
                            items={[
                              { id: "edit", label: "Edit", icon: Pencil, onSelect: () => { setEditingId(question.id); setPanel(null); } },
                              { id: "delete", label: "Delete", icon: Trash2, danger: true, separatorBefore: true, onSelect: () => setConfirmingId(question.id) }
                            ]}
                          />
                        </>
                      )}
                    </div>
                  </div>
                )}
                {question.created_by_name && editingId !== question.id && (
                  <p className="text-xs text-gray-400">Added by {question.created_by_name}</p>
                )}
              </li>
            ))}
          </ul>
          <Pagination page={page} pageSize={PAGE_SIZE} total={count} onPage={setPage} disabled={loading} />
        </>
      )}
    </div>
  );
}
