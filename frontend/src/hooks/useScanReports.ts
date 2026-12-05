import { useMemo, useSyncExternalStore } from "react";
import {
  computePeriodReportFromScans,
  computeSummaryFromScans,
  scanStorage,
  sliceScansForThisMonth,
  sliceScansForThisWeek,
  sliceScansForToday,
  type LocalPeriodReport,
  type LocalSummary,
  type ScanRecord,
} from "@/lib/scanStorage";

type ScanReportsSnapshot = {
  scans: ScanRecord[];
  summary: LocalSummary;
  today: LocalPeriodReport;
  week: LocalPeriodReport;
  month: LocalPeriodReport;
};

export function useScanReports(limit = 400): ScanReportsSnapshot {
  const scans = useSyncExternalStore(
    (onStoreChange) => scanStorage.subscribeLocal(onStoreChange),
    () => scanStorage.getCached(limit),
    () => scanStorage.getCached(limit),
  );

  return useMemo(() => {
    const now = Date.now();
    const summary = computeSummaryFromScans(scans);
    const today = computePeriodReportFromScans(sliceScansForToday(scans, now));
    const week = computePeriodReportFromScans(sliceScansForThisWeek(scans, now));
    const month = computePeriodReportFromScans(sliceScansForThisMonth(scans, now));
    return { scans, summary, today, week, month };
  }, [scans]);
}

