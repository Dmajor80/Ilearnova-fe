/** The error box of the "add several at once" dialogs: "<Noun> N: message"
 * per row (see useBulkRows), then other reasons. */
export default function BulkProblems({ noun, rowErrors, messages }) {
  const problems = [
    ...Object.entries(rowErrors)
      .sort(([a], [b]) => Number(a) - Number(b))
      .map(([number, text]) => `${noun} ${number}: ${text}`),
    ...messages,
  ];
  if (!problems.length) return null;
  return (
    <div role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
      {problems.length === 1 ? (
        <p>{problems[0]}</p>
      ) : (
        <ul className="list-disc space-y-1 pl-5">
          {problems.map((text) => <li key={text}>{text}</li>)}
        </ul>
      )}
    </div>
  );
}
