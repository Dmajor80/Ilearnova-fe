import { useRef, useState } from "react";
import { apiErrorDetails, serverReasonOf } from "@/lib/apiHelpers";

/** Shared pieces of the "add several at once" dialogs (classes, subjects). */

export const teacherLabel = (teacher) =>
  teacher.full_name || teacher.name || teacher.email || "Teacher";

const textOf = (value) =>
  (Array.isArray(value) ? value.flat() : [value]).filter(Boolean).map(String).join(" ");

/**
 * A list of form rows, each with a stable `key`, plus the problems found on
 * them: `rowErrors` maps a 1-based row number to a message, `messages` are
 * reasons not tied to a row.
 */
export function useBulkRows(blankRow) {
  const nextKey = useRef(1);
  const make = (values = {}) => ({ ...blankRow, ...values, key: nextKey.current++ });
  const [rows, setRows] = useState(() => [make()]);
  const [rowErrors, setRowErrors] = useState({});
  const [messages, setMessages] = useState([]);

  const setProblems = (byRow = {}, general = []) => {
    setRowErrors(byRow);
    setMessages(general);
  };

  return {
    rows,
    rowErrors,
    messages,
    setProblems,
    setField: (key, field) => (event) =>
      setRows((current) => current.map((row) => (row.key === key ? { ...row, [field]: event.target.value } : row))),
    addRow: (values) => setRows((current) => [...current, make(values)]),
    removeRow: (key) => {
      setRows((current) => current.filter((row) => row.key !== key));
      setProblems();
    },
    /** Show why a save failed; understands errors wrapped by lib/errorHandler. */
    showFailure: (err) => {
      const original = err?.context?.originalError ?? err;
      const details = apiErrorDetails(original);
      const byRow = {};
      Object.entries(details.rows || {}).forEach(([number, value]) => {
        const text = textOf(value);
        if (text) byRow[number] = text;
      });
      const general = [...details.messages];
      if (!Object.keys(byRow).length && !general.length) {
        general.push(serverReasonOf(original) || "Something went wrong. Please try again.");
      }
      setProblems(byRow, general);
    },
  };
}
