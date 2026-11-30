import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/api/baseClient", () => ({
  http: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), del: vi.fn() },
}));

import { http } from "@/api/baseClient";
import SchoolSubjectsPanel from "../SchoolSubjectsPanel";

const SUBJECTS = [
  { id: "s1", name: "Maths", classname: "c1", class_name: "JSS1", teacher_name: "Mr Bello", student_count: 30, is_active: true },
  { id: "s2", name: "French", classname: null, class_name: null, teacher_name: null, student_count: 4, is_active: true },
];

beforeEach(() => {
  http.get.mockImplementation((url) => {
    if (url === "/api/admin/school/subjects/") return Promise.resolve({ success: true, data: { subjects: SUBJECTS } });
    if (url === "/api/admin/school/classes/") return Promise.resolve({ success: true, data: { classes: [{ id: "c1", name: "JSS1" }] } });
    if (url === "/api/admin/school/teachers/") return Promise.resolve({ success: true, data: { teachers: [] } });
    if (url === "/api/admin/school/subjects/s2/students/") {
      return Promise.resolve({ success: true, data: { count: 0, students: [] } });
    }
    if (url === "/api/admin/school/students/") return Promise.resolve({ success: true, data: { students: [] } });
    return Promise.reject(new Error(`unexpected ${url}`));
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("SchoolSubjectsPanel", () => {
  it("lists subjects without a class in their own section with a Students action", async () => {
    render(<SchoolSubjectsPanel />);
    const classless = await screen.findByRole("region", { name: "Subjects without a class" });
    expect(within(classless).getByText("French")).toBeTruthy();
    expect(within(classless).getByText("4 students")).toBeTruthy();
    expect(within(classless).queryByText("Maths")).toBeNull();

    const classed = screen.getByRole("region", { name: "Class subjects" });
    expect(within(classed).getByText("Maths")).toBeTruthy();
    expect(within(classed).getByText("JSS1")).toBeTruthy();

    fireEvent.click(within(classless).getByRole("button", { name: "Students in French" }));
    expect(await screen.findByRole("dialog", { name: "Students taking French" })).toBeTruthy();
  });

  it("gives class subjects a Students action for extra students", async () => {
    http.get.mockImplementation((url) => {
      if (url === "/api/admin/school/subjects/") return Promise.resolve({ success: true, data: { subjects: SUBJECTS } });
      if (url === "/api/admin/school/subjects/s1/students/") {
        return Promise.resolve({ success: true, data: { count: 0, class_name: "JSS1", students: [] } });
      }
      if (url.startsWith("/api/admin/school/")) return Promise.resolve({ success: true, data: {} });
      return Promise.reject(new Error(`unexpected ${url}`));
    });
    render(<SchoolSubjectsPanel />);
    const classed = await screen.findByRole("region", { name: "Class subjects" });
    fireEvent.click(within(classed).getByRole("button", { name: "Students in Maths" }));
    expect(await screen.findByRole("dialog", { name: "Students taking Maths" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Add students from other classes" })).toBeTruthy();
  });

  // Adding: several subjects in one form, each with its class (or "No class")
  // and a teacher picked by name (or none). All are created, or none.
  const openAdd = async () => {
    http.get.mockImplementation((url) => {
      if (url === "/api/admin/school/subjects/") return Promise.resolve({ success: true, data: { subjects: SUBJECTS } });
      if (url === "/api/admin/school/classes/") return Promise.resolve({ success: true, data: { classes: [{ id: "c1", name: "JSS1" }] } });
      if (url === "/api/admin/school/teachers/") {
        return Promise.resolve({ success: true, data: { teachers: [{ membership_id: "t-role-1", full_name: "Mr Bello" }] } });
      }
      return Promise.reject(new Error(`unexpected ${url}`));
    });
    render(<SchoolSubjectsPanel />);
    await screen.findByRole("region", { name: "Subjects without a class" });
    fireEvent.click(screen.getByRole("button", { name: "Add subjects" }));
    return screen.findByRole("dialog", { name: "Add subjects" });
  };

  it("adds several subjects in one save, with or without a class and teacher", async () => {
    http.post.mockResolvedValue({ success: true, data: { subjects: [] } });
    const dialog = await openAdd();
    const teacher = within(dialog).getByLabelText("Subject 1 teacher");
    expect(within(teacher).getByRole("option", { name: "No teacher yet" })).toBeTruthy();
    expect(within(teacher).getByRole("option", { name: "Mr Bello" })).toBeTruthy();

    fireEvent.change(within(dialog).getByLabelText("Subject 1 name"), { target: { value: "Maths" } });
    fireEvent.change(within(dialog).getByLabelText("Subject 1 class"), { target: { value: "c1" } });
    fireEvent.change(teacher, { target: { value: "t-role-1" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Add another subject" }));
    fireEvent.change(within(dialog).getByLabelText("Subject 2 name"), { target: { value: "Music" } });
    fireEvent.change(within(dialog).getByLabelText("Subject 2 class"), { target: { value: "__none__" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Create 2 subjects" }));

    await vi.waitFor(() =>
      expect(http.post).toHaveBeenCalledWith(
        "/api/admin/school/subjects/bulk/",
        {
          subjects: [
            { name: "Maths", classname: "c1", teacher_role: "t-role-1", description: "" },
            { name: "Music", classname: null, teacher_role: null, description: "" },
          ],
        },
        { auth: true }
      )
    );
    await vi.waitFor(() => expect(screen.queryByRole("dialog", { name: "Add subjects" })).toBeNull());
  });

  it("new rows start with the class chosen above, so a class's subjects are quick to add", async () => {
    const dialog = await openAdd();
    fireEvent.change(within(dialog).getByLabelText("Subject 1 class"), { target: { value: "c1" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Add another subject" }));
    expect(within(dialog).getByLabelText("Subject 2 class").value).toBe("c1");
  });

  it("asks for a name and a class choice on each row before saving", async () => {
    const dialog = await openAdd();
    fireEvent.change(within(dialog).getByLabelText("Subject 1 name"), { target: { value: "Maths" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Create 1 subject" }));
    expect((await within(dialog).findByRole("alert")).textContent).toMatch(/Subject 1: choose a class, or No class/i);
    expect(http.post).not.toHaveBeenCalled();
  });

  it("shows the server's reason next to the subject it concerns, keeping the form", async () => {
    http.post.mockRejectedValue(
      Object.assign(new Error("Validation failed"), {
        status: 400,
        data: { field_errors: { rows: [{ 2: ["This class already has a subject with this name."] }] } },
      })
    );
    const dialog = await openAdd();
    fireEvent.change(within(dialog).getByLabelText("Subject 1 name"), { target: { value: "Maths" } });
    fireEvent.change(within(dialog).getByLabelText("Subject 1 class"), { target: { value: "c1" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Add another subject" }));
    fireEvent.change(within(dialog).getByLabelText("Subject 2 name"), { target: { value: "Maths" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Create 2 subjects" }));

    const alert = await within(dialog).findByRole("alert");
    expect(alert.textContent).toMatch(/Subject 2: This class already has a subject with this name/);
    expect(within(dialog).getByLabelText("Subject 2 name").getAttribute("aria-invalid")).toBe("true");
    expect(within(dialog).getByLabelText("Subject 2 name").value).toBe("Maths");
  });

  // Bug: classes added on the same page (Add classes, above) were missing
  // from the Add subjects class list until the page was reloaded, because the
  // panel only loaded classes when it first appeared.
  it("offers classes added since the page opened", async () => {
    let classes = [];
    http.get.mockImplementation((url) => {
      if (url === "/api/admin/school/subjects/") return Promise.resolve({ success: true, data: { subjects: SUBJECTS } });
      if (url === "/api/admin/school/classes/") return Promise.resolve({ success: true, data: { classes } });
      if (url === "/api/admin/school/teachers/") return Promise.resolve({ success: true, data: { teachers: [] } });
      return Promise.reject(new Error(`unexpected ${url}`));
    });
    render(<SchoolSubjectsPanel />);
    await screen.findByRole("region", { name: "Subjects without a class" });

    classes = [{ id: "c9", name: "JSS1A" }, { id: "c10", name: "JSS1B" }]; // admin adds classes
    fireEvent.click(screen.getByRole("button", { name: "Add subjects" }));
    const dialog = await screen.findByRole("dialog", { name: "Add subjects" });
    const classSelect = within(dialog).getByLabelText("Subject 1 class");
    expect(await within(classSelect).findByRole("option", { name: "JSS1A" })).toBeTruthy();
    expect(within(classSelect).getByRole("option", { name: "JSS1B" })).toBeTruthy();
  });
});

