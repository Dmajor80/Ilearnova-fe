/**
 * Test helpers: what a request that starts a background job returns.
 * Without a worker the server has already run it, so tests usually give
 * back a finished job: `http.post.mockResolvedValue(jobDone({ created: 2 }))`.
 */
let seq = 0;

const envelope = (job) => ({ success: true, data: { job } });

export function jobDone(result, extra = {}) {
  seq += 1;
  return envelope({
    id: `job-${seq}`,
    kind: "test",
    label: "Test job",
    status: "succeeded",
    done: 1,
    total: 1,
    message: "Done",
    result,
    error: null,
    download_url: null,
    file_name: null,
    created_at: new Date().toISOString(),
    finished_at: new Date().toISOString(),
    ...extra,
  });
}

/** A job that failed with `details` (e.g. `{ rows: { 2: ["email is not valid"] } }`). */
export function jobFailed(details, message = "Some rows need fixing; nothing was saved.") {
  return jobDone(null, { status: "failed", error: { message, details } });
}
