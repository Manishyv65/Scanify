import { useQuery, useQueryClient } from "@tanstack/react-query";
import { scanStorage, type ScanRecord, computeSummaryFromScans } from "@/lib/scanStorage";
import { keepPreviousData } from "@tanstack/react-query";

export function useScans(limit = 200) {
  return useQuery({
    queryKey: ["scans", limit],
    queryFn: () => scanStorage.getAll(limit),
    staleTime: 1000 * 60 * 5,
    placeholderData: keepPreviousData,
  });
}

export function useScanData() {
  const scansQuery = useScans(200);

  const summary = useQuery({
    queryKey: ["scanSummary", scansQuery.data?.length],
    queryFn: () => {
      const scans = scansQuery.data ?? [];
      return computeSummaryFromScans(scans);
    },
    enabled: !!scansQuery.data,
    staleTime: 1000 * 60 * 5,
    placeholderData: keepPreviousData,
  });

  const cachedScans = scanStorage.getCached(200);

  return {
    recentScans: scansQuery.data?.slice(0, 4) ?? cachedScans.slice(0, 4),
    totalScans: summary.data?.totalScans ?? computeSummaryFromScans(cachedScans).totalScans,
    foodCount: summary.data?.foodScans ?? computeSummaryFromScans(cachedScans).foodScans,
    medCount: summary.data?.medicineScans ?? computeSummaryFromScans(cachedScans).medicineScans,
    isLoading: scansQuery.isLoading && cachedScans.length === 0,
  };
}
