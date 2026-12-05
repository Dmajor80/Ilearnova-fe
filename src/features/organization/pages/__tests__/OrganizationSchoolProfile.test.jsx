// School admins set the school's logo and report card texts on
// Settings > School profile (GET/PATCH /api/admin/school/profile/).
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const PROFILE = {
  id: 1,
  name: "Bright Future Academy",
  code: "BFA001",
  has_logo: true,
  motto: "Knowledge is light",
  description: "A day school in Kaduna.",
  address: "12 School Road, Kaduna",
  phone_number: "08012345678",
  email: "info@bfa.edu.ng",
  website: "https://bfa.edu.ng",
  report_card_note: "",
};

vi.mock("@/api/baseClient", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    http: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), del: vi.fn() },
  };
});

vi.mock("@/lib/apiHelpers", async (importOriginal) => ({
  ...(await importOriginal()),
  saveBlob: vi.fn(),
}));

import { http } from "@/api/baseClient";
import { saveBlob } from "@/lib/apiHelpers";
import { ADMIN_GROUPS } from "@/features/organization/adminNav";
import OrganizationSchoolProfile from "../OrganizationSchoolProfile";

const logoBlob = new Blob(["png"], { type: "image/png" });
const pdfBlob = new Blob(["%PDF"], { type: "application/pdf" });

const respondGet = (path) => {
  if (path.endsWith("/profile/logo/")) return Promise.resolve(logoBlob);
  if (path.endsWith("/profile/sample-report-card/")) return Promise.resolve(pdfBlob);
  if (path.endsWith("/profile/")) return Promise.resolve({ success: true, data: PROFILE });
  return Promise.reject(new Error(`unexpected GET ${path}`));
};

beforeEach(() => {
  vi.clearAllMocks();
  http.get.mockImplementation(respondGet);
  http.patch.mockImplementation((path, body) =>
    Promise.resolve({ success: true, data: { ...PROFILE, ...(body instanceof FormData ? {} : body) } })
  );
  URL.createObjectURL = vi.fn(() => "blob:preview");
  URL.revokeObjectURL = vi.fn();
});

afterEach(cleanup);

const renderPage = async () => {
  render(<OrganizationSchoolProfile />);
  await screen.findByRole("heading", { name: "School profile" });
};

const pngFile = (name = "logo.png", type = "image/png") => new File(["img"], name, { type });

const chooseFile = (file) => fireEvent.change(screen.getByLabelText("Upload logo"), { target: { files: [file] } });

const saveButton = () => screen.getByRole("button", { name: /^save$/i });

