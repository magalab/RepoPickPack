import type { DownloadHistoryEntry } from "../shared/types";

export interface HistorySummary {
  packs: number;
  files: number;
  failedFiles: number;
  completed: number;
  partial: number;
  cancelled: number;
  failed: number;
}

export function summarizeHistory(
  history: readonly DownloadHistoryEntry[],
): HistorySummary {
  const summary: HistorySummary = {
    packs: history.length,
    files: 0,
    failedFiles: 0,
    completed: 0,
    partial: 0,
    cancelled: 0,
    failed: 0,
  };
  for (const entry of history) {
    summary.files += entry.fileCount;
    summary.failedFiles += entry.failedCount;
    if (entry.status in summary) summary[entry.status] += 1;
  }
  return summary;
}
