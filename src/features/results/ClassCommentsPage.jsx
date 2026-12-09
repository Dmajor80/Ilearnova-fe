import { useEffect, useMemo, useState } from "react";
import { resultsApi } from "@/api/resultsApi";
import { FormSkeleton, TableSkeleton } from "@/components/ui/Skeleton";
import ReportCardComments from "./ReportCardComments";
import { TERMS, apiErrorDetails, currentSession, sessionOptions } from "./resultsUtils";

/**
 * Dedicated Class Teacher Comments view for the teacher (and school admin)
 * dashboard. Lists every class the user can comment on (classes they lead as
 * class teacher, or all school classes for school admins), regardless of
 * whether they teach a subject in that class.
 */
export default function ClassCommentsPage() {
  const [classes, setClasses] = useState([]);
  const [classId, setClassId] = useState("");
  const [period, setPeriod] = useState({ session: currentSession(), term: "first" });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    resultsApi
      .myClasses()
      .then((list) => {
        if (!active) return;
        const commentable = (list || []).filter((c) => c.can_comment);
        setClasses(commentable);
        if (commentable.length) setClassId(String(commentable[0].id));
      })
      .catch((err) => active && setError(apiErrorDetails(err).messages.join(" ")))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  const selectedClass = useMemo(
    () => classes.find((c) => String(c.id) === String(classId)) || null,
    [classes, classId]
  );

  if (loading) {
    return (
      <section className="space-y-5 rounded-xl bg-white p-4 shadow-sm md:p-6">
        <FormSkeleton fields={3} label="Loading your classes" />
        <TableSkeleton rows={5} columns={4} label="Loading class comments" />
      </section>
    );
  }

  if (error) {
    return (
      <p role="alert" className="rounded-lg bg-red-50 p-4 text-sm text-red-800">
        {error}
      </p>
    );
  }

  if (!classes.length) {
    return (
      <section className="mx-auto max-w-2xl rounded-xl bg-white p-6 text-center shadow-sm">
        <h2 className="text-xl font-bold text-gray-900">Class comments</h2>
        <p className="mt-2 text-gray-600">
          You are not assigned as a class teacher for any class yet. Once your school admin assigns you to lead a class, all of your class&apos;s report card comments will be available here.
        </p>
      </section>
    );
  }

  return (
    <section className="space-y-5 rounded-xl bg-white p-4 shadow-sm md:p-6">
      <header className="flex flex-col gap-1 border-b pb-4">
        <h2 className="text-xl font-bold text-gray-900 sm:text-2xl">Class comments</h2>
        <p className="text-sm text-gray-600">
          Review every student&apos;s term results, write class teacher comments, and record promotion status for your class.
        </p>
      </header>

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="text-sm font-medium text-gray-700">
          Class
          <select
            value={classId}
            onChange={(e) => setClassId(e.target.value)}
            className="mt-1 w-full rounded-lg border px-3 py-2"
          >
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium text-gray-700">
          Session
          <select
            value={period.session}
            onChange={(e) => setPeriod((p) => ({ ...p, session: e.target.value }))}
            className="mt-1 w-full rounded-lg border px-3 py-2"
          >
            {sessionOptions().map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium text-gray-700">
          Term
          <select
            value={period.term}
            onChange={(e) => setPeriod((p) => ({ ...p, term: e.target.value }))}
            className="mt-1 w-full rounded-lg border px-3 py-2"
          >
            {TERMS.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {selectedClass && (
        <ReportCardComments
          key={selectedClass.id}
          classId={selectedClass.id}
          className={selectedClass.name}
          period={period}
          defaultExpanded
        />
      )}
    </section>
  );
}
