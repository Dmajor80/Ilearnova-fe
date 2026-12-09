import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/api/baseClient", () => ({
  http: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), del: vi.fn() },
}));

import { http } from "@/api/baseClient";
import TeacherResults from "../TeacherResults";

const MATHS = {
  id: "maths-1",
  name: "Maths",
  class_name: "JSS2A",
  components_source: "school",
  components: [
    { key: "ca_1", label: "CA 1", max: "50.00" },
    { key: "ca_2", label: "CA 2", max: "50.00" },
    { key: "exam", label: "Exam", max: "100.00" },
  ],
  total: "200.00",
};

const SHEET = {
  subject_id: "maths-1",
  subject_name: "Maths",
  class_name: "JSS2A",
  components: MATHS.components,
  total: "200.00",
  students: [
    { student_id: "ada", student_name: "Ada Obi", email: "ada@x.ng", result: null },
    { student_id: "bayo", student_name: "Bayo Ade", email: "bayo@x.ng", result: null },
  ],
};

const respond = (path) => {
  if (path === "/api/results/subjects/") return Promise.resolve({ success: true, data: [MATHS] });
  if (path === "/api/results/school/grading-policy/")
    return Promise.resolve({
      success: true,
      data: { grade_bands: [{ grade: "A", min: "70" }, { grade: "F", min: "0" }] },
    });
  if (path.endsWith("/scores/")) return Promise.resolve({ success: true, data: SHEET });
  return Promise.resolve({ success: true, data: {} });
};

