import { describe, expect, it } from "vitest";
import { apiErrorDetails } from "../apiHelpers";

const fail = (data) => ({ message: "Validation failed", data });

describe("apiErrorDetails field labels", () => {
  it("shows a snake_case field as a plain label", () => {
    const { messages } = apiErrorDetails(
      fail({
        field_errors: {
          question_text: ["This field may not be blank."],
          passing_percentage: ["Ensure this value is less than or equal to 100."],
          marks: ["Ensure this value is greater than 0."],
        },
      }),
    );
    expect(messages).toEqual([
      "Question text: This field may not be blank.",
      "Passing percentage: Ensure this value is less than or equal to 100.",
      "Marks: Ensure this value is greater than 0.",
    ]);
  });

  it("keeps the special cases unchanged", () => {
    const { messages, rows } = apiErrorDetails(
      fail({
        field_errors: {
          rows: [{ 2: ["Score too high"] }],
          incomplete: ["Ada", "Tunde"],
          detail: ["Term is closed."],
        },
        non_field_errors: ["Nothing saved."],
      }),
    );
    expect(rows).toEqual({ 2: ["Score too high"] });
    expect(messages).toEqual(["Missing scores: Ada, Tunde", "Term is closed.", "Nothing saved."]);
  });
});
