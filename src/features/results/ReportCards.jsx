import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { resultsApi } from "@/api/resultsApi";
import { apiErrorDetails, averageText, fmt, safeName, saveBlob, scoreColumns } from "./resultsUtils";
import { TableSkeleton } from "@/components/ui/Skeleton";

const COMMENTS = [
  { field: "class_teacher_comment", by: "class_teacher_name", label: "Class teacher's comment" },
  { field: "principal_comment", by: "principal_name", label: "Principal's comment" },
];

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function formatDate(iso) {
  if (!iso) return "";
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso));
  if (!match) return String(iso);
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!MONTHS[month - 1]) return String(iso);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}

function useOrgAssetUrl(organizationId, asset, enabled) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    if (!enabled || !organizationId) {
      setUrl(null);
      return undefined;
    }
    let active = true;
    let objectUrl = null;
    resultsApi
      .organizationAsset(organizationId, asset)
      .then((blob) => {
        if (!active || !(blob instanceof Blob)) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch(() => active && setUrl(null));
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [organizationId, asset, enabled]);
  return url;
}

function ReportCard({ report, onDownload, downloading }) {
  const { headings, cells } = scoreColumns(report.subjects);
  const signatureUrl = useOrgAssetUrl(report.organization_id, "signature", Boolean(report.has_principal_signature));
  const stampUrl = useOrgAssetUrl(report.organization_id, "stamp", Boolean(report.has_school_stamp));
  const nextTermText = formatDate(report.next_term_begins);

  return (
    <article className="rounded-xl border bg-white p-4 shadow-sm md:p-6">
      <header className="flex flex-col justify-between gap-3 border-b pb-3 sm:flex-row sm:items-start">
        <div>
          <h3 className="text-lg font-semibold text-gray-900">
            {report.term_label}, {report.session}
          </h3>
          <p className="text-sm text-gray-600">
            {report.organization_name}
            {report.class_name ? ` · ${report.class_name}` : ""}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onDownload(report)}
          disabled={downloading}
          className="inline-flex items-center gap-2 self-start rounded-lg border px-3 py-2 text-sm font-medium hover:bg-gray-50 disabled:opacity-50"
        >
          <Download className="h-4 w-4" /> Download PDF
        </button>
      </header>

      <div className="mt-4 overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200 text-sm">
          <thead className="bg-gray-50">
            <tr>
              <th scope="col" className="px-3 py-2 text-left font-semibold text-gray-700">Subject</th>
              {headings.map((h) => (
                <th key={h} scope="col" className="whitespace-nowrap px-3 py-2 text-center font-semibold text-gray-700">{h}</th>
              ))}
              <th scope="col" className="px-3 py-2 text-center font-semibold text-gray-700">Total</th>
              <th scope="col" className="px-3 py-2 text-center font-semibold text-gray-700">%</th>
              <th scope="col" className="px-3 py-2 text-center font-semibold text-gray-700">Grade</th>
              <th scope="col" className="px-3 py-2 text-left font-semibold text-gray-700">Remark</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {report.subjects.map((s, i) => (
              <tr key={s.id}>
                <td className="px-3 py-2 font-medium text-gray-900">{s.subject_name}</td>
                {cells[i].map((cell, j) => (
                  <td key={headings[j]} className="whitespace-nowrap px-3 py-2 text-center text-gray-700">{cell}</td>
                ))}
                <td className="whitespace-nowrap px-3 py-2 text-center">
                  {fmt(s.total)}/{fmt(s.max_total)}
                </td>
                <td className="px-3 py-2 text-center">{fmt(s.percentage)}</td>
                <td className="px-3 py-2 text-center font-semibold">{s.grade}</td>
                <td className="px-3 py-2 text-gray-600">{s.remark}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg bg-slate-50 p-3">
          <dt className="text-xs text-gray-500">Subjects</dt>
          <dd className="text-lg font-semibold">{report.subject_count}</dd>
        </div>
        <div className="rounded-lg bg-slate-50 p-3">
          <dt className="text-xs text-gray-500">Total score</dt>
          <dd className="text-lg font-semibold">
            {fmt(report.total_score)} / {fmt(report.total_possible)}
          </dd>
        </div>
        <div className="rounded-lg bg-slate-50 p-3">
          <dt className="text-xs text-gray-500">Average</dt>
          <dd className="text-lg font-semibold">{averageText(report)}</dd>
        </div>
        <div className="rounded-lg bg-slate-50 p-3">
          <dt className="text-xs text-gray-500">Overall grade</dt>
          <dd className="text-lg font-semibold">
            {report.average_grade} <span className="text-sm font-normal text-gray-600">{report.average_remark}</span>
          </dd>
        </div>
      </dl>

      <dl className="mt-4 grid gap-3 sm:grid-cols-2">
        {COMMENTS.map(({ field, by, label }) => {
          const text = report[field];
          return (
            <div key={field} className="rounded-lg border p-3">
              <dt className="text-xs font-semibold uppercase tracking-wide text-gray-500">{label}</dt>
              {text ? (
                <>
                  <dd className="mt-1 whitespace-pre-line text-gray-800">{text}</dd>
                  {report[by] && <dd className="mt-1 text-xs text-gray-500">{report[by]}</dd>}
                </>
              ) : (
                <dd className="mt-1 text-sm text-gray-400">—</dd>
              )}
            </div>
          );
        })}
      </dl>

      <dl className="mt-4 grid gap-3 rounded-lg border bg-slate-50/60 p-3 text-sm sm:grid-cols-2">
        <div className="flex flex-wrap items-baseline gap-2">
          <dt className="font-semibold text-gray-700">Promoted to:</dt>
          <dd className="text-gray-900">
            {report.promoted_to ? (
              report.promoted_to
            ) : (
              <span className="inline-block min-w-[9rem] border-b border-gray-400 align-bottom" aria-label="Not specified" />
            )}
          </dd>
        </div>
        <div className="flex flex-wrap items-baseline gap-2">
          <dt className="font-semibold text-gray-700">Next term begins:</dt>
          <dd className="text-gray-900">
            {nextTermText ? (
              nextTermText
            ) : (
              <span className="inline-block min-w-[9rem] border-b border-gray-400 align-bottom" aria-label="Not specified" />
            )}
          </dd>
        </div>
      </dl>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col items-center justify-end rounded-lg border border-gray-200 p-4 text-center">
          <div className="flex h-16 w-full items-end justify-center">
            {signatureUrl ? (
              <img src={signatureUrl} alt="Principal's signature" className="max-h-16 object-contain" />
            ) : (
              <span className="sr-only">Space for principal&apos;s signature</span>
            )}
          </div>
          <div className="mt-2 w-48 border-t border-gray-400 pt-1 text-xs font-semibold uppercase tracking-wide text-gray-600">
            Principal&apos;s signature
          </div>
        </div>
        <div className="flex flex-col items-center justify-end rounded-lg border border-dashed border-gray-300 p-4 text-center">
          <div className="flex h-16 w-full items-center justify-center">
            {stampUrl ? (
              <img src={stampUrl} alt="School stamp" className="max-h-16 object-contain" />
            ) : (
              <span className="text-xs text-gray-400">Official stamp</span>
            )}
          </div>
          <div className="mt-2 pt-1 text-xs font-semibold uppercase tracking-wide text-gray-600">
            School stamp
          </div>
        </div>
      </div>
    </article>
  );
}

/**
 * Published report cards, newest term first. `childId` shows a parent's
 * child; without it, the signed-in student's own.
 */
export default function ReportCards({ childId, emptyText = "No results have been published yet." }) {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    (childId ? resultsApi.childReports(childId) : resultsApi.myReports())
      .then((data) => active && setReports(Array.isArray(data) ? data : []))
      .catch((err) => active && setError(apiErrorDetails(err).messages.join(" ")))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [childId]);

  const download = async (report) => {
    const period = {
      session: report.session,
      term: report.term,
      organization_id: report.organization_id,
    };
    setDownloading(true);
    try {
      const blob = childId
        ? await resultsApi.childReportCard(childId, period)
        : await resultsApi.myReportCard(period);
      saveBlob(blob, `report-card-${safeName(report.student_name, report.session, report.term)}.pdf`);
    } catch (err) {
      setError(apiErrorDetails(err).messages.join(" "));
    } finally {
      setDownloading(false);
    }
  };

  if (loading) return <TableSkeleton rows={5} columns={4} label="Loading results" />;

  return (
    <div className="space-y-4">
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>
      )}
      {reports.length ? (
        reports.map((report) => (
          <ReportCard
            key={`${report.organization_id}-${report.session}-${report.term}`}
            report={report}
            onDownload={download}
            downloading={downloading}
          />
        ))
      ) : (
        !error && <p className="rounded-xl bg-white p-6 text-center text-gray-500 shadow-sm">{emptyText}</p>
      )}
    </div>
  );
}
