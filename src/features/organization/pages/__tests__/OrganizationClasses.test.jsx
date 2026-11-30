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
