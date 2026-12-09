import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/api/baseClient", () => ({
  http: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), del: vi.fn() },
}));

import { http } from "@/api/baseClient";
import ClassCommentsPage from "../ClassCommentsPage";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("ClassCommentsPage", () => {
  it("shows all led classes and expands per-student comments immediately", async () => {
    http.get.mockImplementation((url) => {
      if (url === "/api/results/classes/") {
        return Promise.resolve({
          success: true,
          data: [
            { id: "c1", name: "JSS1A", can_comment: true, is_class_teacher: true, can_comment_as: ["class_teacher"] },
            { id: "c2", name: "JSS2A", can_comment: false, is_class_teacher: false, can_comment_as: [] },
          ],
        });
      }
      if (url === "/api/results/classes/c1/comments/") {
        return Promise.resolve({
          success: true,
          data: {
            class_id: "c1",
            class_name: "JSS1A",
            can_comment_as: ["class_teacher"],
            results_complete: true,
            missing: [],
            students: [
              {
                student_id: "ada",
                student_name: "Ada Obi",
                average: "80.00",
                average_grade: "A",
                results: [],
                class_teacher_comment: "Very focused.",
                class_teacher_name: "Musa Bello",
                principal_comment: "Well done.",
                principal_name: "Grace Eze",
                promoted_to: "JSS 2A",
              },
            ],
          },
        });
      }
      return Promise.reject(new Error(`unexpected GET ${url}`));
    });

    render(<ClassCommentsPage />);
    expect(await screen.findByRole("heading", { name: "Class comments" })).toBeTruthy();
    // Only the commentable class appears in the selector.
    const options = screen.getAllByRole("option").map((o) => o.textContent);
    expect(options).toContain("JSS1A");
    expect(options).not.toContain("JSS2A");
    // Per-student comments are immediately visible without clicking "View per student".
    expect((await screen.findByLabelText("Class teacher's comment for Ada Obi")).value).toBe("Very focused.");
    expect(screen.getByLabelText("Promoted to for Ada Obi").value).toBe("JSS 2A");
  });

  it("shows a helpful empty state when the teacher does not lead any class", async () => {
    http.get.mockResolvedValue({
      success: true,
      data: [{ id: "c2", name: "JSS2A", can_comment: false, is_class_teacher: false, can_comment_as: [] }],
    });
    render(<ClassCommentsPage />);
    expect(await screen.findByText(/not assigned as a class teacher/i)).toBeTruthy();
  });
});
