/**
 * Bugs: (1) after verifying a pending teacher, the pending badge in the
 * dashboard sidebar kept its old number; (2) when adding a student failed
 * (e.g. the email is already a teacher's in this school) the reason appeared
 * on the page behind the form, so the admin had to close the form to read it.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/api/baseClient", () => ({
  http: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), del: vi.fn() },
}));
vi.mock("@/hooks/organization/useOrganizationClasses", () => ({
  default: () => ({ classes: [] }),
}));

import { http } from "@/api/baseClient";
import { useOrganizationPendingStaff } from "@/hooks/organization";
import PeopleDirectory from "../PeopleDirectory";

const BELLO = { id: "u-bello", full_name: "Musa Bello", email: "bello@x.ng", status: "pending", membership_id: "m-bello" };

/** The sidebar badge, as the dashboard shows it. */
function PendingBadge() {
  const { totalPendingStaff } = useOrganizationPendingStaff("teacher");
  return <span data-testid="badge">{totalPendingStaff}</span>;
}

let pending;

beforeEach(() => {
  window.localStorage.setItem(
    "user_data",
    JSON.stringify({ id: "me", roles: [{ role: { code: "org_admin" }, organization: { id: "o1", name: "Sunrise College" } }] })
  );
  pending = [BELLO];
  http.get.mockImplementation((url) => {
    if (url === "/api/admin/school/pending-staff/") {
      return Promise.resolve({ success: true, data: { pending_staff: pending, pagination: { total: pending.length } } });
    }
    const counts = { all: 1, active: 1 - pending.length, pending: pending.length, suspended: 0 };
    const rows = pending.length ? [BELLO] : [{ ...BELLO, status: "active" }];
    return Promise.resolve({ success: true, data: { teachers: rows, students: [], counts, pagination: { page: 1, pages: 1, total: 1 } } });
  });
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  vi.clearAllMocks();
});

describe("people directory feedback", () => {
  it("verifying a pending teacher updates the sidebar's pending badge", async () => {
    http.post.mockImplementation(() => {
      pending = [];
      return Promise.resolve({ success: true, data: {} });
    });
    render(
      <MemoryRouter>
        <PendingBadge />
        <PeopleDirectory kind="teacher" />
      </MemoryRouter>
    );
    await waitFor(() => expect(screen.getByTestId("badge").textContent).toBe("1"));
    const row = (await screen.findByText("Musa Bello")).closest("tr");
    fireEvent.click(within(row).getByRole("button", { name: "Verify" }));

    await waitFor(() => expect(screen.getByTestId("badge").textContent).toBe("0"));
  });

  it("shows why adding a student failed inside the form, keeping what was typed", async () => {
    http.post.mockRejectedValue(
      Object.assign(new Error("Validation failed"), {
        status: 400,
        data: {
          success: false,
          error: "Request failed",
          field_errors: { email: ["This email already belongs to a teacher in your school."] },
        },
      })
    );
    render(
      <MemoryRouter>
        <PeopleDirectory kind="student" />
      </MemoryRouter>
    );
    fireEvent.click(await screen.findByRole("button", { name: "Add student" }));
    const form = await screen.findByRole("dialog", { name: /Add student/i });
    fireEvent.change(within(form).getByLabelText("First name"), { target: { value: "Ada" } });
    fireEvent.change(within(form).getByLabelText("Last name"), { target: { value: "Obi" } });
    fireEvent.change(within(form).getByLabelText("Email"), { target: { value: "bello@x.ng" } });
    fireEvent.click(within(form).getByRole("button", { name: "Create" }));

    expect(await within(form).findByText(/already belongs to a teacher in your school/)).toBeTruthy();
    expect(within(form).getByLabelText("Email").getAttribute("aria-invalid")).toBe("true");
    expect(within(form).getByLabelText("Email").value).toBe("bello@x.ng");
  });

  it("shows a reason not tied to a field inside the form too", async () => {
    http.post.mockRejectedValue(
      Object.assign(new Error("Your subscription has expired."), {
        status: 403,
        data: { success: false, error: "Your subscription has expired." },
      })
    );
    render(
      <MemoryRouter>
        <PeopleDirectory kind="student" />
      </MemoryRouter>
    );
    fireEvent.click(await screen.findByRole("button", { name: "Add student" }));
    const form = await screen.findByRole("dialog", { name: /Add student/i });
    fireEvent.change(within(form).getByLabelText("Email"), { target: { value: "new@x.ng" } });
    fireEvent.click(within(form).getByRole("button", { name: "Create" }));
    expect((await within(form).findByRole("alert")).textContent).toMatch(/subscription has expired/);
  });
});
