import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

// Each page is a stub; this test is about navigation.
vi.mock("../TeacherDashboardOverview", () => ({ default: () => <p>Overview page</p> }));
vi.mock("../ClassManagement", () => ({ default: () => <p>Class management page</p> }));
vi.mock("../Attendance", () => ({ default: () => <p>Attendance page</p> }));
vi.mock("../Timetable", () => ({ default: () => <p>Timetable page</p> }));
vi.mock("../Assignments", () => ({ default: () => <p>Assignments page</p> }));
vi.mock("../Resources", () => ({ default: () => <p>Resources page</p> }));
vi.mock("../Examinations", () => ({ default: () => <p>Examinations page</p> }));
vi.mock("../../cbt/TeacherCbt", () => ({
  default: ({ onOpenQuestionBank }) => (
    <div>
      <p>CBT page</p>
      <button type="button" onClick={onOpenQuestionBank}>Go to the bank</button>
    </div>
  ),
}));
vi.mock("@/features/questionBank/QuestionBank", () => ({ default: ({ role }) => <p>Question bank page ({role})</p> }));
vi.mock("@/features/results/TeacherResults", () => ({ default: () => <p>Results page</p> }));
vi.mock("@/features/results/ClassCommentsPage", () => ({ default: () => <p>Class comments page</p> }));
vi.mock("../TeacherAnalytics", () => ({ default: () => <p>Analytics page</p> }));
vi.mock("../Messages", () => ({ default: () => <p>Announcements page</p> }));
vi.mock("@/features/communication/DirectMessages", () => ({ default: () => <p>Direct messages page</p> }));
vi.mock("@/api/authApi", () => ({ logout: vi.fn() }));
vi.mock("@/api/auth", () => ({ clearAuth: vi.fn() }));

import TeacherDashboard from "../TeacherDashboard";

afterEach(cleanup);

const show = () =>
  render(
    <MemoryRouter>
      <TeacherDashboard />
    </MemoryRouter>
  );

describe("TeacherDashboard navigation", () => {
  it("has six sidebar links", () => {
    show();
    const sidebar = screen.getByRole("navigation", { name: "Teacher dashboard" });
    expect(within(sidebar).getAllByRole("button").map((b) => b.textContent)).toEqual([
      "Dashboard",
      "Classes",
      "Assignments",
      "Exams",
      "Results",
      "Messages",
    ]);
  });

  it("shows CBT exams as a tab of Exams", () => {
    show();
    const sidebar = screen.getByRole("navigation", { name: "Teacher dashboard" });
    fireEvent.click(within(sidebar).getByRole("button", { name: "Exams" }));
    expect(screen.getByText("Examinations page")).toBeTruthy();
    fireEvent.click(within(screen.getByRole("navigation", { name: "Exams" })).getByRole("button", { name: "CBT exams" }));
    expect(screen.getByText("CBT page")).toBeTruthy();
    expect(within(sidebar).getByRole("button", { name: "Exams" }).getAttribute("aria-current")).toBe("page");
  });

  it("shows the question bank as a tab of Exams, reachable from the CBT form", () => {
    show();
    const sidebar = screen.getByRole("navigation", { name: "Teacher dashboard" });
    fireEvent.click(within(sidebar).getByRole("button", { name: "Exams" }));
    const tabs = screen.getByRole("navigation", { name: "Exams" });
    fireEvent.click(within(tabs).getByRole("button", { name: "Question bank" }));
    expect(screen.getByText("Question bank page (teacher)")).toBeTruthy();

    fireEvent.click(within(tabs).getByRole("button", { name: "CBT exams" }));
    fireEvent.click(screen.getByRole("button", { name: "Go to the bank" }));
    expect(screen.getByText("Question bank page (teacher)")).toBeTruthy();
  });

  it("shows Class comments as a tab of Results", () => {
    show();
    const sidebar = screen.getByRole("navigation", { name: "Teacher dashboard" });
    fireEvent.click(within(sidebar).getByRole("button", { name: "Results" }));
    expect(screen.getByText("Results page")).toBeTruthy();
    fireEvent.click(
      within(screen.getByRole("navigation", { name: "Results" })).getByRole("button", { name: "Class comments" })
    );
    expect(screen.getByText("Class comments page")).toBeTruthy();
  });
});
