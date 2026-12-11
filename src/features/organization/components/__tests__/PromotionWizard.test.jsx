// Promoting the whole school at the end of 2025/2026: JSS1A (Ada, Tunde) goes
// to JSS2A, JSS2A (Bola) to JSS3A, JSS3A (Emeka) graduates, and Tunde repeats
// JSS1A. The admin checks the suggested plan, keeps Tunde back, reviews the
// counts and promotes; the last promotion can be undone.
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/api/baseClient", () => ({
  http: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), del: vi.fn() },
}));

import { http } from "@/api/baseClient";
import PromotionWizard from "../PromotionWizard";
import { planCounts } from "../promotionPlan";

const JSS1A = {
  id: "c1",
  name: "JSS1A",
  student_count: 2,
  students: [
    { student_id: "ada", student_name: "Ada Obi" },
    { student_id: "tunde", student_name: "Tunde Bello" },
  ],
  suggested: "c2",
};
const JSS2A = { id: "c2", name: "JSS2A", student_count: 1, students: [{ student_id: "bola", student_name: "Bola Ade" }], suggested: "c3" };
const JSS3A = { id: "c3", name: "JSS3A", student_count: 1, students: [{ student_id: "emeka", student_name: "Emeka Nwosu" }], suggested: "graduate" };
const EMPTY = { id: "c4", name: "Gold", student_count: 0, students: [], suggested: null };
const PREVIEW = { session: "2025/2026", closed: false, classes: [JSS1A, JSS2A, JSS3A, EMPTY], warnings: [] };
const RUN = {
  id: "run-1",
  session: "2025/2026",
  promoted: 2,
  stayed: 1,
  graduated: 1,
  created_at: "2026-07-20T10:00:00Z",
  created_by_name: "Grace Eze",
  undone_at: null,
  message: "2 promoted, 1 kept back, 1 graduated. 2025/2026 is closed.",
};

let runs;
const respond = (path, opts) => {
  if (path.endsWith("preview/")) return Promise.resolve({ success: true, data: { ...PREVIEW, session: opts.params.session } });
  return Promise.resolve({ success: true, data: { runs } });
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-07-15T09:00:00Z")); // 2025/2026 is ending
  runs = [];
  http.get.mockImplementation(respond);
  http.post.mockResolvedValue({ success: true, data: RUN });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
});

const start = async (props = {}) => {
  render(<PromotionWizard onClose={vi.fn()} onDone={vi.fn()} {...props} />);
  const dialog = screen.getByRole("dialog", { name: /Promote students/ });
  expect(within(dialog).getByLabelText("Session that is ending").value).toBe("2025/2026");
  fireEvent.click(within(dialog).getByRole("button", { name: "Continue" }));
  await within(dialog).findByLabelText("JSS1A moves to");
  return dialog;
};

