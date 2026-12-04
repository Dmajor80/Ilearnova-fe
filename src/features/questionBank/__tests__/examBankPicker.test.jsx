import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/* Bug: an exam created as "Published" failed with "Add at least one question
   before publishing." and neither exam form could attach any questions. Both
   forms now pick questions from the subject's bank and send question_ids. */

vi.mock("@/api/baseClient", () => ({
  http: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), del: vi.fn() },
}));

const MATHS = { id: "ma", name: "Mathematics", class_id: "c1", class_name: "JSS1A" };
const FRENCH = { id: "fr", name: "French", class_id: null, class_name: null };

const cbtApi = {
  exams: [], questions: [], attempts: [], selectedExam: null, loading: false, mutating: false, error: null,
  examPagination: null, questionPagination: null, attemptPagination: null,
  refreshExams: vi.fn(() => Promise.resolve()), fetchExam: vi.fn(), fetchQuestions: vi.fn(() => Promise.resolve()),
  fetchAttempts: vi.fn(() => Promise.resolve()), saveExam: vi.fn(() => Promise.resolve({})), removeExam: vi.fn()
};
vi.mock("@/hooks/teacher", () => ({
  useTeacherCbt: () => cbtApi,
  useTeacherSubjects: () => ({ subjects: [MATHS, FRENCH], loading: false, error: null, refreshData: vi.fn() }),
}));

import { http } from "@/api/baseClient";
import OrganizationExams from "@/features/organization/pages/OrganizationExams";
import TeacherCbt from "@/features/cbt/TeacherCbt";
import { ADMIN_GROUPS } from "@/features/organization/adminNav";

const bankQuestion = (id, text, marks, subject = "ma") => ({
  id, subject, subject_name: "Mathematics", class_name: "JSS1A", question_text: text,
  question_type: "mcq", marks, explanation: "",
  options: [{ option_text: "A", is_correct: true }, { option_text: "B", is_correct: false }],
});
const BANK = [bankQuestion("b1", "What is 2 + 2?", 2), bankQuestion("b2", "What is 5 x 3?", 3), bankQuestion("b3", "Name a prime", 1)];
// Like the server: the subject's questions, searched, one page.
const bankResponse = (params) => {
  const term = (params?.search || "").toLowerCase();
  const questions = (params?.subject_id === "ma" ? BANK : []).filter((q) => q.question_text.toLowerCase().includes(term));
  return { success: true, data: { questions, count: questions.length } };
};

