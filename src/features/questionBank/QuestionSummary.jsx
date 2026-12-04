import { Check } from "lucide-react";
import { TEXT_ANSWER_TYPES, marksLabel, questionSubjectLabel, typeLabel } from "./questionBankUtils";

/** One question: text, subject, type, marks and its options with the correct ones marked. */
export default function QuestionSummary({ question, number, showSubject = true }) {
  const options = Array.isArray(question.options) ? question.options : [];
  const textAnswers = TEXT_ANSWER_TYPES.includes(question.question_type);
  const meta = [
    showSubject ? questionSubjectLabel(question) : "",
    typeLabel(question.question_type),
    marksLabel(question.marks),
  ].filter(Boolean);

  return (
    <div className="min-w-0">
      <p className="font-medium text-gray-900">
        {number != null ? `${number}. ` : ""}
        {question.question_text || "Question"}
      </p>
      <p className="mt-1 text-xs text-gray-500">{meta.join(" · ")}</p>
      {options.length > 0 && textAnswers && (
        <p className="mt-2 text-sm text-gray-700">
          Accepted answers: {options.map((option) => option.option_text).join(" | ")}
        </p>
      )}
      {options.length > 0 && !textAnswers && (
        <ul className="mt-2 space-y-1 text-sm" aria-label="Options">
          {options.map((option, index) => (
            <li
              key={option.id || index}
              className={`flex items-center gap-2 ${option.is_correct ? "font-medium text-green-700" : "text-gray-600"}`}
            >
              <span className="w-4 shrink-0" aria-hidden="true">{option.is_correct ? <Check size={14} /> : null}</span>
              <span>
                {String.fromCharCode(65 + index)}. {option.option_text}
                {option.is_correct && <span className="sr-only"> (correct)</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
      {question.explanation && <p className="mt-2 text-xs text-gray-500">Explanation: {question.explanation}</p>}
    </div>
  );
}
