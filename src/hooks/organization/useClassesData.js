import { useState, useEffect, useCallback, useRef } from "react";
import { http } from "@/api/baseClient";
import { useOrganization } from "@/context/OrganizationContext";
import useNotification from "@/hooks/useNotification";
import { parseError, getUserFriendlyMessage, getNotificationType } from "@/lib/errorHandler";
import useApiCircuitBreaker from "@/hooks/useApiCircuitBreaker";

/**
 * Loads classes from the organization-admin endpoint, scoped to the caller's organization.
 */
export default function useClassesData({ page = 1, search = "" } = {}) {
  const { loading: organizationLoading } = useOrganization();
  const notification = useNotification("info", 5000);

  const circuitBreaker = useApiCircuitBreaker({
    maxRetries: 3,
    retryDelay: 60000,
    autoReset: false
  });
  const circuitBreakerRef = useRef(circuitBreaker);
  circuitBreakerRef.current = circuitBreaker;
  const {
    resetAllEndpoints
  } = circuitBreaker;
  const { notify } = notification;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [classes, setClasses] = useState([]);
  const [count, setCount] = useState(0);
  const [next, setNext] = useState(null);
  const [previous, setPrevious] = useState(null);
  const [mutating, setMutating] = useState(false);

  const fetchClasses = useCallback(async () => {
    if (organizationLoading) return;

    const endpointName = "classes";
    const { shouldCallEndpoint, endpointErrors, markEndpointFailed } = circuitBreakerRef.current;

    if (!shouldCallEndpoint(endpointName)) {
      throw new Error(endpointErrors[endpointName]?.message || "Classes are temporarily unavailable. Please try again in a minute.");
    }

    try {
      const params = {
        page,
        page_size: 20,
        search: search.trim() || undefined,
      };
      const payload = await http.get("/api/admin/school/classes/", {
        auth: true,
        params
      });
      const data = payload?.data ?? payload;
      const results = Array.isArray(data?.classes)
        ? data.classes
        : Array.isArray(data?.results)
          ? data.results
          : Array.isArray(data)
            ? data
            : [];
      const pagination = data?.pagination;
      setClasses(results);
      setCount(typeof pagination?.total === "number"
        ? pagination.total
        : typeof data?.count === "number"
          ? data.count
          : results.length);
      setNext(pagination ? Boolean(pagination.has_next) : data?.next ?? null);
      setPrevious(pagination ? Boolean(pagination.has_prev) : data?.previous ?? null);

      setError(null);
      return results;
    } catch (err) {
      const appError = parseError(err, { action: "fetch_classes" });
      const userMessage = getUserFriendlyMessage(appError);
      const notificationType = getNotificationType(appError);

      setError(appError);
      markEndpointFailed(endpointName, userMessage);
      notify(`Classes unavailable: ${userMessage}`, notificationType);

      console.warn("Failed to fetch classes:", err);
      throw appError;
    }
  }, [
    notify,
    page,
    search,
    organizationLoading
  ]);

  /**
   * Create several classes in one request. On failure the original request
   * error is rethrown (its `data` carries per-row reasons) so the form can
   * show them next to the class they concern.
   */
  const createClasses = useCallback(async (classes) => {
    setMutating(true);
    try {
      const payload = await http.post("/api/admin/school/classes/bulk/", { classes }, { auth: true });
      const data = payload?.data ?? payload;
      notify(classes.length === 1 ? "Class created." : `${classes.length} classes created.`, "success");
      try {
        await fetchClasses();
      } catch {
        // fetchClasses already reports why the list could not be reloaded.
      }
      return data;
    } catch (err) {
      console.warn("Failed to create classes:", err);
      throw err;
    } finally {
      setMutating(false);
    }
  }, [notify, fetchClasses]);

  const reload = useCallback(async () => {
    try {
      await fetchClasses();
    } catch {
      // fetchClasses already reports why the list could not be reloaded.
    }
  }, [fetchClasses]);

  /** Change one class (name, teacher, description, is_active). Rethrows the request error. */
  const updateClass = useCallback(async (id, changes) => {
    setMutating(true);
    try {
      const payload = await http.patch(`/api/admin/school/classes/${id}/`, changes, { auth: true });
      notify("Class updated.", "success");
      await reload();
      return payload?.data ?? payload;
    } finally {
      setMutating(false);
    }
  }, [notify, reload]);

  /** `{ can_delete, reason, blockers, related }` for a class, before asking to delete it. */
  const checkDeleteClass = useCallback(async (id) => {
    const payload = await http.get(`/api/admin/school/classes/${id}/delete-check/`, { auth: true });
    return payload?.data ?? payload;
  }, []);

  /** Delete a class. A class in use is refused (409) and the error is rethrown. */
  const deleteClass = useCallback(async (id, name) => {
    setMutating(true);
    try {
      await http.del(`/api/admin/school/classes/${id}/`, { auth: true });
      notify(name ? `${name} deleted.` : "Class deleted.", "success");
      await reload();
    } finally {
      setMutating(false);
    }
  }, [notify, reload]);

  /** Move every student in class `id` to class `toClass`. Rethrows the request error. */
  const moveStudents = useCallback(async (id, toClass) => {
    setMutating(true);
    try {
      const payload = await http.post(`/api/admin/school/classes/${id}/move-students/`, { to_class: toClass }, { auth: true });
      notify(payload?.message || "Students moved.", "success");
      await reload();
      return payload?.data ?? payload;
    } finally {
      setMutating(false);
    }
  }, [notify, reload]);

  const refreshData = useCallback(async (resetFailures = false) => {
    if (organizationLoading) return;

    if (resetFailures) {
      resetAllEndpoints();
    }
    setLoading(true);
    setError(null);
    try {
      await fetchClasses();
    } catch (err) {
      const appError = parseError(err, { action: "refresh_classes" });
      setError(appError);
    } finally {
      setLoading(false);
    }
  }, [fetchClasses, resetAllEndpoints, organizationLoading]);

  useEffect(() => {
    if (!organizationLoading) refreshData();
  }, [organizationLoading, refreshData]);

  return {
    loading,
    error,
    classes,
    count,
    next,
    previous,
    mutating,

    failedEndpoints: circuitBreaker.failedEndpoints,
    endpointErrors: circuitBreaker.endpointErrors,

    refreshData,
    resetFailedEndpoints: circuitBreaker.resetAllEndpoints,
    createClasses,
    updateClass,
    checkDeleteClass,
    deleteClass,
    moveStudents,

    notification
  };
}