beforeEach(() => {
  http.get.mockImplementation(respond);
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("TeacherResults", () => {
  it("shows the subject's components and a live total out of 200", async () => {
    render(<TeacherResults />);
    expect(await screen.findByText(/CA 1 \(50\) \+ CA 2 \(50\) \+ Exam \(100\) = 200/)).toBeTruthy();

    fireEvent.change(await screen.findByLabelText("Ada Obi CA 1"), { target: { value: "40" } });
    fireEvent.change(screen.getByLabelText("Ada Obi CA 2"), { target: { value: "35" } });
    fireEvent.change(screen.getByLabelText("Ada Obi Exam"), { target: { value: "75" } });

    const row = screen.getByLabelText("Ada Obi CA 1").closest("tr");
    expect(row.textContent).toContain("150"); // total
    expect(row.textContent).toContain("75"); // percent
    expect(row.textContent).toContain("A"); // preview grade
  });

  it("saves only the changed students", async () => {
    http.post.mockResolvedValue({ success: true, data: [] });
    render(<TeacherResults />);
    fireEvent.change(await screen.findByLabelText("Ada Obi CA 1"), { target: { value: "8" } });
    fireEvent.click(screen.getByRole("button", { name: /Save \(1\)/ }));

    await waitFor(() => expect(http.post).toHaveBeenCalled());
    const [path, body] = http.post.mock.calls[0];
    expect(path).toBe("/api/results/subjects/maths-1/scores/");
    expect(body.term).toBe("first");
    expect(body.results).toEqual([
      { student_id: "ada", scores: { ca_1: "8", ca_2: null, exam: null }, remark: "" },
    ]);
  });

  it("highlights the row the backend rejected", async () => {
    const error = new Error("Validation failed");
    error.status = 400;
    error.data = { field_errors: { rows: [{ 2: ["student is not enrolled in this subject's class"] }] } };
    http.post.mockRejectedValue(error);

    render(<TeacherResults />);
    fireEvent.change(await screen.findByLabelText("Ada Obi CA 1"), { target: { value: "8" } });
    fireEvent.change(screen.getByLabelText("Bayo Ade CA 1"), { target: { value: "9" } });
    fireEvent.click(screen.getByRole("button", { name: /Save \(2\)/ }));

    expect(await screen.findByText(/Nothing was saved/)).toBeTruthy();
    const bayoRow = screen.getByLabelText("Bayo Ade CA 1").closest("tr");
    expect(bayoRow.textContent).toContain("not enrolled");
  });

  it("does not blame the rows when the school is read-only", async () => {
    // Found clicking through a lapsed school: the message said "Fix the
    // highlighted rows" although nothing was highlighted.
    const error = new Error("Payment Required");
    error.status = 402;
    error.data = {
      success: false,
      code: "SUBSCRIPTION_READ_ONLY",
      error: "This school's subscription has expired, so it is read-only. An admin can renew it under Billing.",
    };
    http.post.mockRejectedValue(error);

    render(<TeacherResults />);
    fireEvent.change(await screen.findByLabelText("Ada Obi CA 1"), { target: { value: "8" } });
    fireEvent.click(screen.getByRole("button", { name: /Save \(1\)/ }));

    const alert = await screen.findByText(/subscription has expired/);
    expect(alert.closest('[role="alert"]').textContent).not.toMatch(/highlighted rows/);
  });

  it("tells the teacher an edited published result needs publishing again", async () => {
    const result = (published) => ({
      id: "r-ada",
      scores: { ca_1: "40", ca_2: "35", exam: "75" },
      remark: "",
      is_published: published,
    });
    let adaPublished = true;
    http.get.mockImplementation((path) =>
      path.endsWith("/scores/")
        ? Promise.resolve({
            success: true,
            data: {
              ...SHEET,
              students: [
                { ...SHEET.students[0], result: result(adaPublished) },
                { ...SHEET.students[1], result: { ...result(true), id: "r-bayo" } },
              ],
            },
          })
        : respond(path)
    );
    http.post.mockImplementation(() => {
      adaPublished = false; // the backend unpublished Ada's edited result
      return Promise.resolve({ success: true, message: "Saved 1 result(s).", unpublished: 1, data: [] });
    });

    render(<TeacherResults />);
    fireEvent.change(await screen.findByLabelText("Ada Obi CA 1"), { target: { value: "45" } });
    fireEvent.click(screen.getByRole("button", { name: /Save \(1\)/ }));

    expect(await screen.findByText(/won't see the change until you publish again/)).toBeTruthy();
    const adaRow = (await screen.findByLabelText("Ada Obi CA 1")).closest("tr");
    await waitFor(() => expect(adaRow.textContent).toContain("Edited, publish again"));
    expect(screen.getByLabelText("Bayo Ade CA 1").closest("tr").textContent).toContain("Published");
    expect(screen.getByText(/1 result is hidden from students and parents/)).toBeTruthy();
  });

  it("blocks saving a score above the component maximum", async () => {
    render(<TeacherResults />);
    fireEvent.change(await screen.findByLabelText("Ada Obi CA 1"), { target: { value: "51" } });
    expect(screen.getByRole("button", { name: /Save/ }).disabled).toBe(true);
  });

  it("explains when the teacher has no subjects", async () => {
    http.get.mockImplementation((path) =>
      path === "/api/results/subjects/" ? Promise.resolve({ success: true, data: [] }) : respond(path)
    );
    render(<TeacherResults />);
    expect(await screen.findByText(/not assigned to any subject/)).toBeTruthy();
  });

  it("lets staff delete the result of a student who no longer takes the subject", async () => {
    const result = { id: "res-musa", scores: { ca_1: "0" }, remark: "", is_published: false };
    const sheet = {
      ...SHEET,
      students: [
        { ...SHEET.students[0], takes_subject: true },
        { student_id: "musa", student_name: "Musa Bello", email: "m@x.ng", takes_subject: false, result },
      ],
    };
    http.get.mockImplementation((path) =>
      path.endsWith("/scores/") ? Promise.resolve({ success: true, data: sheet }) : respond(path)
    );
    http.del.mockResolvedValue(null);
    render(<TeacherResults />);

    expect(await screen.findByText(/No longer takes this subject/)).toBeTruthy();
    expect(screen.getByLabelText("Musa Bello CA 1").disabled).toBe(true);
    expect(screen.getByText(/1 student\(s\)/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Delete Musa Bello's result" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm delete" }));
    await waitFor(() => expect(http.del).toHaveBeenCalledWith("/api/results/entries/res-musa/", { auth: true }));
    expect(await screen.findByText(/Deleted Musa Bello's result/)).toBeTruthy();
  });

  /* Bug: every teacher -- subject teachers too -- got a "Report card
     comments" tab, open before any result was in. Only the class teacher and
     the principal comment, under the result sheet, once all results are in. */
  describe("report card comments under the result sheet", () => {
    const CLASS_MATHS = { ...MATHS, class_id: "c1", can_comment: true };
    const COMMENTS = {
      class_id: "c1",
      class_name: "JSS2A",
      can_comment_as: ["class_teacher"],
      results_complete: true,
      missing: [],
      students: [
        {
          student_id: "ada",
          student_name: "Ada Obi",
          average: "75.00",
          average_grade: "A",
          class_teacher_comment: "",
          class_teacher_name: null,
          principal_comment: "Promoted on merit.",
          principal_name: "Grace Eze",
        },
      ],
    };
    const serve = (subject, comments = COMMENTS) =>
      http.get.mockImplementation((path) => {
        if (path === "/api/results/subjects/") return Promise.resolve({ success: true, data: [subject] });
        if (path === "/api/results/classes/c1/comments/") return Promise.resolve({ success: true, data: comments });
        return respond(path);
      });
    const commentsCalls = () => http.get.mock.calls.filter(([path]) => String(path).includes("/comments/"));
    const openPerStudent = async () => fireEvent.click(await screen.findByRole("button", { name: /View per student/ }));

    it("has no comments tab or section for a subject teacher", async () => {
      serve({ ...CLASS_MATHS, can_comment: false });
      render(<TeacherResults />);
      await screen.findByText("Ada Obi");
      expect(screen.queryByRole("tab", { name: /comments/i })).toBeNull();
      expect(screen.queryByRole("region", { name: /Report card comments/ })).toBeNull();
      expect(commentsCalls()).toHaveLength(0);
    });

    it("shows the class teacher the comments below the result sheet and saves theirs", async () => {
      serve(CLASS_MATHS);
      http.put.mockResolvedValue({
        success: true,
        data: {
          ...COMMENTS,
          students: [{ ...COMMENTS.students[0], class_teacher_comment: "A hardworking pupil.", class_teacher_name: "Musa Bello" }],
        },
      });
      render(<TeacherResults />);
      expect(screen.queryByRole("tab", { name: /comments/i })).toBeNull();
      const section = await screen.findByRole("region", { name: "Report card comments for JSS2A" });
      // Below the score sheet.
      const sheet = screen.getAllByRole("table")[0];
      expect(sheet.compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

      await openPerStudent();
      const mine = await screen.findByLabelText("Class teacher's comment for Ada Obi");
      const principals = screen.getByLabelText("Principal's comment for Ada Obi");
      expect(principals.disabled).toBe(true);
      expect(principals.value).toBe("Promoted on merit.");
      fireEvent.change(mine, { target: { value: "A hardworking pupil." } });
      fireEvent.click(screen.getByRole("button", { name: /Save comments \(1\)/ }));
      await waitFor(() =>
        expect(http.put).toHaveBeenCalledWith(
          "/api/results/classes/c1/comments/",
          expect.objectContaining({
            session: expect.any(String),
            term: "first",
            comments: [{ student_id: "ada", class_teacher_comment: "A hardworking pupil." }],
          }),
          { auth: true }
        )
      );
      expect(await screen.findByText("Saved comments for 1 student(s).")).toBeTruthy();
      expect(screen.getByText("by Musa Bello")).toBeTruthy();
    });

    it("keeps the per-student comments folded until asked for", async () => {
      serve(CLASS_MATHS);
      render(<TeacherResults />);
      const toggle = await screen.findByRole("button", { name: "View per student (1 student, 1 with a comment)" });
      expect(toggle.getAttribute("aria-expanded")).toBe("false");
      expect(screen.queryByLabelText("Class teacher's comment for Ada Obi")).toBeNull();
      // The whole-class comment is there without opening anything.
      expect(screen.getByLabelText("Class teacher's comment for every student")).toBeTruthy();
      fireEvent.click(toggle);
      expect(screen.getByLabelText("Class teacher's comment for Ada Obi")).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: /Hide per student/ }));
      expect(screen.queryByLabelText("Class teacher's comment for Ada Obi")).toBeNull();
    });

    it("shows each student's results beside their comments", async () => {
      serve(CLASS_MATHS, {
        ...COMMENTS,
        students: [{
          ...COMMENTS.students[0],
          results: [
            { subject_id: "en", subject_name: "English", percentage: "70.00", grade: "A" },
            { subject_id: "maths-1", subject_name: "Maths", percentage: "80.00", grade: "A" },
          ],
        }],
      });
      render(<TeacherResults />);
      await openPerStudent();
      const results = await screen.findByRole("list", { name: "Ada Obi's results" });
      expect(within(results).getAllByRole("listitem").map((li) => li.textContent)).toEqual(["English: 70% A", "Maths: 80% A"]);
    });

    describe("one comment for the whole class", () => {
      const TWO = {
        ...COMMENTS,
        students: [
          COMMENTS.students[0],
          { ...COMMENTS.students[0], student_id: "bayo", student_name: "Bayo Ade", class_teacher_comment: "Very neat work.", class_teacher_name: "Musa Bello", principal_comment: "" },
        ],
      };

      it("fills every student's box, then saves them all", async () => {
        serve(CLASS_MATHS, TWO);
        http.put.mockResolvedValue({ success: true, data: TWO });
        render(<TeacherResults />);
        const box = await screen.findByLabelText("Class teacher's comment for every student");
        // The class teacher can't write the principal's, so there's no class-wide box for it.
        expect(screen.queryByLabelText("Principal's comment for every student")).toBeNull();
        fireEvent.change(box, { target: { value: "A good term." } });
        fireEvent.click(screen.getByRole("button", { name: "Apply class teacher's comment to all 2 students" }));
        await openPerStudent();
        expect(screen.getByLabelText("Class teacher's comment for Ada Obi").value).toBe("A good term.");
        expect(screen.getByLabelText("Class teacher's comment for Bayo Ade").value).toBe("A good term.");
        expect(http.put).not.toHaveBeenCalled();
        // Still editable per student before saving.
        fireEvent.change(screen.getByLabelText("Class teacher's comment for Bayo Ade"), { target: { value: "A good term. Very neat." } });
        fireEvent.click(screen.getByRole("button", { name: /Save comments \(2\)/ }));
        await waitFor(() =>
          expect(http.put).toHaveBeenCalledWith(
            "/api/results/classes/c1/comments/",
            expect.objectContaining({
              comments: [
                { student_id: "ada", class_teacher_comment: "A good term." },
                { student_id: "bayo", class_teacher_comment: "A good term. Very neat." },
              ],
            }),
            { auth: true }
          )
        );
      });

      it("can leave students who already have a comment alone", async () => {
        serve(CLASS_MATHS, TWO);
        render(<TeacherResults />);
        fireEvent.change(await screen.findByLabelText("Class teacher's comment for every student"), { target: { value: "A good term." } });
        fireEvent.click(screen.getByLabelText("Leave students who already have a comment as they are"));
        fireEvent.click(screen.getByRole("button", { name: "Apply class teacher's comment to students without one" }));
        await openPerStudent();
        expect(screen.getByLabelText("Class teacher's comment for Ada Obi").value).toBe("A good term.");
        expect(screen.getByLabelText("Class teacher's comment for Bayo Ade").value).toBe("Very neat work.");
        expect(screen.getByText('Added to 1 student(s). Check them under "View per student", then save the comments.')).toBeTruthy();
        expect(screen.getByRole("button", { name: /Save comments \(1\)/ })).toBeTruthy();
      });

      it("gives the principal a class-wide box for each comment", async () => {
        serve(CLASS_MATHS, { ...TWO, can_comment_as: ["class_teacher", "principal"] });
        render(<TeacherResults forSchoolAdmin />);
        expect(await screen.findByLabelText("Principal's comment for every student")).toBeTruthy();
        expect(screen.getByLabelText("Class teacher's comment for every student")).toBeTruthy();
      });

      it("sends only principal_comment when the principal edits only their own comment", async () => {
        const principalData = {
          ...TWO,
          class_teacher_name: "Musa Bello",
          can_comment_as: ["class_teacher", "principal"],
        };
        serve(CLASS_MATHS, principalData);
        http.put.mockResolvedValue({ success: true, data: principalData });
        render(<TeacherResults forSchoolAdmin />);

        fireEvent.change(await screen.findByLabelText("Principal's comment for every student"), {
          target: { value: "Great progress." },
        });
        fireEvent.click(screen.getByRole("button", { name: "Apply principal's comment to all 2 students" }));
        fireEvent.click(screen.getByRole("button", { name: /Save comments \(2\)/ }));

        await waitFor(() =>
          expect(http.put).toHaveBeenCalledWith(
            "/api/results/classes/c1/comments/",
            expect.objectContaining({
              comments: [
                { student_id: "ada", principal_comment: "Great progress." },
                { student_id: "bayo", principal_comment: "Great progress." },
              ],
            }),
            { auth: true }
          )
        );
      });

      it("lets the principal choose attribution when writing the class teacher's comment and saves promoted_to", async () => {
        const principalData = {
          ...TWO,
          class_teacher_name: "Musa Bello",
          can_comment_as: ["class_teacher", "principal"],
        };
        serve(CLASS_MATHS, principalData);
        http.put.mockResolvedValue({ success: true, data: principalData });
        render(<TeacherResults forSchoolAdmin />);

        const teacherRadio = await screen.findByLabelText("Class teacher (Musa Bello)");
        fireEvent.click(teacherRadio);
        await openPerStudent();
        fireEvent.change(screen.getByLabelText("Class teacher's comment for Ada Obi"), {
          target: { value: "Hardworking." },
        });
        fireEvent.change(screen.getByLabelText("Promoted to for Ada Obi"), {
          target: { value: "JSS 3A" },
        });
        fireEvent.click(screen.getByRole("button", { name: /Save comments \(1\)/ }));

        await waitFor(() =>
          expect(http.put).toHaveBeenCalledWith(
            "/api/results/classes/c1/comments/",
            expect.objectContaining({
              comments: [
                {
                  student_id: "ada",
                  class_teacher_comment: "Hardworking.",
                  class_teacher_attribution: "class_teacher",
                  promoted_to: "JSS 3A",
                },
              ],
            }),
            { auth: true }
          )
        );
      });
    });

    it("waits until every result of the term is uploaded", async () => {
      serve(CLASS_MATHS, {
        ...COMMENTS,
        results_complete: false,
        missing: [
          { subject_id: "en", subject_name: "English", missing: 2 },
          { subject_id: "maths-1", subject_name: "Maths", missing: 1 },
        ],
      });
      render(<TeacherResults />);
      const section = await screen.findByRole("region", { name: "Report card comments for JSS2A" });
      expect(
        (await within(section).findByText(/Comments open once every result for this term is uploaded/)).textContent
      ).toContain("Still missing: English (2 students), Maths (1 student).");
      expect(within(section).queryByRole("textbox")).toBeNull();
      expect(within(section).queryByRole("button", { name: /Save comments/ })).toBeNull();
    });
  });
});
