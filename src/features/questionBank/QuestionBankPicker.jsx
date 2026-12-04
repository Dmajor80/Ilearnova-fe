import { useEffect, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";
import { Pagination } from "@/components/admin/AdminUI";
import { errorText, marksLabel, totalMarks, typeLabel } from "./questionBankUtils";

const PICKER_PAGE_SIZE = 10;

/**
 * "Add questions from the bank" for an exam form: the chosen subject's bank
 * questions as checkboxes. The form sends the ticked ids as `question_ids`;
 * the server copies each into the exam. Questions the exam already has
 * (attachedQuestions with a source_question) can't be ticked again.
 *
 * The bank is searched and paged on the server; ticks are kept across pages.
 *
 * bankLink: what to show for getting to the question bank page (a link or button).
 */
export default function QuestionBankPicker({ api, subjectId, selectedIds, onChange, attachedQuestions = [], bankLink = null }) {
  const [state, setState] = useState({ loading: false, error: "", questions: [], count: 0 });
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  // Every bank question seen on any page, so ticks on other pages still count.
  const known = useRef(new Map());

  // A new subject starts afresh.
  useEffect(() => {
    setSearch("");
    setQuery("");
    setPage(1);
    known.current = new Map();
  }, [subjectId]);

  // Search on the server once the user pauses typing.
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (!subjectId) {
      setState({ loading: false, error: "", questions: [], count: 0 });
      return undefined;
    }
    let active = true;
    setState((current) => ({ ...current, loading: true, error: "" }));
    api
      .list({ subject_id: subjectId, search: query || undefined, page, page_size: PICKER_PAGE_SIZE })
      .then(({ questions, count }) => {
        if (!active) return;
        for (const q of questions) known.current.set(String(q.id), q);
        setState({ loading: false, error: "", questions, count });
      })
      .catch((err) => active && setState({ loading: false, error: errorText(err) || "Could not load the question bank.", questions: [], count: 0 }));
    return () => {
      active = false;
    };
  }, [api, subjectId, query, page]);

  const attachedSources = useMemo(
    () => new Set(attachedQuestions.map((q) => q?.source_question).filter(Boolean).map(String)),
    [attachedQuestions]
  );
  const selected = useMemo(() => new Set(selectedIds.map(String)), [selectedIds]);
  const visible = state.questions;
  const chosen = [...selected].map((id) => known.current.get(id)).filter(Boolean);
  // Empty only when nothing at all is in the subject's bank, not just no match.
  const emptyBank = subjectId && !state.loading && !state.error && !query && state.count === 0;
  const browsing = subjectId && !state.error && (state.count > 0 || Boolean(query));

  // "Select all" works on the page shown: questions the exam already has are skipped.
  const pickable = visible.filter((q) => !attachedSources.has(String(q.id)));
  const pickedHere = pickable.filter((q) => selected.has(String(q.id))).length;
  const allPicked = pickable.length > 0 && pickedHere === pickable.length;
  const selectAll = useRef(null);
  useEffect(() => {
    if (selectAll.current) selectAll.current.indeterminate = pickedHere > 0 && !allPicked;
  });
  const togglePage = (on) => {
    const ids = new Set(pickable.map((q) => String(q.id)));
    const rest = selectedIds.filter((x) => !ids.has(String(x)));
    onChange(on ? [...rest, ...pickable.map((q) => q.id)] : rest);
  };

  const toggle = (id, on) => {
    const key = String(id);
    onChange(on ? [...selectedIds.filter((x) => String(x) !== key), id] : selectedIds.filter((x) => String(x) !== key));
  };

  return (
    <fieldset className="space-y-3 rounded-lg border p-4">
      <legend className="px-1 text-sm font-semibold">Add questions from the bank</legend>

      {attachedQuestions.length > 0 && (
        <div>
          <p className="text-sm font-medium text-gray-700">
            Already in this exam: {attachedQuestions.length} question{attachedQuestions.length === 1 ? "" : "s"} ({totalMarks(attachedQuestions)} marks)
          </p>
          <ol aria-label="Questions already in this exam" className="mt-1 list-decimal space-y-0.5 pl-5 text-sm text-gray-600">
            {attachedQuestions.map((q, index) => <li key={q.id || index}>{q.question_text || "Question"}</li>)}
          </ol>
        </div>
      )}

      {!subjectId && <p className="text-sm text-gray-500">Choose a subject to see its bank questions.</p>}
      {state.loading && !state.questions.length && <p className="text-sm text-gray-500">Loading bank questions...</p>}
      {state.error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{state.error}</p>}

      {emptyBank && (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
          This subject has no questions in the question bank yet. Add some in the question bank, then come back to pick them.
          {bankLink && <> {bankLink}</>}
        </p>
      )}

      {browsing && (
        <>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <label className="flex flex-1 items-center gap-2 rounded-lg border px-3">
              <Search className="h-4 w-4 text-gray-500" aria-hidden="true" />
              <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search bank questions" aria-label="Search bank questions" className="min-h-[40px] w-full bg-transparent text-sm outline-none" />
            </label>
            <p role="status" className="text-sm font-medium text-indigo-700">
              {selected.size} selected · {totalMarks(chosen)} marks
            </p>
          </div>
          {pickable.length > 0 && (
            <label className="flex items-center gap-2 px-2 text-sm font-medium text-gray-700">
              <input ref={selectAll} type="checkbox" checked={allPicked} onChange={(event) => togglePage(event.target.checked)} />
              Select all {pickable.length} on this page
            </label>
          )}
          <ul aria-label="Bank questions to add" className="max-h-64 divide-y overflow-y-auto rounded-lg border">
            {visible.map((q) => {
              const already = attachedSources.has(String(q.id));
              return (
                <li key={q.id} className="p-2">
                  <label className={`flex items-start gap-2 text-sm ${already ? "text-gray-400" : ""}`}>
                    <input
                      type="checkbox"
                      className="mt-1"
                      disabled={already}
                      checked={already || selected.has(String(q.id))}
                      onChange={(event) => toggle(q.id, event.target.checked)}
                    />
                    <span>
                      <span className="font-medium">{q.question_text}</span>
                      <span className="block text-xs text-gray-500">
                        {typeLabel(q.question_type)} · {marksLabel(q.marks)}{already ? " · already in this exam" : ""}
                      </span>
                    </span>
                  </label>
                </li>
              );
            })}
            {!visible.length && !state.loading && <li className="p-3 text-sm text-gray-500">No bank questions match your search.</li>}
          </ul>
          <Pagination page={page} pageSize={PICKER_PAGE_SIZE} total={state.count} onPage={setPage} disabled={state.loading} />
          {bankLink && <p className="text-xs text-gray-500">Need more questions? {bankLink}</p>}
        </>
      )}
    </fieldset>
  );
}
