import { useEffect, useState } from "react";
import { CheckCircle2, Download, Loader2, X, XCircle } from "lucide-react";
import {
  dismissJob,
  downloadJobFile,
  isDismissed,
  isFinished,
  progressPercent,
  progressText,
  restartJobStream,
  startJobStream,
  useJobs,
} from "@/lib/jobs/jobs";
import { AUTH_CHANGED_EVENT } from "@/api/auth";

// Jobs finished before this tab opened stay out of the tray.
const OPENED_AT = new Date().toISOString();

const visible = (job) =>
  !isDismissed(job.id) && (!isFinished(job) || String(job.finished_at || "") >= OPENED_AT);

function JobRow({ job }) {
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const percent = progressPercent(job);
  const finished = isFinished(job);
  const failed = job.status === "failed";

  const save = async () => {
    setSaving(true);
    setError("");
    try {
      await downloadJobFile(job);
    } catch {
      setError("Couldn't download the file. Try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <li className="rounded-lg border border-slate-200 bg-white p-3 shadow-sm">
      <div className="flex items-start gap-2">
        <span className="mt-0.5 shrink-0" aria-hidden="true">
          {!finished && <Loader2 className="h-4 w-4 animate-spin text-blue-600" />}
          {job.status === "succeeded" && <CheckCircle2 className="h-4 w-4 text-green-600" />}
          {failed && <XCircle className="h-4 w-4 text-red-600" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-slate-900">{job.label}</p>
          <p className={`text-xs ${failed ? "text-red-700" : "text-slate-600"}`}>
            {failed ? job.error?.message || "It didn't work." : finished ? "Done" : progressText(job)}
          </p>
        </div>
        {finished && (
          <button
            type="button"
            onClick={() => dismissJob(job.id)}
            aria-label={`Dismiss ${job.label}`}
            className="shrink-0 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
      {!finished && percent !== null && (
        <div
          role="progressbar"
          aria-label={`${job.label} progress`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100"
        >
          <div className="h-full rounded-full bg-blue-600 transition-[width]" style={{ width: `${percent}%` }} />
        </div>
      )}
      {job.status === "succeeded" && job.download_url && (
        <button
          type="button"
          onClick={save}
          disabled={saving}
          className="mt-2 inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" /> {saving ? "Downloading…" : `Download ${job.file_name || "file"}`}
        </button>
      )}
      {error && <p role="alert" className="mt-1 text-xs text-red-700">{error}</p>}
    </li>
  );
}

/**
 * Background jobs of this session (imports, deletes, exports) in the corner
 * of every page: progress while they run, then the outcome and any file to
 * download. Starts the job stream when signed in.
 */
export default function JobsTray() {
  const jobs = useJobs().filter(visible).slice(0, 5);

  useEffect(() => {
    startJobStream();
    window.addEventListener(AUTH_CHANGED_EVENT, restartJobStream);
    return () => window.removeEventListener(AUTH_CHANGED_EVENT, restartJobStream);
  }, []);

  if (!jobs.length) return null;
  return (
    <aside
      aria-label="Background tasks"
      className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom,0px))] right-4 z-40 w-[min(22rem,calc(100vw-2rem))]"
    >
      <ul aria-live="polite" className="space-y-2">
        {jobs.map((job) => (
          <JobRow key={job.id} job={job} />
        ))}
      </ul>
    </aside>
  );
}
