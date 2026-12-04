import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/* The per-subject question bank page, for teachers and school admins. */

vi.mock("@/api/baseClient", () => ({
  http: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), del: vi.fn() },
}));
vi.mock("@/lib/apiHelpers", async (importOriginal) => ({
  ...(await importOriginal()),
  saveBlob: vi.fn(),
}));

import { http } from "@/api/baseClient";
import { saveBlob } from "@/lib/apiHelpers";
import QuestionBank from "../QuestionBank";

const TEACHER_BANK = "/api/teacher/question-bank/";
const ADMIN_BANK = "/api/admin/school/question-bank/";
const MATHS = { id: "ma", name: "Mathematics", class_id: "c1", class_name: "JSS1A" };
const FRENCH = { id: "fr", name: "French", class_id: null, class_name: null };

const Q_ADD = {
  id: "q1", subject: "ma", subject_name: "Mathematics", class_name: "JSS1A",
  question_text: "What is 2 + 2?", question_type: "mcq", marks: 2, explanation: "",
  options: [{ option_text: "3", is_correct: false }, { option_text: "4", is_correct: true }],
  created_by_name: "Ms Ada",
};
const Q_VERB = {
  id: "q2", subject: "fr", subject_name: "French", class_name: null,
  question_text: "Translate 'house'", question_type: "short_answer", marks: 1, explanation: "",
  options: [{ option_text: "maison", is_correct: true }, { option_text: "la maison", is_correct: true }],
};

const listed = (questions) => ({ success: true, data: { questions, count: questions.length } });
const bankCalls = () => http.get.mock.calls.filter(([url]) => url === TEACHER_BANK);
const lastBankParams = () => bankCalls().at(-1)?.[1]?.params;

