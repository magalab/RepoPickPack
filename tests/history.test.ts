import { describe, expect, it } from "vitest";

import { summarizeHistory } from "../src/core/history";
import type { DownloadHistoryEntry } from "../src/shared/types";

const entry = (
  status: DownloadHistoryEntry["status"],
  fileCount: number,
  failedCount: number,
): DownloadHistoryEntry => ({
  schemaVersion: 1,
  taskId: `${status}-${fileCount}`,
  repository: "acme/widgets",
  commitSha: "abc",
  fileCount,
  failedCount,
  status,
  createdAt: "2026-08-19T00:00:00.000Z",
});

describe("download history summary", () => {
  it("aggregates bounded local history without repository content", () => {
    expect(
      summarizeHistory([
        entry("completed", 3, 0),
        entry("partial", 4, 1),
        entry("cancelled", 2, 0),
        entry("failed", 1, 1),
      ]),
    ).toEqual({
      packs: 4,
      files: 10,
      failedFiles: 2,
      completed: 1,
      partial: 1,
      cancelled: 1,
      failed: 1,
    });
  });
});
