import { Fragment, useEffect, useId, useMemo, useState } from "react";
import { AlertTriangle, ChevronDown, ChevronRight, GraduationCap, Undo2 } from "lucide-react";
import { GRADUATE, STAY, currentSession, previousSession, promotionApi } from "@/api/promotionApi";
import { apiErrorDetails } from "@/lib/apiHelpers";
import { planCounts } from "./promotionPlan";

const errorText = (err) => apiErrorDetails(err).messages.join(" ");
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Where a choice sends a pupil, in words. */
function destinationLabel(to, classes, from) {
  if (to === GRADUATE) return "Graduate";
  if (to === STAY) return from ? `Stay in ${from}` : "Stay";
  return classes.find((c) => c.id === to)?.name || "—";
}

function DestinationSelect({ id, label, value, onChange, classes, from, emptyLabel }) {
  return (
    <select
      id={id}
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className="min-h-[40px] w-full rounded-lg border border-gray-300 p-2 text-sm"
    >
      <option value="">{emptyLabel}</option>
      {classes
        .filter((c) => c.id !== from?.id)
        .map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      <option value={STAY}>{from ? `Stay in ${from.name}` : "Stay"}</option>
      <option value={GRADUATE}>Graduate (leaves the school)</option>
    </select>
  );
}

function LastRun({ run, onUndone }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const undo = async () => {
    setBusy(true);
    setError("");
    try {
      await onUndone(run);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="rounded-lg border bg-gray-50 p-3 text-sm text-gray-700">
      <p>
        <span className="font-medium">Last promotion: {run.session}</span>
        {run.created_at && <> on {new Date(run.created_at).toLocaleDateString()}</>}
        {run.created_by_name && <> by {run.created_by_name}</>}. {run.promoted} promoted, {run.stayed} kept back,{" "}
        {run.graduated} graduated.
      </p>
      <button
        type="button"
        onClick={undo}
        disabled={busy}
        className="mt-2 inline-flex min-h-[36px] items-center gap-1 rounded-lg border bg-white px-3 text-gray-700 hover:bg-gray-100 disabled:opacity-50"
      >
        <Undo2 className="h-4 w-4" aria-hidden="true" /> {busy ? "Undoing…" : `Undo the ${run.session} promotion`}
      </button>
      {error && (
        <p role="alert" className="mt-2 rounded-lg bg-red-50 p-2 text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * Promote the whole school at the end of a session, e.g. 2025/2026: every
 * class goes to its next class (JSS1A → JSS2A), the last class graduates,
 * and single pupils can be kept back or sent elsewhere. Everyone moves at
 * once, so no one is moved twice. The session is closed, so its broadsheets
 * and report cards keep its classes. The last promotion can be undone while
 * nothing has changed since. `onDone` runs after a promotion or an undo.
 */
export default function PromotionWizard({ onClose, onDone }) {
  const baseId = useId();
  const titleId = `${baseId}-title`;
  const now = currentSession();
  const [step, setStep] = useState("session");
  const [session, setSession] = useState(now);
  const [runs, setRuns] = useState([]);
  const [preview, setPreview] = useState(null);
  const [plan, setPlan] = useState({});
  const [exceptions, setExceptions] = useState({});
  const [open, setOpen] = useState({});
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    promotionApi
      .runs()
      .then((list) => active && setRuns(list))
      .catch(() => active && setRuns([]));
    return () => {
      active = false;
    };
  }, []);

  const lastRun = runs.find((r) => !r.undone_at);
  const classes = useMemo(() => preview?.classes || [], [preview]);
  const withPupils = classes.filter((c) => c.student_count > 0);
  const counts = useMemo(() => planCounts(classes, plan, exceptions), [classes, plan, exceptions]);
  const missing = withPupils.filter((c) => !plan[c.id]);

  const loadPreview = async () => {
    setBusy(true);
    setError("");
    try {
      const data = await promotionApi.preview(session);
      if (data.closed) {
        setError(`${session} has already been promoted. Undo that promotion first to run it again.`);
        return;
      }
      setPreview(data);
      setPlan(Object.fromEntries(data.classes.map((c) => [c.id, c.suggested || ""])));
      setExceptions({});
      setStep("classes");
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const promote = async () => {
    setBusy(true);
    setError("");
    try {
      const run = await promotionApi.promote({
        session,
        classes: withPupils.map((c) => ({ class_id: c.id, to: plan[c.id] })),
        students: Object.entries(exceptions)
          .filter(([, to]) => to)
          .map(([student_id, to]) => ({ student_id, to })),
      });
      setResult(run);
      setStep("done");
      onDone?.();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const undo = async (run) => {
    await promotionApi.undo(run.id);
    setRuns((list) => list.map((r) => (r.id === run.id ? { ...r, undone_at: new Date().toISOString() } : r)));
    setResult((current) => (current?.id === run.id ? { ...current, undone: true } : current));
    onDone?.();
  };

  const exceptionCount = Object.values(exceptions).filter(Boolean).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-xl bg-white shadow-2xl"
      >
        <div className="border-b p-5">
          <h3 id={titleId} className="flex items-center gap-2 text-xl font-semibold text-gray-800">
            <GraduationCap className="h-5 w-5 text-indigo-600" aria-hidden="true" /> Promote students
          </h3>
          <p className="mt-1 text-sm text-gray-600">
            {step === "session" && "Move every class up at the end of a session, in one go."}
            {step === "classes" && `Where each class goes after ${session}. Open a class to keep a pupil back or send them elsewhere.`}
            {step === "review" && "Check the plan, then promote."}
            {step === "done" && (result?.undone ? "The promotion was undone." : "Done.")}
          </p>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {step === "session" && (
            <>
              <div>
                <label htmlFor={`${baseId}-session`} className="mb-1 block text-sm font-medium text-gray-700">
                  Session that is ending
                </label>
                <select
                  id={`${baseId}-session`}
                  value={session}
                  onChange={(event) => setSession(event.target.value)}
                  className="min-h-[44px] w-full max-w-xs rounded-lg border border-gray-300 p-2.5"
                >
                  {[now, previousSession(now)].map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-sm text-gray-600">
                  Its broadsheets and report cards keep this year&apos;s classes after everyone moves up.
                </p>
              </div>
              {lastRun && <LastRun run={lastRun} onUndone={undo} />}
            </>
          )}

          {step === "classes" && (
            <>
              {preview.warnings.length > 0 && (
                <ul className="space-y-1 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                  {preview.warnings.map((w, i) => (
                    <li key={`${w.kind}-${w.student_id}-${i}`} className="flex gap-2">
                      <AlertTriangle className="mt-0.5 h-4 w-4 flex-none" aria-hidden="true" /> {w.message}
                    </li>
                  ))}
                </ul>
              )}
              {withPupils.length === 0 ? (
                <p className="py-6 text-center text-gray-500">No class has pupils to promote.</p>
              ) : (
                <table className="min-w-full divide-y divide-gray-200 text-sm">
                  <thead className="bg-gray-50">
                    <tr>
                      <th scope="col" className="px-3 py-2 text-left font-semibold text-gray-600">Class</th>
                      <th scope="col" className="px-3 py-2 text-left font-semibold text-gray-600">Pupils</th>
                      <th scope="col" className="px-3 py-2 text-left font-semibold text-gray-600">Moves to</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {withPupils.map((c) => (
                      <Fragment key={c.id}>
                        <tr>
                          <td className="px-3 py-2 font-medium text-gray-900">{c.name}</td>
                          <td className="px-3 py-2">
                            <button
                              type="button"
                              aria-expanded={Boolean(open[c.id])}
                              onClick={() => setOpen((o) => ({ ...o, [c.id]: !o[c.id] }))}
                              className="inline-flex items-center gap-1 text-indigo-700 hover:underline"
                            >
                              {open[c.id] ? <ChevronDown className="h-4 w-4" aria-hidden="true" /> : <ChevronRight className="h-4 w-4" aria-hidden="true" />}
                              {plural(c.student_count, "pupil")}
                            </button>
                          </td>
                          <td className="px-3 py-2">
                            <DestinationSelect
                              label={`${c.name} moves to`}
                              value={plan[c.id] || ""}
                              onChange={(to) => setPlan((p) => ({ ...p, [c.id]: to }))}
                              classes={classes}
                              from={c}
                              emptyLabel="Choose…"
                            />
                          </td>
                        </tr>
                        {open[c.id] && (
                          <tr>
                            <td colSpan={3} className="bg-gray-50 px-3 py-2">
                              <ul className="space-y-2">
                                {c.students.map((s) => (
                                  <li key={s.student_id} className="grid grid-cols-1 items-center gap-2 sm:grid-cols-2">
                                    <span>{s.student_name}</span>
                                    <DestinationSelect
                                      label={`Where ${s.student_name} goes`}
                                      value={exceptions[s.student_id] || ""}
                                      onChange={(to) => setExceptions((e) => ({ ...e, [s.student_id]: to }))}
                                      classes={classes}
                                      from={c}
                                      emptyLabel={`With the class (${destinationLabel(plan[c.id], classes, c.name)})`}
                                    />
                                  </li>
                                ))}
                              </ul>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    ))}
                  </tbody>
                </table>
              )}
              {missing.length > 0 && (
                <p className="text-sm text-gray-600">
                  Choose where these go: {missing.map((c) => c.name).join(", ")}.
                </p>
              )}
            </>
          )}

          {step === "review" && (
            <>
              <dl className="grid grid-cols-3 gap-3 text-center">
                {[
                  ["Move up", counts.promoted],
                  ["Kept back", counts.stayed],
                  ["Graduate", counts.graduated],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-lg border p-3">
                    <dt className="text-sm text-gray-600">{label}</dt>
                    <dd className="text-2xl font-bold text-gray-900">{value}</dd>
                  </div>
                ))}
              </dl>
              <ul className="space-y-1 text-sm text-gray-700">
                {withPupils.map((c) => (
                  <li key={c.id}>
                    <span className="font-medium">{c.name}</span> ({c.student_count}) →{" "}
                    {destinationLabel(plan[c.id], classes, c.name)}
                  </li>
                ))}
              </ul>
              {exceptionCount > 0 && (
                <p className="text-sm text-gray-700">{plural(exceptionCount, "pupil")} with their own destination.</p>
              )}
              <p className="rounded-lg bg-indigo-50 p-3 text-sm text-indigo-900">
                This closes {session}: its broadsheets and report cards keep its classes. Graduates leave every class
                but can still sign in to see their report cards. You can undo this while nothing has changed since.
              </p>
            </>
          )}

          {step === "done" && result && (
            <>
              <p role="status" className="rounded-lg bg-green-50 p-3 text-sm text-green-800">
                {result.undone
                  ? `The ${result.session} promotion was undone; ${result.session} is open again.`
                  : result.message || `${result.promoted} promoted, ${result.stayed} kept back, ${result.graduated} graduated.`}
              </p>
              {!result.undone && <LastRun run={result} onUndone={undo} />}
            </>
          )}

          {error && (
            <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
              {error}
            </p>
          )}
        </div>

        <div className="flex flex-col-reverse gap-3 border-t p-5 sm:flex-row sm:justify-end">
          {step === "done" ? (
            <button type="button" onClick={onClose} className="min-h-[44px] rounded-lg bg-indigo-600 px-4 text-white hover:bg-indigo-700">
              Close
            </button>
          ) : (
            <>
              <button type="button" onClick={onClose} className="min-h-[44px] rounded-lg bg-gray-200 px-4 text-gray-700 hover:bg-gray-300">
                Cancel
              </button>
              {step !== "session" && (
                <button
                  type="button"
                  onClick={() => {
                    setError("");
                    setStep(step === "review" ? "classes" : "session");
                  }}
                  className="min-h-[44px] rounded-lg border px-4 text-gray-700 hover:bg-gray-50"
                >
                  Back
                </button>
              )}
              {step === "session" && (
                <button type="button" onClick={loadPreview} disabled={busy} className="min-h-[44px] rounded-lg bg-indigo-600 px-4 text-white hover:bg-indigo-700 disabled:opacity-50">
                  {busy ? "Loading…" : "Continue"}
                </button>
              )}
              {step === "classes" && (
                <button
                  type="button"
                  onClick={() => setStep("review")}
                  disabled={missing.length > 0 || withPupils.length === 0}
                  className="min-h-[44px] rounded-lg bg-indigo-600 px-4 text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Review
                </button>
              )}
              {step === "review" && (
                <button type="button" onClick={promote} disabled={busy} className="min-h-[44px] rounded-lg bg-indigo-600 px-4 text-white hover:bg-indigo-700 disabled:opacity-50">
                  {busy ? "Promoting…" : `Promote ${plural(counts.promoted + counts.stayed + counts.graduated, "pupil")}`}
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