beforeEach(() => {
  http.get.mockImplementation((url, opts) => {
    if (url === "/api/admin/school/exams/") return Promise.resolve({ success: true, data: { exams: [], pagination: null } });
    if (url === "/api/admin/school/subjects/") return Promise.resolve({ success: true, data: [MATHS, FRENCH] });
    if (url === "/api/admin/school/question-bank/" || url === "/api/teacher/question-bank/") {
      return Promise.resolve(bankResponse(opts?.params));
    }
    return Promise.reject(new Error(`unexpected ${url}`));
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const pick = (scope, name) => fireEvent.click(within(scope).getByRole("checkbox", { name: new RegExp(name.replace(/[+?]/g, "\\$&")) }));

describe("Admin exam form: questions from the bank", () => {
  it("puts the Question bank page next to Exams in the admin sidebar", () => {
    const academics = ADMIN_GROUPS.find((group) => group.tabs.some((tab) => tab.id === "exams"));
    expect(academics.tabs.map((tab) => tab.id).slice(0, 2)).toEqual(["exams", "question-bank"]);
  });

  const openCreate = async () => {
    render(<MemoryRouter><OrganizationExams /></MemoryRouter>);
    await screen.findByText("No exams found");
    fireEvent.click(screen.getByRole("button", { name: /New Exam/ }));
    const form = screen.getByRole("form", { name: "Create exam" });
    await within(form).findByRole("option", { name: "JSS1A · Mathematics" });
    return form;
  };

  it("creates a published exam with the picked bank questions as question_ids", async () => {
    http.post.mockResolvedValue({ success: true, data: { id: "e1" } });
    const form = await openCreate();
    expect(within(form).queryByText(/Questions are authored by teachers/)).toBeNull();
    expect(within(form).getByRole("link", { name: "Question bank" }).getAttribute("href")).toBe("/organization-dashboard/question-bank");

    fireEvent.change(within(form).getByLabelText("Title"), { target: { value: "Maths test" } });
    fireEvent.change(within(form).getByLabelText("Subject"), { target: { value: "ma" } });
    fireEvent.change(within(form).getByLabelText("Start time"), { target: { value: "2026-12-10T09:00" } });
    fireEvent.change(within(form).getByLabelText("End time"), { target: { value: "2026-12-10T10:00" } });
    fireEvent.change(within(form).getByLabelText("Status"), { target: { value: "published" } });

    const picker = await within(form).findByRole("list", { name: "Bank questions to add" });
    expect(within(picker).getAllByRole("checkbox")).toHaveLength(3);
    pick(picker, "What is 2 + 2?");
    pick(picker, "What is 5 x 3?");
    expect(within(form).getByText("2 selected · 5 marks")).toBeTruthy();

    fireEvent.change(within(form).getByLabelText("Search bank questions"), { target: { value: "prime" } });
    await waitFor(() => expect(within(picker).getAllByRole("checkbox")).toHaveLength(1));
    expect(http.get).toHaveBeenCalledWith("/api/admin/school/question-bank/", {
      auth: true,
      params: expect.objectContaining({ subject_id: "ma", search: "prime", page: 1 }),
    });
    // Ticks on questions the search hides still count.
    expect(within(form).getByText("2 selected · 5 marks")).toBeTruthy();

    fireEvent.click(within(form).getByRole("button", { name: "Save exam" }));
    await waitFor(() => expect(http.post).toHaveBeenCalledWith(
      "/api/admin/school/exams/",
      expect.objectContaining({ subject: "ma", status: "published", question_ids: ["b1", "b2"] }),
      { auth: true }
    ));
    expect(http.get).toHaveBeenCalledWith("/api/admin/school/question-bank/", {
      auth: true,
      params: expect.objectContaining({ subject_id: "ma", page: 1, page_size: 10 }),
    });
  });

  it("selects every question on the picker page at once, and clears them again", async () => {
    const form = await openCreate();
    fireEvent.change(within(form).getByLabelText("Subject"), { target: { value: "ma" } });
    const all = await within(form).findByRole("checkbox", { name: "Select all 3 on this page" });
    fireEvent.click(all);
    expect(within(form).getByText("3 selected · 6 marks")).toBeTruthy();
    expect(all.checked).toBe(true);
    pick(within(form).getByRole("list", { name: "Bank questions to add" }), "Name a prime");
    expect(all.checked).toBe(false);
    expect(all.indeterminate).toBe(true);
    fireEvent.click(all);
    fireEvent.click(all);
    expect(within(form).getByText("0 selected · 0 marks")).toBeTruthy();
  });

  it("opens the exam form as its own page, not over the list, with a way back", async () => {
    await openCreate();
    expect(screen.queryByText("Exam Management")).toBeNull();
    expect(document.querySelector(".fixed.inset-0")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Back to exams" }));
    expect(screen.queryByRole("form", { name: "Create exam" })).toBeNull();
    expect(await screen.findByText("Exam Management")).toBeTruthy();
  });

  it("keeps each exam's actions behind a ⋯ menu", async () => {
    const exam = { id: "e1", title: "Maths test", subject: "ma", subject_name: "Mathematics", class_name: "JSS1A", status: "draft", attempt_count: 0 };
    http.get.mockImplementation((url, opts) => {
      if (url === "/api/admin/school/exams/") return Promise.resolve({ success: true, data: { exams: [exam], pagination: null } });
      if (url === "/api/admin/school/exams/e1/") return Promise.resolve({ success: true, data: { ...exam, questions: [] } });
      if (url === "/api/admin/school/subjects/") return Promise.resolve({ success: true, data: [MATHS] });
      return Promise.resolve(bankResponse(opts?.params));
    });
    render(<MemoryRouter><OrganizationExams /></MemoryRouter>);
    await screen.findByText("Maths test");
    expect(screen.queryByRole("button", { name: /Edit Maths test/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Actions for Maths test" }));
    const menu = screen.getByRole("menu");
    expect(within(menu).getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["View results", "Edit", "Delete"]);
    fireEvent.click(within(menu).getByRole("menuitem", { name: "Edit" }));
    expect(await screen.findByRole("form", { name: "Edit exam" })).toBeTruthy();
  });

  describe("fitting the exams list to the space it has", () => {
    const exam = {
      id: "e1", title: "Maths test", subject: "ma", subject_name: "Mathematics", class_name: "JSS1A", status: "published",
      attempt_count: 0, duration_minutes: 60, start_time: "2026-12-10T09:00:00", end_time: "2026-12-10T10:00:00",
    };
    let boxWidth;
    beforeEach(() => {
      http.get.mockImplementation((url) => {
        if (url === "/api/admin/school/exams/") return Promise.resolve({ success: true, data: { exams: [exam], pagination: null } });
        return Promise.resolve({ success: true, data: [MATHS] });
      });
      vi.stubGlobal("ResizeObserver", class {
        constructor(callback) { this.callback = callback; }
        observe() { this.callback([{ contentRect: { width: boxWidth } }]); }
        disconnect() {}
      });
    });
    afterEach(() => vi.unstubAllGlobals());

    it("shows a compact table when there is room: exam with its subject, a two-line schedule, a ⋯ menu", async () => {
      boxWidth = 950;
      render(<MemoryRouter><OrganizationExams /></MemoryRouter>);
      await screen.findByText("Maths test");
      expect(screen.getAllByRole("columnheader").map((th) => th.textContent)).toEqual(["Exam", "Status", "Schedule", "Attempts", "Actions"]);
      const cells = screen.getAllByRole("cell");
      expect(cells[0].textContent).toBe("Maths testMathematics · JSS1A");
      expect(cells[2].textContent).toMatch(/2026.*60 min$/);
      expect(screen.getByRole("button", { name: "Actions for Maths test" })).toBeTruthy();
    });

    it("shows each exam as a card when the box is narrow", async () => {
      boxWidth = 600;
      render(<MemoryRouter><OrganizationExams /></MemoryRouter>);
      const cards = await screen.findByRole("list", { name: "Exams" });
      expect(screen.queryByRole("table")).toBeNull();
      expect(within(cards).getByText("Maths test")).toBeTruthy();
      expect(within(cards).getByText("60 min · 0 attempts")).toBeTruthy();
      fireEvent.click(within(cards).getByRole("button", { name: "Actions for Maths test" }));
      expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["View results", "Edit", "Delete"]);
    });
  });

  it("says when the subject has no bank questions and links to the question bank", async () => {
    const form = await openCreate();
    fireEvent.change(within(form).getByLabelText("Subject"), { target: { value: "fr" } });
    expect(await within(form).findByText(/This subject has no questions in the question bank yet/)).toBeTruthy();
    expect(within(form).getByRole("link", { name: "Open the question bank" }).getAttribute("href")).toBe("/organization-dashboard/question-bank");
  });

  it("shows the server's reason in the form when publishing is refused", async () => {
    http.post.mockRejectedValue(Object.assign(new Error("Validation failed"), {
      status: 400, data: { non_field_errors: ["Add at least one question before publishing."] },
    }));
    const form = await openCreate();
    fireEvent.change(within(form).getByLabelText("Title"), { target: { value: "Maths test" } });
    fireEvent.change(within(form).getByLabelText("Subject"), { target: { value: "ma" } });
    fireEvent.change(within(form).getByLabelText("Start time"), { target: { value: "2026-12-10T09:00" } });
    fireEvent.change(within(form).getByLabelText("End time"), { target: { value: "2026-12-10T10:00" } });
    fireEvent.click(within(form).getByRole("button", { name: "Save exam" }));
    expect((await within(form).findByRole("alert")).textContent).toBe("Add at least one question before publishing.");
    expect(http.post.mock.calls[0][1]).not.toHaveProperty("question_ids");
  });
});

describe("Teacher CBT exam form: questions from the bank", () => {
  it("creates an exam with the picked bank questions as question_ids", async () => {
    const openBank = vi.fn();
    render(<TeacherCbt onOpenQuestionBank={openBank} />);
    fireEvent.click(screen.getByRole("button", { name: /create exam/i }));
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Weekly quiz" } });

    // The form starts on the first subject (Mathematics), which has bank questions.
    const picker = await screen.findByRole("list", { name: "Bank questions to add" });
    pick(picker, "Name a prime");
    expect(screen.getByText("1 selected · 1 marks")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Save exam" }));
    await waitFor(() => expect(cbtApi.saveExam).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Weekly quiz", subject: "ma", question_ids: ["b3"] }),
      undefined,
      expect.anything()
    ));
    expect(http.get).toHaveBeenCalledWith("/api/teacher/question-bank/", {
      auth: true,
      params: expect.objectContaining({ subject_id: "ma", page: 1, page_size: 10 }),
    });
  });

  it("says when the subject has no bank questions and opens the question bank tab", async () => {
    const openBank = vi.fn();
    render(<TeacherCbt onOpenQuestionBank={openBank} />);
    fireEvent.click(screen.getByRole("button", { name: /create exam/i }));
    await screen.findByRole("list", { name: "Bank questions to add" });
    fireEvent.change(screen.getByLabelText("Subject"), { target: { value: "fr" } });
    expect(await screen.findByText(/This subject has no questions in the question bank yet/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Open the question bank" }));
    expect(openBank).toHaveBeenCalled();
  });

  it("editing shows the exam's questions and adds only new bank questions", async () => {
    const exam = { id: "e1", title: "Weekly quiz", subject: "ma", subject_name: "Mathematics", status: "draft" };
    cbtApi.exams = [exam];
    cbtApi.fetchExam.mockResolvedValue({
      ...exam,
      questions: [{ id: "x1", question_text: "What is 2 + 2?", marks: 2, source_question: "b1" }],
    });
    try {
      render(<TeacherCbt />);
      fireEvent.click(screen.getByRole("button", { name: "Edit" }));
      const attached = await screen.findByRole("list", { name: "Questions already in this exam" });
      expect(within(attached).getByText("What is 2 + 2?")).toBeTruthy();

      const picker = await screen.findByRole("list", { name: "Bank questions to add" });
      const already = within(picker).getByRole("checkbox", { name: /What is 2 \+ 2\?/ });
      expect(already.disabled).toBe(true);
      expect(within(picker).getByText(/already in this exam/)).toBeTruthy();
      pick(picker, "What is 5 x 3?");

      fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
      await waitFor(() => expect(cbtApi.saveExam).toHaveBeenCalledWith(
        expect.objectContaining({ question_ids: ["b2"] }),
        "e1",
        expect.anything()
      ));
    } finally {
      cbtApi.exams = [];
    }
  });

  it("shows the server's reason when publishing is refused", async () => {
    cbtApi.saveExam.mockRejectedValueOnce(Object.assign(new Error("Failed"), {
      context: { originalError: { status: 400, data: { field_errors: { status: ["Add at least one question before publishing."] } } } },
    }));
    render(<TeacherCbt />);
    fireEvent.click(screen.getByRole("button", { name: /create exam/i }));
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Weekly quiz" } });
    fireEvent.click(screen.getByRole("button", { name: "Save exam" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Add at least one question before publishing.");
  });
});

describe("publish error wording", () => {
  it("shows the server's reason without the field name", async () => {
    const { apiErrorDetails } = await import("@/lib/apiHelpers");
    const error = { data: { field_errors: { status: ["Add at least one question before publishing."] } } };
    expect(apiErrorDetails(error).messages).toEqual(["Add at least one question before publishing."]);
  });
});
