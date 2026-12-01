// Bug: "Add class" asked for a "Teacher role ID" as free text (an admin typed
// a wrong id), and when the save failed nothing was shown on the page.
// Wanted: the class teacher is picked by name from the school's teachers (or
// left empty), several classes can be added in one go, and a failure says
// what went wrong, next to the class it concerns.
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/context/OrganizationContext", () => ({
  useOrganization: () => ({ loading: false, organization: { id: "org-1" } }),
}));
vi.mock("../../components/SchoolSubjectsPanel", () => ({ default: () => null }));
vi.mock("../../components/SchoolTimetablePanel", () => ({ default: () => null }));
vi.mock("@/api/baseClient", async (importOriginal) => ({
  ...(await importOriginal()),
  http: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), del: vi.fn() },
}));

import { http } from "@/api/baseClient";
import OrganizationClasses from "../OrganizationClasses";

const TEACHERS = {
  success: true,
  data: {
    teachers: [
      { id: "u1", membership_id: "t-role-1", full_name: "Mr Bello" },
      { id: "u2", membership_id: "t-role-2", full_name: "Mrs Okafor" },
    ],
  },
};
const CLASSES = { success: true, data: { classes: [], pagination: { total: 0, has_next: false, has_prev: false } } };

beforeEach(() => {
  http.get.mockImplementation((path) =>
    Promise.resolve(String(path).includes("/teachers") ? TEACHERS : CLASSES)
  );
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const openForm = async () => {
  render(<OrganizationClasses />);
  fireEvent.click(await screen.findByRole("button", { name: /Add class/i }));
  return screen.findByRole("dialog", { name: /Add classes/i });
};

describe("Add classes", () => {
  it("picks each class teacher by name from the school's teachers, or none", async () => {
    const dialog = await openForm();
    expect(within(dialog).queryByLabelText(/role id/i)).toBeNull();

    const teacher = within(dialog).getByLabelText("Class 1 teacher");
    await waitFor(() => expect(within(teacher).getByRole("option", { name: "Mr Bello" })).toBeTruthy());
    expect(within(teacher).getByRole("option", { name: "No teacher yet" })).toBeTruthy();
    expect(within(teacher).getByRole("option", { name: "Mrs Okafor" })).toBeTruthy();
    expect(teacher.value).toBe("");
  });

  it("adds several classes in one save", async () => {
    http.post.mockResolvedValue({ success: true, data: { classes: [] } });
    const dialog = await openForm();
    await within(dialog).findByRole("option", { name: "Mr Bello" });

    fireEvent.change(within(dialog).getByLabelText("Class 1 name"), { target: { value: "JSS1A" } });
    fireEvent.change(within(dialog).getByLabelText("Class 1 teacher"), { target: { value: "t-role-1" } });
    fireEvent.click(within(dialog).getByRole("button", { name: /Add another class/i }));
    fireEvent.change(within(dialog).getByLabelText("Class 2 name"), { target: { value: "JSS1B" } });
    fireEvent.click(within(dialog).getByRole("button", { name: /Create 2 classes/i }));

    await waitFor(() =>
      expect(http.post).toHaveBeenCalledWith(
        "/api/admin/school/classes/bulk/",
        {
          classes: [
            { name: "JSS1A", teacher_role: "t-role-1", description: "" },
            { name: "JSS1B", teacher_role: null, description: "" },
          ],
        },
        { auth: true }
      )
    );
    await waitFor(() => expect(screen.queryByRole("dialog", { name: /Add classes/i })).toBeNull());
  });

  it("shows why the save failed, next to the class it concerns, and keeps the form", async () => {
    http.post.mockRejectedValue(
      Object.assign(new Error("Validation failed"), {
        status: 400,
        data: {
          success: false,
          error: "Validation failed",
          field_errors: { rows: { 2: ["A class with this name already exists."] } },
        },
      })
    );
    const dialog = await openForm();
    fireEvent.change(within(dialog).getByLabelText("Class 1 name"), { target: { value: "JSS1A" } });
    fireEvent.click(within(dialog).getByRole("button", { name: /Add another class/i }));
    fireEvent.change(within(dialog).getByLabelText("Class 2 name"), { target: { value: "SS1" } });
    fireEvent.click(within(dialog).getByRole("button", { name: /Create 2 classes/i }));

    const alert = await within(dialog).findByRole("alert");
    expect(alert.textContent).toMatch(/Class 2: A class with this name already exists/);
    expect(within(dialog).getByLabelText("Class 2 name").getAttribute("aria-invalid")).toBe("true");
    expect(within(dialog).getByLabelText("Class 2 name").value).toBe("SS1");
  });

  it("shows a plain server message when it is not about a row", async () => {
    http.post.mockRejectedValue(
      Object.assign(new Error("Your subscription has expired."), {
        status: 403,
        data: { success: false, error: "Your subscription has expired." },
      })
    );
    const dialog = await openForm();
    fireEvent.change(within(dialog).getByLabelText("Class 1 name"), { target: { value: "JSS1A" } });
    fireEvent.click(within(dialog).getByRole("button", { name: /Create 1 class/i }));
    expect((await within(dialog).findByRole("alert")).textContent).toMatch(/subscription has expired/);
  });

  it("asks for a name before saving", async () => {
    const dialog = await openForm();
    fireEvent.click(within(dialog).getByRole("button", { name: /Create 1 class/i }));
    expect((await within(dialog).findByRole("alert")).textContent).toMatch(/Class 1: enter a name/i);
    expect(http.post).not.toHaveBeenCalled();
  });
});

// A class added by mistake (e.g. "JSS1 A" next to "JSS1A") can be fixed or
// deleted. Deleting a class that is in use (students, exams...) is refused
// with the reason, and the admin can mark it inactive instead.
describe("Fix or delete a class", () => {
  const JSS1A = {
    id: "c1",
    name: "JSS1 A",
    description: "",
    teacher_role: null,
    teacher_name: null,
    student_count: 0,
    is_active: true,
  };
  const withClass = (cls = JSS1A) => {
    http.get.mockImplementation((path) => {
      const url = String(path);
      if (url.includes("/teachers")) return Promise.resolve(TEACHERS);
      if (url.includes("delete-check")) return Promise.resolve(withClass.check);
      return Promise.resolve({ success: true, data: { classes: [cls], pagination: { total: 1, has_next: false, has_prev: false } } });
    });
  };

  it("renames a class and sets its teacher", async () => {
    withClass();
    http.patch.mockResolvedValue({ success: true, data: { ...JSS1A, name: "JSS1A" } });
    render(<OrganizationClasses />);
    fireEvent.click(await screen.findByRole("button", { name: "Edit JSS1 A" }));
    const dialog = await screen.findByRole("dialog", { name: "Edit JSS1 A" });
    await within(dialog).findByRole("option", { name: "Mr Bello" });
    fireEvent.change(within(dialog).getByLabelText("Class name"), { target: { value: "JSS1A" } });
    fireEvent.change(within(dialog).getByLabelText("Class teacher"), { target: { value: "t-role-1" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save changes" }));
    await waitFor(() =>
      expect(http.patch).toHaveBeenCalledWith(
        "/api/admin/school/classes/c1/",
        { name: "JSS1A", teacher_role: "t-role-1", description: "", is_active: true },
        { auth: true }
      )
    );
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Edit JSS1 A" })).toBeNull());
  });

  it("shows why an edit failed under the name, and keeps the form", async () => {
    withClass();
    http.patch.mockRejectedValue(
      Object.assign(new Error("Validation failed"), {
        status: 400,
        data: { success: false, error: "Validation failed", field_errors: { name: ["A class with this name already exists."] } },
      })
    );
    render(<OrganizationClasses />);
    fireEvent.click(await screen.findByRole("button", { name: "Edit JSS1 A" }));
    const dialog = await screen.findByRole("dialog", { name: "Edit JSS1 A" });
    fireEvent.change(within(dialog).getByLabelText("Class name"), { target: { value: "JSS1A" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save changes" }));
    expect(await within(dialog).findByText("A class with this name already exists.")).toBeTruthy();
    expect(within(dialog).getByLabelText("Class name").getAttribute("aria-invalid")).toBe("true");
    expect(within(dialog).getByLabelText("Class name").value).toBe("JSS1A");
  });

  it("deletes an unused class after saying what goes with it", async () => {
    withClass();
    withClass.check = { can_delete: true, reason: null, blockers: {}, related: { subjects: 2, "timetable entries": 1 } };
    http.del.mockResolvedValue({ success: true });
    render(<OrganizationClasses />);
    fireEvent.click(await screen.findByRole("button", { name: "Delete JSS1 A" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Delete JSS1 A?" });
    expect((await within(dialog).findByText(/also removes/)).textContent).toMatch(/2 subjects and 1 timetable entry/);
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete JSS1 A" }));
    await waitFor(() => expect(http.del).toHaveBeenCalledWith("/api/admin/school/classes/c1/", { auth: true }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  });

  it("refuses to delete a class in use and offers to mark it inactive", async () => {
    withClass({ ...JSS1A, name: "JSS1A", student_count: 30 });
    withClass.check = {
      can_delete: false,
      reason: "JSS1A can't be deleted: it has 30 students. Mark it inactive instead so its records stay, or move its students to another class first.",
      blockers: { students: 30 },
      related: {},
    };
    http.patch.mockResolvedValue({ success: true });
    render(<OrganizationClasses />);
    fireEvent.click(await screen.findByRole("button", { name: "Delete JSS1A" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Delete JSS1A?" });
    expect((await within(dialog).findByRole("alert")).textContent).toMatch(/30 students/);
    expect(within(dialog).queryByRole("button", { name: "Delete JSS1A" })).toBeNull();
    fireEvent.click(within(dialog).getByRole("button", { name: "Mark inactive instead" }));
    await waitFor(() =>
      expect(http.patch).toHaveBeenCalledWith("/api/admin/school/classes/c1/", { is_active: false }, { auth: true })
    );
    expect(http.del).not.toHaveBeenCalled();
  });

  it("shows the server's refusal if the class came into use after the check", async () => {
    withClass();
    withClass.check = { can_delete: true, reason: null, blockers: {}, related: {} };
    http.del.mockRejectedValue(
      Object.assign(new Error("Request failed"), {
        status: 409,
        data: { error: "JSS1 A can't be deleted: it has 1 exam. Mark it inactive instead.", blockers: { exams: 1 } },
      })
    );
    render(<OrganizationClasses />);
    fireEvent.click(await screen.findByRole("button", { name: "Delete JSS1 A" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Delete JSS1 A?" });
    fireEvent.click(await within(dialog).findByRole("button", { name: "Delete JSS1 A" }));
    expect((await within(dialog).findByRole("alert")).textContent).toMatch(/1 exam/);
    expect(within(dialog).getByRole("button", { name: "Mark inactive instead" })).toBeTruthy();
  });
});

// "Move students": everyone in a class goes to another class, e.g. the 30
// pupils put in "JSS1 A" by mistake go to "JSS1A" so "JSS1 A" can be deleted.
describe("Move a class's students", () => {
  const WRONG = { id: "c1", name: "JSS1 A", student_count: 30, is_active: true };
  const RIGHT = { id: "c2", name: "JSS1A", student_count: 0, is_active: true };
  const BLOCKED = {
    can_delete: false,
    reason: "JSS1 A can't be deleted: it has 30 students. Mark it inactive instead so its records stay, or move its students to another class first.",
    blockers: { students: 30 },
    related: {},
  };
  let check;
  beforeEach(() => {
    check = BLOCKED;
    http.get.mockImplementation((path) => {
      const url = String(path);
      if (url.includes("/teachers")) return Promise.resolve(TEACHERS);
      if (url.includes("delete-check")) return Promise.resolve(check);
      return Promise.resolve({ success: true, data: { classes: [WRONG, RIGHT], pagination: { total: 2, has_next: false, has_prev: false } } });
    });
  });

  it("moves everyone to the chosen class", async () => {
    http.post.mockResolvedValue({ success: true, message: "Moved 30 students from JSS1 A to JSS1A.", data: { moved: 30 } });
    render(<OrganizationClasses />);
    expect(screen.queryByRole("button", { name: "Move students out of JSS1A" })).toBeNull(); // empty class
    fireEvent.click(await screen.findByRole("button", { name: "Move students out of JSS1 A" }));
    const dialog = await screen.findByRole("dialog", { name: "Move students out of JSS1 A" });
    expect(dialog.textContent).toMatch(/all 30 students/);
    const select = within(dialog).getByLabelText("Move them to");
    await within(select).findByRole("option", { name: "JSS1A" });
    expect(within(select).queryByRole("option", { name: "JSS1 A" })).toBeNull(); // not into itself
    fireEvent.change(select, { target: { value: "c2" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Move students" }));
    await waitFor(() =>
      expect(http.post).toHaveBeenCalledWith("/api/admin/school/classes/c1/move-students/", { to_class: "c2" }, { auth: true })
    );
    await waitFor(() => expect(screen.queryByRole("dialog", { name: /Move students/ })).toBeNull());
    expect(await screen.findByText("Moved 30 students from JSS1 A to JSS1A.")).toBeTruthy();
  });

  it("shows why a move failed inside the dialog", async () => {
    http.post.mockRejectedValue(
      Object.assign(new Error("Validation failed"), {
        status: 400,
        data: { success: false, error: "Validation failed", field_errors: { to_class: ["That class isn't in your school."] } },
      })
    );
    render(<OrganizationClasses />);
    fireEvent.click(await screen.findByRole("button", { name: "Move students out of JSS1 A" }));
    const dialog = await screen.findByRole("dialog", { name: "Move students out of JSS1 A" });
    const select = within(dialog).getByLabelText("Move them to");
    await within(select).findByRole("option", { name: "JSS1A" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Move students" }));
    expect((await within(dialog).findByRole("alert")).textContent).toMatch(/Choose the class/);
    expect(http.post).not.toHaveBeenCalled();
    fireEvent.change(select, { target: { value: "c2" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Move students" }));
    await waitFor(() => expect(within(dialog).getByRole("alert").textContent).toMatch(/isn't in your school/));
  });

  it("from a refused delete: move the students, then delete the emptied class", async () => {
    http.post.mockResolvedValue({ success: true, data: { moved: 30 } });
    http.del.mockResolvedValue({ success: true });
    render(<OrganizationClasses />);
    fireEvent.click(await screen.findByRole("button", { name: "Delete JSS1 A" }));
    let confirm = await screen.findByRole("alertdialog", { name: "Delete JSS1 A?" });
    fireEvent.click(await within(confirm).findByRole("button", { name: "Move students first" }));

    const dialog = await screen.findByRole("dialog", { name: "Move students out of JSS1 A" });
    const select = within(dialog).getByLabelText("Move them to");
    await within(select).findByRole("option", { name: "JSS1A" });
    check = { can_delete: true, reason: null, blockers: {}, related: {} };
    fireEvent.change(select, { target: { value: "c2" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Move students" }));

    confirm = await screen.findByRole("alertdialog", { name: "Delete JSS1 A?" });
    fireEvent.click(await within(confirm).findByRole("button", { name: "Delete JSS1 A" }));
    await waitFor(() => expect(http.del).toHaveBeenCalledWith("/api/admin/school/classes/c1/", { auth: true }));
  });
});
