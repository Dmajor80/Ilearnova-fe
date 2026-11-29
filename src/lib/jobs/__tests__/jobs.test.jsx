/**
 * Background jobs: a school admin imports 1,200 students; the request
 * answers at once with a queued job, the stream reports "Added 340 of 1,200
 * students", then the job finishes and the summary (or the rows to fix)
 * reaches the page that started it, and the jobs tray in the corner.
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/api/baseClient", () => ({
  apiUrl: (path) => `http://api.test${path}`,
  http: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), del: vi.fn() },
}));
vi.mock("@/api/auth", () => ({
  AUTH_CHANGED_EVENT: "ilearnova:auth-changed",
  authorizedFetch: vi.fn(),
  getTokens: vi.fn(() => ({ access: "token" })),
}));
vi.mock("@/lib/apiHelpers", async (importOriginal) => ({ ...(await importOriginal()), saveBlob: vi.fn() }));

import { http } from "@/api/baseClient";
import { authorizedFetch } from "@/api/auth";
import { apiErrorDetails, saveBlob } from "@/lib/apiHelpers";
import { resultsApi } from "@/api/resultsApi";
import { exportSchoolData } from "@/api/schoolAdminApi";
import JobsTray from "@/components/jobs/JobsTray";
import { jobDone, jobFailed } from "@/test/jobs";
import { createSseParser } from "../sse";
import { getJob, resetJobs, runJob, startJobStream, stopJobStream, upsertJob } from "../jobs";

const queued = (extra = {}) => ({
  id: "job-1",
  kind: "student_import",
  label: "Import 1200 student(s)",
  status: "queued",
  done: 0,
  total: 1200,
  message: "Waiting to start",
  result: null,
  error: null,
  download_url: null,
  file_name: null,
  created_at: new Date().toISOString(),
  finished_at: null,
  ...extra,
});

beforeEach(() => {
  resetJobs();
});

afterEach(() => {
  stopJobStream();
  cleanup();
  vi.clearAllMocks();
  vi.useRealTimers();
});

describe("SSE parser", () => {
  it("reads events split across chunks, skips pings, honours retry", () => {
    const events = [];
    const retries = [];
    const parser = createSseParser({ onEvent: (e) => events.push(e), onRetry: (ms) => retries.push(ms) });
    parser.feed("retry: 3000\n\nevent: snap");
    parser.feed('shot\ndata: [1,\ndata: 2]\n\n: ping\n\n');
    parser.feed('event: job\r\ndata: {"id":"j"}\r\n\r\n');
    expect(retries).toEqual([3000]);
    expect(events).toEqual([
      { event: "snapshot", data: "[1,\n2]" },
      { event: "job", data: '{"id":"j"}' },
    ]);
  });
});

describe("runJob", () => {
  it("resolves at once when the server already ran the job", async () => {
    const job = await runJob(Promise.resolve(jobDone({ created: 2 })));
    expect(job.result).toEqual({ created: 2 });
    expect(authorizedFetch).not.toHaveBeenCalled(); // no stream needed
  });

  it("waits for a queued job, reporting progress, until it finishes", async () => {
    authorizedFetch.mockReturnValue(new Promise(() => {})); // stream never answers here
    const seen = [];
    const running = runJob(Promise.resolve({ success: true, data: { job: queued() } }), {
      onProgress: (job) => seen.push(job.message),
    });
    await waitFor(() => expect(getJob("job-1")).toBeTruthy());
    act(() => upsertJob(queued({ status: "running", done: 340, message: "Added 340 of 1200 students" })));
    act(() => upsertJob(queued({ status: "succeeded", done: 1200, message: "Done", result: { created: 1200 } })));
    const job = await running;
    expect(job.result).toEqual({ created: 1200 });
    expect(seen).toEqual(["Waiting to start", "Added 340 of 1200 students", "Done"]);
  });

  it("polls the job when the stream is down", async () => {
    vi.useFakeTimers();
    authorizedFetch.mockRejectedValue(new Error("offline"));
    http.get.mockResolvedValue({ success: true, data: queued({ status: "succeeded", result: { created: 3 } }) });
    const running = runJob(Promise.resolve({ success: true, data: { job: queued() } }));
    await vi.advanceTimersByTimeAsync(5000);
    expect(http.get).toHaveBeenCalledWith("/api/jobs/job-1/", { auth: true });
    expect((await running).result).toEqual({ created: 3 });
  });

  it("a failed import throws the rows to fix, as a failed request did", async () => {
    const start = Promise.resolve(jobFailed({ rows: { 2: ["email is not valid"] } }));
    const error = await runJob(start).catch((e) => e);
    expect(apiErrorDetails(error).rows).toEqual({ 2: ["email is not valid"] });
  });

  it("a blocked delete throws a 409 with its blockers", async () => {
    const start = Promise.resolve(
      jobFailed({ detail: "This school has 1 payment.", blockers: { payments: 1 } }, "This school has 1 payment.")
    );
    const error = await runJob(start).catch((e) => e);
    expect(error.status).toBe(409);
    expect(error.data).toMatchObject({ error: "This school has 1 payment.", blockers: { payments: 1 } });
  });
});

describe("job stream", () => {
  const streamOf = (text) =>
    new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(text));
      },
    });

  it("fills the store from the snapshot and each job event", async () => {
    const later = queued({ status: "running", done: 10, message: "Added 10 of 1200 students" });
    authorizedFetch.mockResolvedValueOnce({
      ok: true,
      body: streamOf(
        `retry: 3000\n\nevent: snapshot\ndata: ${JSON.stringify([queued()])}\n\n` +
          `event: job\ndata: ${JSON.stringify(later)}\n\n`
      ),
    });
    authorizedFetch.mockReturnValue(new Promise(() => {}));
    startJobStream();
    await waitFor(() => expect(getJob("job-1")?.done).toBe(10));
    expect(authorizedFetch).toHaveBeenCalledWith(
      "http://api.test/api/jobs/stream/",
      expect.objectContaining({ headers: { Accept: "text/event-stream" } })
    );
  });
});

describe("jobs tray", () => {
  it("shows progress, then the file to download, then can be dismissed", async () => {
    authorizedFetch.mockReturnValue(new Promise(() => {}));
    render(<JobsTray />);
    act(() => upsertJob(queued({ status: "running", done: 300, message: "Added 300 of 1200 students" })));
    const tray = screen.getByRole("complementary", { name: "Background tasks" });
    expect(within(tray).getByText("Added 300 of 1200 students")).toBeTruthy();
    expect(within(tray).getByRole("progressbar").getAttribute("aria-valuenow")).toBe("25");

    const blob = new Blob(["a,b"]);
    http.get.mockResolvedValue(blob);
    act(() =>
      upsertJob(
        queued({
          status: "succeeded",
          finished_at: new Date(Date.now() + 1000).toISOString(),
          download_url: "/api/jobs/job-1/download/",
          file_name: "students_export.csv",
        })
      )
    );
    fireEvent.click(within(tray).getByRole("button", { name: /Download students_export.csv/ }));
    await waitFor(() => expect(saveBlob).toHaveBeenCalledWith(blob, "students_export.csv"));

    fireEvent.click(within(tray).getByRole("button", { name: /Dismiss/ }));
    expect(screen.queryByRole("complementary", { name: "Background tasks" })).toBeNull();
  });

  it("leaves out jobs that finished before the page opened", () => {
    render(<JobsTray />);
    act(() => upsertJob(queued({ status: "succeeded", finished_at: "2020-01-01T00:00:00Z" })));
    expect(screen.queryByRole("complementary", { name: "Background tasks" })).toBeNull();
  });
});

describe("callers", () => {
  it("a report card is built in the background, then fetched as a PDF", async () => {
    const pdf = new Blob(["%PDF"]);
    http.post.mockResolvedValue(jobDone({}, { download_url: "/api/jobs/j/download/", file_name: "card.pdf" }));
    http.get.mockResolvedValue(pdf);
    const period = { session: "2025/2026", term: "first" };
    expect(await resultsApi.myReportCard(period)).toBe(pdf);
    expect(http.post).toHaveBeenCalledWith("/api/results/me/report-card/", {}, { auth: true, params: period });
    expect(http.get).toHaveBeenCalledWith("/api/jobs/j/download/", { auth: true, responseType: "blob" });
  });

  it("a school export saves the CSV the job made", async () => {
    const csv = new Blob(["Student ID"]);
    http.post.mockResolvedValue(
      jobDone({ export_type: "financial" }, { download_url: "/api/jobs/x/download/", file_name: "financial_export.csv" })
    );
    http.get.mockResolvedValue(csv);
    await exportSchoolData("financial");
    expect(http.post).toHaveBeenCalledWith("/api/admin/school/export/financial/", {}, { auth: true });
    expect(saveBlob).toHaveBeenCalledWith(csv, "financial_export.csv");
  });

  it("score uploads return what a save returns", async () => {
    http.post.mockResolvedValue(jobDone({ success: true, unpublished: 1, data: [{ id: "r1" }] }));
    const form = new File(["student,ca"], "maths.csv");
    expect(await resultsApi.uploadScores("s1", { session: "2025/2026", term: "first" }, form)).toEqual({
      results: [{ id: "r1" }],
      unpublished: 1,
    });
  });
});
