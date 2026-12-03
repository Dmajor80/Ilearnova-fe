const plural = (count) => `${count} ${count === 1 ? "student" : "students"}`;

/**
 * A class subject's own students (they take it through the class), with
 * Remove for anyone who does not take it (e.g. a JSS1A pupil who takes IRK
 * instead of JSS1A's CRK: they stay in the class), and the ones removed so
 * far with Add back.
 */
export default function ClassMembersSection({
  subjectName,
  className,
  members,
  optedOut,
  nameOf,
  busyId,
  loading,
  onRemove,
  onRestore,
}) {
  return (
    <section aria-labelledby="class-members-heading" className="mb-4">
      <h4 id="class-members-heading" className="mb-1 font-semibold text-gray-800">
        From {className} ({members.length})
      </h4>
      <p className="mb-2 text-xs text-gray-500">
        Remove anyone in {className} who doesn't take {subjectName}. They stay in the class.
      </p>
      <ul aria-label={`Students from ${className}`} className="max-h-60 divide-y overflow-y-auto rounded-lg border">
        {members.map((student) => (
          <li key={student.id} className="flex items-center justify-between gap-2 p-3">
            <p className="min-w-0 truncate font-medium text-gray-800">{nameOf(student)}</p>
            <button
              type="button"
              onClick={() => onRemove(student)}
              disabled={busyId === student.id}
              aria-label={`Remove ${nameOf(student)} from ${subjectName}`}
              className="rounded-lg border px-3 py-1 text-sm text-red-700 hover:bg-red-50 disabled:opacity-50"
            >
              Remove
            </button>
          </li>
        ))}
        {!loading && members.length === 0 && (
          <li className="p-3 text-sm text-gray-500">No students from {className} take it.</li>
        )}
      </ul>

      {optedOut.length > 0 && (
        <>
          <h4 id="opted-out-heading" className="mb-1 mt-4 font-semibold text-gray-800">
            Not taking {subjectName} ({plural(optedOut.length)})
          </h4>
          <ul aria-labelledby="opted-out-heading" className="divide-y rounded-lg border bg-gray-50">
            {optedOut.map((student) => (
              <li key={student.id} className="flex items-center justify-between gap-2 p-3">
                <p className="min-w-0 truncate text-gray-700">{nameOf(student)}</p>
                <button
                  type="button"
                  onClick={() => onRestore(student)}
                  disabled={busyId === student.id}
                  aria-label={`Add ${nameOf(student)} back to ${subjectName}`}
                  className="rounded-lg border bg-white px-3 py-1 text-sm text-indigo-700 hover:bg-indigo-50 disabled:opacity-50"
                >
                  Add back
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