describe("OrganizationSchoolProfile", () => {
  it("shows a loading skeleton, then the school's details and logo", async () => {
    render(<OrganizationSchoolProfile />);
    expect(screen.getByLabelText("Loading school profile")).toBeTruthy();

    await screen.findByRole("heading", { name: "School profile" });
    expect(screen.getByText(/appear on your students' report cards/i)).toBeTruthy();
    expect(screen.getByText("Bright Future Academy")).toBeTruthy();
    expect(screen.getByText("BFA001")).toBeTruthy();
    expect(screen.getByLabelText("Motto").value).toBe("Knowledge is light");
    expect(screen.getByLabelText("About the school").value).toBe("A day school in Kaduna.");
    expect(screen.getByLabelText("Address").value).toBe("12 School Road, Kaduna");
    expect(screen.getByLabelText("Phone").value).toBe("08012345678");
    expect(screen.getByLabelText("Email").value).toBe("info@bfa.edu.ng");
    expect(screen.getByLabelText("Website").value).toBe("https://bfa.edu.ng");
    expect(screen.getByLabelText("Note on report cards").value).toBe("");
    expect(screen.getByText(`${150 - "Knowledge is light".length} characters left`)).toBeTruthy();
    expect(screen.getByText(/next term begins 12 january 2027/i)).toBeTruthy();

    expect(await screen.findByAltText("Current school logo")).toBeTruthy();
    expect(http.get).toHaveBeenCalledWith("/api/admin/school/profile/logo/", expect.objectContaining({ responseType: "blob", auth: true }));
    expect(saveButton().disabled).toBe(true);
  });

  it("shows a placeholder and skips the logo request when there is no logo", async () => {
    http.get.mockImplementation((path) =>
      path.endsWith("/profile/") ? Promise.resolve({ success: true, data: { ...PROFILE, has_logo: false } }) : respondGet(path)
    );
    await renderPage();
    expect(screen.getByRole("img", { name: "No logo" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /remove logo/i })).toBeNull();
    expect(http.get.mock.calls.some(([p]) => p.endsWith("/logo/"))).toBe(false);
  });

  it("shows an error when the profile can't be loaded", async () => {
    http.get.mockImplementation(() => {
      const error = new Error("Something went wrong on our side. Please try again in a moment.");
      error.status = 500;
      return Promise.reject(error);
    });
    render(<OrganizationSchoolProfile />);
    expect((await screen.findByRole("alert")).textContent).toMatch(/something went wrong/i);
  });

  it("saves only the changed text fields as JSON", async () => {
    await renderPage();
    fireEvent.change(screen.getByLabelText("Note on report cards"), { target: { value: "Next term begins 12 January 2027." } });
    expect(saveButton().disabled).toBe(false);
    fireEvent.click(saveButton());

    expect((await screen.findByRole("status")).textContent).toBe("School profile saved.");
    expect(http.patch).toHaveBeenCalledTimes(1);
    const [path, body, opts] = http.patch.mock.calls[0];
    expect(path).toBe("/api/admin/school/profile/");
    expect(body).toEqual({ report_card_note: "Next term begins 12 January 2027." });
    expect(opts).toEqual({ auth: true });
    expect(saveButton().disabled).toBe(true);
  });

  it("previews a chosen logo and sends it as multipart form data", async () => {
    await renderPage();
    const file = pngFile();
    chooseFile(file);

    expect(screen.getByAltText("New logo preview")).toBeTruthy();
    expect(URL.createObjectURL).toHaveBeenCalledWith(file);
    fireEvent.change(screen.getByLabelText("Motto"), { target: { value: "Light and truth" } });
    fireEvent.click(saveButton());

    await screen.findByRole("status");
    const [, body] = http.patch.mock.calls[0];
    expect(body).toBeInstanceOf(FormData);
    expect(body.get("logo")).toBe(file);
    expect(body.get("motto")).toBe("Light and truth");
    expect(body.has("remove_logo")).toBe(false);
    expect(body.has("description")).toBe(false);
  });

  it("removes the logo with remove_logo", async () => {
    await renderPage();
    await screen.findByAltText("Current school logo");
    fireEvent.click(screen.getByRole("button", { name: /remove logo/i }));
    expect(screen.getByRole("img", { name: "No logo" })).toBeTruthy();
    fireEvent.click(saveButton());

    await screen.findByRole("status");
    expect(http.patch.mock.calls[0][1]).toEqual({ remove_logo: "true" });
  });

  it("rejects a file that isn't a PNG or JPEG without a request", async () => {
    await renderPage();
    chooseFile(new File(["%PDF"], "logo.pdf", { type: "application/pdf" }));

    expect(screen.getByRole("alert").textContent).toBe("The logo must be a PNG or JPEG image.");
    expect(screen.queryByAltText("New logo preview")).toBeNull();
    expect(saveButton().disabled).toBe(true);
    expect(http.patch).not.toHaveBeenCalled();
  });

  it("rejects a logo larger than 2 MB without a request", async () => {
    await renderPage();
    const big = pngFile("big.jpg", "image/jpeg");
    Object.defineProperty(big, "size", { value: 2 * 1024 * 1024 + 1 });
    chooseFile(big);

    expect(screen.getByRole("alert").textContent).toBe("The logo must be 2 MB or smaller.");
    expect(saveButton().disabled).toBe(true);
    expect(http.patch).not.toHaveBeenCalled();
  });

  it("shows field errors from a 400 next to their fields", async () => {
    const error = new Error("Validation failed");
    error.status = 400;
    error.data = {
      success: false,
      field_errors: { email: ["Enter a valid email address."], name: ["This field is read-only."] },
      non_field_errors: [],
    };
    http.patch.mockRejectedValueOnce(error);
    await renderPage();
    const email = screen.getByLabelText("Email");
    fireEvent.change(email, { target: { value: "not-an-email" } });
    fireEvent.click(saveButton());

    const message = await screen.findByText("Enter a valid email address.");
    expect(email.getAttribute("aria-invalid")).toBe("true");
    expect(email.getAttribute("aria-describedby")).toContain(message.id);
    // A field the form doesn't show still gets its reason told.
    expect(screen.getByRole("alert").textContent).toBe("This field is read-only.");
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("downloads the sample report card PDF", async () => {
    await renderPage();
    fireEvent.click(screen.getByRole("button", { name: /download sample report card/i }));

    await waitFor(() => expect(saveBlob).toHaveBeenCalledWith(pdfBlob, "sample-report-card.pdf"));
    expect(http.get).toHaveBeenCalledWith(
      "/api/admin/school/profile/sample-report-card/",
      expect.objectContaining({ responseType: "blob", auth: true })
    );
    expect(screen.getByText(/shows how your saved logo and texts look/i)).toBeTruthy();
  });
});

describe("admin nav", () => {
  it("has a School profile tab next to My profile under Settings", () => {
    const settings = ADMIN_GROUPS.find((group) => group.id === "settings");
    expect(settings.tabs).toEqual([
      { id: "profile", label: "My profile" },
      { id: "school-profile", label: "School profile" },
    ]);
  });
});
