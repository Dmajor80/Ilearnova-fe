/**
 * Background jobs on the frontend.
 *
 * Slow actions (importing 1,200 students, deleting 300 users, exporting the
 * school's fee records) answer 202 with a job right away. `runJob()` waits
 * for that job to finish — hearing its progress ("Added 340 of 1,200
 * students") over the SSE stream `/api/jobs/stream/` — and resolves with the
 * finished job, or throws an error shaped like a failed request so existing
 * error handling (`apiErrorDetails`, 409 "blocked" dialogs) keeps working.
 *
 * The stream runs once per signed-in tab and keeps a store of jobs that the
 * jobs tray reads (`useJobs`), so a job keeps reporting after its page is
 * left.
 */
import { useSyncExternalStore } from "react";
import { apiUrl } from "@/api/baseClient";
import { authorizedFetch, getTokens } from "@/api/auth";
import { jobsApi } from "@/api/jobsApi";
import { saveBlob } from "@/lib/apiHelpers";
import { createSseParser } from "./sse";

const FINISHED = new Set(["succeeded", "failed"]);
export const isFinished = (job) => FINISHED.has(job?.status);

// How often a waiting job is also fetched directly, in case the stream is
// down (a proxy that buffers, a dropped connection).
export const POLL_MS = 5000;
const MAX_BACKOFF_MS = 30000;

// --- store -------------------------------------------------------------

const jobs = new Map();
const dismissed = new Set();
const listeners = new Set();
let snapshot = [];

const emit = () => {
  snapshot = [...jobs.values()].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  listeners.forEach((fn) => fn());
};

/** Add or update a job; an update never loses a result already known. */
export function upsertJob(job) {
  if (!job?.id) return;
  const old = jobs.get(job.id);
  if (old && isFinished(old) && !isFinished(job)) return; // stale event
  jobs.set(job.id, { ...old, ...job, result: job.result ?? old?.result ?? null });
  emit();
}

export function dismissJob(id) {
  dismissed.add(id);
  emit();
}

export const isDismissed = (id) => dismissed.has(id);

function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Every job this tab knows of, newest first. */
export function useJobs() {
  return useSyncExternalStore(subscribe, () => snapshot, () => snapshot);
}

export function getJob(id) {
  return jobs.get(id) || null;
}

/** Forget everything (sign-out, tests). */
export function resetJobs() {
  jobs.clear();
  dismissed.clear();
  emit();
}

// --- stream ------------------------------------------------------------

let controller = null;
let retryMs = 3000;

const sleep = (ms, signal) =>
  new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => {
      clearTimeout(timer);
      resolve();
    });
  });

function handle({ event, data }) {
  let parsed;
  try {
    parsed = JSON.parse(data);
  } catch {
    return;
  }
  if (event === "snapshot" && Array.isArray(parsed)) parsed.forEach(upsertJob);
  else if (event === "job") upsertJob(parsed);
}

async function readStream(signal) {
  const res = await authorizedFetch(apiUrl("/api/jobs/stream/"), {
    headers: { Accept: "text/event-stream" },
    signal,
  });
  if (!res.ok || !res.body) throw new Error(`Job stream unavailable (${res.status})`);
  const parser = createSseParser({ onEvent: handle, onRetry: (ms) => (retryMs = ms) });
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    parser.feed(decoder.decode(value, { stream: true }));
  }
}

async function run(signal) {
  let failures = 0;
  while (!signal.aborted && getTokens().access) {
    try {
      await readStream(signal);
      failures = 0; // the server closes after a while; reconnect at once
    } catch {
      if (signal.aborted) return;
      failures += 1;
    }
    if (signal.aborted) return;
    await sleep(failures ? Math.min(retryMs * 2 ** (failures - 1), MAX_BACKOFF_MS) : 0, signal);
  }
  if (controller?.signal === signal) controller = null;
}

/** Start listening (no-op when signed out or already listening). */
export function startJobStream() {
  if (controller || typeof window === "undefined" || !getTokens().access) return;
  if (typeof ReadableStream === "undefined") return; // very old browsers: polling only
  controller = new AbortController();
  run(controller.signal);
}

export function stopJobStream() {
  controller?.abort();
  controller = null;
}

/** Signed in as someone else (or out): drop the old account's jobs. */
export function restartJobStream() {
  stopJobStream();
  resetJobs();
  startJobStream();
}

// --- running a job -----------------------------------------------------

/** The error a failed job throws: like a failed request's, so callers'
 * error handling applies. `data.field_errors` holds the job's validation
 * errors (e.g. `rows`), `data.blockers` what blocked a delete (status 409). */
export function jobError(job) {
  const message = job?.error?.message || "Something went wrong. Please try again.";
  const details = job?.error?.details;
  const { blockers, ...fields } = details && typeof details === "object" && !Array.isArray(details) ? details : {};
  const error = new Error(message);
  error.status = blockers ? 409 : 400;
  error.data = {
    error: message,
    ...(blockers ? { blockers } : {}),
    ...(Object.keys(fields).length ? { field_errors: fields } : {}),
  };
  error.job = job;
  return error;
}

function waitFor(id, onProgress) {
  return new Promise((resolve) => {
    let last = null;
    const check = () => {
      const job = jobs.get(id);
      if (!job) return false;
      if (job !== last) {
        last = job;
        onProgress?.(job);
      }
      if (isFinished(job)) {
        stop();
        resolve(job);
        return true;
      }
      return false;
    };
    const unsubscribe = subscribe(check);
    const poll = setInterval(async () => {
      try {
        upsertJob(await jobsApi.get(id));
      } catch {
        // keep waiting; the stream may still deliver it
      }
    }, POLL_MS);
    const stop = () => {
      unsubscribe();
      clearInterval(poll);
    };
    check();
  });
}

/**
 * Wait for the job a request started. `start` is the request's promise (its
 * body is `{ success, data: { job } }`). Resolves with the finished job
 * (`result`, `download_url`); throws `jobError(job)` if it failed.
 * `onProgress(job)` hears each update.
 */
export async function runJob(start, { onProgress } = {}) {
  const payload = await start;
  const job = payload?.data?.job || payload?.job;
  if (!job?.id) throw new Error("The server did not start a background job.");
  upsertJob(job);
  if (!isFinished(job)) startJobStream(); // a server without a worker ran it already
  const finished = await waitFor(job.id, onProgress);
  if (finished.status === "failed") throw jobError(finished);
  return finished;
}

/** Save the file a finished job made (an export, a report card). */
export async function downloadJobFile(job) {
  const blob = await jobsApi.file(job);
  saveBlob(blob, job.file_name || "download");
  return blob;
}

/** "Added 340 of 1,200 students", or the job's latest message. */
export function progressText(job) {
  if (!job) return "";
  if (job.status === "queued") return "Waiting to start…";
  return job.message || "Working…";
}

/** 0–100, or null when the job hasn't said how much there is. */
export function progressPercent(job) {
  if (!job?.total) return null;
  return Math.min(100, Math.round((job.done / job.total) * 100));
}