let bank;
beforeEach(() => {
  bank = [Q_ADD, Q_VERB];
  http.get.mockImplementation((url, opts) => {
    if (url === "/api/teacher/subjects/") return Promise.resolve({ success: true, data: [MATHS, FRENCH] });
    if (url === "/api/admin/school/subjects/") return Promise.resolve({ success: true, data: { subjects: [MATHS, FRENCH] } });
    if (url === TEACHER_BANK || url === ADMIN_BANK) {
      const subject = opts?.params?.subject_id;
      return Promise.resolve(listed(subject ? bank.filter((q) => q.subject === subject) : bank));
    }
    if (url.endsWith("template/")) return Promise.resolve(new Blob(["x"]));
    return Promise.reject(new Error(`unexpected ${url}`));
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const list = () => screen.findByRole("list", { name: "Bank questions" });

describe("QuestionBank", () => {
  it("pages through a large bank, 20 at a time", async () => {
    const many = Array.from({ length: 25 }, (_, n) => ({ ...Q_ADD, id: `q${n}`, question_text: `Question ${n + 1}` }));
    http.get.mockImplementation((url, opts) => {
      if (url === "/api/teacher/subjects/") return Promise.resolve({ success: true, data: [MATHS, FRENCH] });
      if (url === TEACHER_BANK) {
        const page = opts?.params?.page || 1;
        const size = opts?.params?.page_size || 20;
        return Promise.resolve({
          success: true,
          data: {
            questions: many.slice((page - 1) * size, page * size),
            count: many.length,
            pagination: { page, limit: size, total: many.length, pages: 2, has_next: page < 2, has_prev: page > 1 },
          },
        });
      }
      return Promise.reject(new Error(`unexpected ${url}`));
    });
    render(<QuestionBank role="teacher" />);
    expect(await screen.findByText("Question 1")).toBeTruthy();
    expect(screen.getByText("25 questions")).toBeTruthy();
    expect(screen.getByText("Page 1 of 2")).toBeTruthy();
    expect(lastBankParams()).toEqual(expect.objectContaining({ page: 1, page_size: 20 }));

    fireEvent.click(screen.getByRole("button", { name: /Next/ }));
    expect(await screen.findByText("Question 21")).toBeTruthy();
    expect(screen.queryByText("Question 1")).toBeNull();
    expect(lastBankParams()).toEqual(expect.objectContaining({ page: 2 }));
  });

  it("lists questions with subject, type, marks and the correct options marked", async () => {
    render(<QuestionBank role="teacher" />);
    const questions = await list();
    expect(within(questions).getByText("What is 2 + 2?")).toBeTruthy();
    expect(within(questions).getByText("Mathematics — JSS1A · Multiple choice (one answer) · 2 marks")).toBeTruthy();
    expect(within(questions).getByText("(correct)").closest("li").textContent).toContain("B. 4");
    expect(within(questions).getByText("Accepted answers: maison | la maison")).toBeTruthy();
    expect(within(questions).getByText("French (no class) · Short answer · 1 mark")).toBeTruthy();
    expect(screen.getByText("2 questions")).toBeTruthy();
  });

  it("filters by subject, type and search on the server", async () => {
    render(<QuestionBank role="teacher" />);
    await list();
    await screen.findByRole("option", { name: "French (no class)" });

    fireEvent.change(screen.getByLabelText("Filter questions by subject"), { target: { value: "fr" } });
    await waitFor(() => expect(lastBankParams()).toEqual(expect.objectContaining({ subject_id: "fr" })));
    await waitFor(() => expect(screen.queryByText("What is 2 + 2?")).toBeNull());

    fireEvent.change(screen.getByLabelText("Filter questions by type"), { target: { value: "short_answer" } });
    await waitFor(() => expect(lastBankParams()).toEqual(expect.objectContaining({ subject_id: "fr", question_type: "short_answer" })));

    fireEvent.change(screen.getByLabelText("Search questions"), { target: { value: "house" } });
    await waitFor(() => expect(lastBankParams()).toEqual(expect.objectContaining({ search: "house" })));
  });

  it("uses the admin API and the school's subjects for a school admin", async () => {
    render(<QuestionBank role="admin" />);
    await list();
    expect(http.get).toHaveBeenCalledWith(ADMIN_BANK, expect.objectContaining({ auth: true }));
    expect(http.get).toHaveBeenCalledWith("/api/admin/school/subjects/", expect.anything());
    expect(await screen.findByRole("option", { name: "Mathematics — JSS1A" })).toBeTruthy();
  });

  it("adds a multiple-answer question", async () => {
    http.post.mockResolvedValue({ success: true, data: { ...Q_ADD, id: "q3" } });
    render(<QuestionBank role="teacher" />);
    await list();
    await screen.findByRole("option", { name: "French (no class)" });
    fireEvent.click(screen.getByRole("button", { name: "Add question" }));
    const form = screen.getByRole("form", { name: "Add question" });

    fireEvent.change(within(form).getByLabelText("Subject"), { target: { value: "ma" } });
    fireEvent.change(within(form).getByLabelText("Question type"), { target: { value: "mcq_multi" } });
    fireEvent.change(within(form).getByLabelText("Marks"), { target: { value: "3" } });
    fireEvent.change(within(form).getByLabelText("Question text"), { target: { value: "Which are even?" } });
    ["2", "3", "4"].forEach((text, i) =>
      fireEvent.change(within(form).getByLabelText(`Option ${i + 1}`), { target: { value: text } })
    );
    fireEvent.click(within(form).getByLabelText("Option 1 is correct"));
    fireEvent.click(within(form).getByLabelText("Option 3 is correct"));
    fireEvent.click(within(form).getByRole("button", { name: "Save question" }));

    await waitFor(() => expect(http.post).toHaveBeenCalledWith(TEACHER_BANK, {
      subject: "ma",
      question_text: "Which are even?",
      question_type: "mcq_multi",
      marks: 3,
      explanation: "",
      options: [
        { option_text: "2", is_correct: true },
        { option_text: "3", is_correct: false },
        { option_text: "4", is_correct: true },
      ],
    }, { auth: true }));
    expect(await screen.findByText("Question added to the bank.")).toBeTruthy();
  });

  it("shows the server's reason when a question is refused", async () => {
    http.post.mockRejectedValue(Object.assign(new Error("Validation failed"), {
      status: 400, data: { field_errors: { marks: ["Ensure this value is greater than 0."] } },
    }));
    render(<QuestionBank role="teacher" />);
    await list();
    await screen.findByRole("option", { name: "French (no class)" });
    fireEvent.click(screen.getByRole("button", { name: "Add question" }));
    const form = screen.getByRole("form", { name: "Add question" });
    fireEvent.change(within(form).getByLabelText("Subject"), { target: { value: "fr" } });
    fireEvent.change(within(form).getByLabelText("Question type"), { target: { value: "essay" } });
    fireEvent.change(within(form).getByLabelText("Question text"), { target: { value: "Describe your school." } });
    fireEvent.click(within(form).getByRole("button", { name: "Save question" }));
    expect((await within(form).findByRole("alert")).textContent).toBe("Marks: Ensure this value is greater than 0.");
    expect(http.post.mock.calls[0][1].options).toEqual([]);
  });

  it("deletes a question after an inline confirm", async () => {
    http.del.mockResolvedValue("");
    render(<QuestionBank role="teacher" />);
    await list();
    fireEvent.click(screen.getByRole("button", { name: "Actions for question: What is 2 + 2?" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Delete" }));
    expect(screen.getByText("Delete this question?")).toBeTruthy();
    expect(http.del).not.toHaveBeenCalled();
    bank = [Q_VERB];
    fireEvent.click(screen.getByRole("button", { name: "Yes, delete" }));
    await waitFor(() => expect(http.del).toHaveBeenCalledWith(`${TEACHER_BANK}q1/`, { auth: true }));
    expect(await screen.findByText("Question deleted.")).toBeTruthy();
    await waitFor(() => expect(screen.queryByText("What is 2 + 2?")).toBeNull());
  });

  it("downloads the CSV, Excel and Word templates", async () => {
    render(<QuestionBank role="teacher" />);
    await list();
    fireEvent.click(screen.getByRole("button", { name: "Word template" }));
    await waitFor(() => expect(saveBlob).toHaveBeenCalledWith(expect.any(Blob), "question-bank-template.docx"));
    expect(http.get).toHaveBeenCalledWith(`${TEACHER_BANK}template/`, {
      auth: true, params: { file_format: "docx" }, responseType: "blob",
    });
    fireEvent.click(screen.getByRole("button", { name: "Excel template" }));
    await waitFor(() => expect(saveBlob).toHaveBeenCalledWith(expect.any(Blob), "question-bank-template.xlsx"));
    fireEvent.click(screen.getByRole("button", { name: "CSV template" }));
    await waitFor(() => expect(saveBlob).toHaveBeenCalledWith(expect.any(Blob), "question-bank-template.csv"));
  });

  describe("uploading a file", () => {
    const FILE = new File(["question_text,question_type\n"], "maths.csv", { type: "text/csv" });

    const openUpload = async () => {
      render(<QuestionBank role="teacher" />);
      await list();
      await screen.findByRole("option", { name: "French (no class)" });
      fireEvent.click(screen.getByRole("button", { name: "Upload file" }));
      const panel = screen.getByRole("region", { name: "Upload questions" });
      fireEvent.change(within(panel).getByLabelText("Subject for these questions"), { target: { value: "ma" } });
      fireEvent.change(within(panel).getByLabelText(/^File/), { target: { files: [FILE] } });
      return panel;
    };

    const sentForm = () => {
      const [url, form, opts] = http.post.mock.calls.at(-1);
      return { url, opts, subject: form.get("subject"), file: form.get("file"), dryRun: form.get("dry_run") };
    };

    it("checks a file without saving and previews the parsed questions", async () => {
      http.post.mockResolvedValue({ success: true, data: { created: 0, questions: [Q_ADD, { ...Q_ADD, question_text: "What is 3 + 3?", marks: 1 }] } });
      const panel = await openUpload();
      expect(within(panel).getByText(/How to lay out the file/)).toBeTruthy();
      fireEvent.click(within(panel).getByRole("button", { name: "Check file" }));

      expect((await within(panel).findByRole("status")).textContent).toBe(
        "The file looks good: 2 questions (3 marks) will be added. Nothing has been saved yet."
      );
      const preview = within(panel).getByRole("list", { name: "Questions in the file" });
      expect(within(preview).getByText("2. What is 3 + 3?")).toBeTruthy();
      expect(sentForm()).toEqual({ url: `${TEACHER_BANK}upload/`, opts: { auth: true }, subject: "ma", file: FILE, dryRun: "true" });
    });

    it("lists each question's problems when the file is refused", async () => {
      http.post.mockRejectedValue(Object.assign(new Error("Validation failed"), {
        status: 400,
        data: {
          error: "Validation failed",
          field_errors: { rows: { "3": ["Answer must be one of the option letters."], "1": ["Question text is required.", "Marks must be a number."] } },
        },
      }));
      const panel = await openUpload();
      fireEvent.click(within(panel).getByRole("button", { name: "Upload" }));

      const alert = await within(panel).findByRole("alert");
      expect(alert.textContent).toContain("Nothing was saved.");
      expect(within(alert).getAllByRole("listitem").map((li) => li.textContent)).toEqual([
        "Question 1: Question text is required.; Marks must be a number.",
        "Question 3: Answer must be one of the option letters.",
      ]);
      expect(sentForm().dryRun).toBeNull();
    });

    it("uploads the file, reports how many were added and reloads the bank", async () => {
      http.post.mockResolvedValue({ success: true, data: { created: 2, questions: [Q_ADD, Q_ADD] } });
      const panel = await openUpload();
      const before = bankCalls().length;
      fireEvent.click(within(panel).getByRole("button", { name: "Upload" }));

      expect(await screen.findByText("2 questions added to the bank.")).toBeTruthy();
      expect(screen.queryByRole("region", { name: "Upload questions" })).toBeNull();
      expect(bankCalls().length).toBeGreaterThan(before);
      expect(sentForm()).toEqual(expect.objectContaining({ subject: "ma", file: FILE, dryRun: null }));
    });

    it("refuses a file over 2 MB before sending it", async () => {
      const panel = await openUpload();
      const big = new File(["x"], "big.pdf", { type: "application/pdf" });
      Object.defineProperty(big, "size", { value: 3 * 1024 * 1024 });
      fireEvent.change(within(panel).getByLabelText(/^File/), { target: { files: [big] } });
      expect((await within(panel).findByRole("alert")).textContent).toContain("larger than 2 MB");
      fireEvent.click(within(panel).getByRole("button", { name: "Upload" }));
      expect(http.post).not.toHaveBeenCalled();
    });
  });
});
