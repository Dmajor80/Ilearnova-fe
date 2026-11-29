import { useState, useCallback } from "react";
import useNotification from "@/hooks/useNotification";
import { exportSchoolData as runExport } from "@/api/schoolAdminApi";
import { parseError, getUserFriendlyMessage, getNotificationType } from "@/lib/errorHandler";
import { progressText } from "@/lib/jobs/jobs";

/**
 * Export school data (students, teachers or fee records) as CSV. The server
 * builds the file in the background; `progress` says how far it got.
 */
export default function useSchoolExport() {
  const notification = useNotification("info", 5000);
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState("");

  const exportSchoolData = useCallback(
    async ({ type = "students" } = {}) => {
      setExporting(true);
      setProgress("");
      try {
        const job = await runExport(type, { onProgress: (j) => setProgress(progressText(j)) });
        notification.notify("Export downloaded", "success");
        return job;
      } catch (err) {
        const appError = parseError(err, { action: "export_school_data" });
        notification.notify(`Export failed: ${getUserFriendlyMessage(appError)}`, getNotificationType(appError));
        throw appError;
      } finally {
        setExporting(false);
        setProgress("");
      }
    },
    [notification]
  );

  return { exporting, progress, exportSchoolData, notification };
}