describe("PromotionWizard", () => {
  it("suggests each class's destination and leaves out classes with no pupils", async () => {
    const dialog = await start();
    expect(http.get).toHaveBeenCalledWith("/api/admin/school/promotion/preview/", expect.objectContaining({ params: { session: "2025/2026" } }));
    expect(within(dialog).getByLabelText("JSS1A moves to").value).toBe("c2");
    expect(within(dialog).getByLabelText("JSS2A moves to").value).toBe("c3");
    expect(within(dialog).getByLabelText("JSS3A moves to").value).toBe("graduate");
    expect(within(dialog).queryByLabelText("Gold moves to")).toBeNull();
  });

  it("keeps a pupil back, reviews the counts and promotes everyone at once", async () => {
    const onDone = vi.fn();
    const dialog = await start({ onDone });
    fireEvent.click(within(dialog).getByRole("button", { name: "2 pupils" }));
    fireEvent.change(within(dialog).getByLabelText("Where Tunde Bello goes"), { target: { value: "stay" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Review" }));

    const count = (label) => within(dialog).getByText(label).nextSibling.textContent;
    expect(count("Move up")).toBe("2");
    expect(count("Kept back")).toBe("1");
    expect(count("Graduate")).toBe("1");
    fireEvent.click(within(dialog).getByRole("button", { name: "Promote 4 pupils" }));

    await within(dialog).findByText(RUN.message);
    expect(http.post).toHaveBeenCalledWith(
      "/api/admin/school/promotion/",
      {
        session: "2025/2026",
        classes: [
          { class_id: "c1", to: "c2" },
          { class_id: "c2", to: "c3" },
          { class_id: "c3", to: "graduate" },
        ],
        students: [{ student_id: "tunde", to: "stay" }],
      },
      { auth: true }
    );
    expect(onDone).toHaveBeenCalled();
  });

  it("needs a destination for every class with pupils", async () => {
    http.get.mockImplementation((path, opts) =>
      path.endsWith("preview/")
        ? Promise.resolve({ success: true, data: { ...PREVIEW, classes: [{ ...JSS1A, suggested: null }, JSS2A] } })
        : respond(path, opts)
    );
    const dialog = await start();
    const review = within(dialog).getByRole("button", { name: "Review" });
    expect(review.disabled).toBe(true);
    expect(within(dialog).getByText("Choose where these go: JSS1A.")).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText("JSS1A moves to"), { target: { value: "c2" } });
    expect(review.disabled).toBe(false);
  });

  it("says when the session was already promoted", async () => {
    http.get.mockImplementation((path, opts) =>
      path.endsWith("preview/") ? Promise.resolve({ success: true, data: { ...PREVIEW, closed: true } }) : respond(path, opts)
    );
    render(<PromotionWizard onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/2025\/2026 has already been promoted/);
    expect(screen.queryByLabelText("JSS1A moves to")).toBeNull();
  });

  it("shows why the server refused", async () => {
    http.post.mockRejectedValue(
      Object.assign(new Error("Request failed"), {
        status: 400,
        data: { success: false, error: "Request failed", field_errors: { students: ["Ada Obi is in JSS1A and JSS2A, which go to different places: choose where they go."] } },
      })
    );
    const dialog = await start();
    fireEvent.click(within(dialog).getByRole("button", { name: "Review" }));
    fireEvent.click(within(dialog).getByRole("button", { name: /Promote/ }));
    expect((await within(dialog).findByRole("alert")).textContent).toMatch(/Ada Obi is in JSS1A and JSS2A/);
  });

  it("undoes the last promotion", async () => {
    runs = [RUN];
    const onDone = vi.fn();
    http.post.mockResolvedValue({ success: true, data: { ...RUN, undone_at: "2026-07-21T00:00:00Z" } });
    render(<PromotionWizard onClose={vi.fn()} onDone={onDone} />);
    const undo = await screen.findByRole("button", { name: "Undo the 2025/2026 promotion" });
    expect(screen.getByText(/by Grace Eze/)).toBeTruthy();
    fireEvent.click(undo);
    await waitFor(() => expect(http.post).toHaveBeenCalledWith("/api/admin/school/promotion/run-1/undo/", {}, { auth: true }));
    await waitFor(() => expect(screen.queryByRole("button", { name: /Undo/ })).toBeNull());
    expect(onDone).toHaveBeenCalled();
  });

  it("shows why an undo was refused", async () => {
    runs = [RUN];
    http.post.mockRejectedValue(
      Object.assign(new Error("Conflict"), {
        status: 409,
        data: { success: false, error: "Classes have changed since this promotion (Ada Obi). Move pupils by hand instead." },
      })
    );
    render(<PromotionWizard onClose={vi.fn()} />);
    fireEvent.click(await screen.findByRole("button", { name: "Undo the 2025/2026 promotion" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/Classes have changed/);
  });
});

describe("planCounts", () => {
  it("counts each pupil once, by their own destination or their class's", () => {
    const classes = [JSS1A, { ...JSS2A, students: [...JSS2A.students, JSS1A.students[0]] }];
    expect(planCounts(classes, { c1: "c2", c2: "stay" }, { tunde: "graduate" })).toEqual({
      promoted: 1,
      stayed: 1,
      graduated: 1,
      unplanned: 0,
    });
  });
});
