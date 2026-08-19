import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { appendHistory, getHistory, saveTask } from "../src/platform/storage";
import type {
  DownloadHistoryEntry,
  PersistedPackTask,
} from "../src/shared/types";

describe("serialized storage mutations", () => {
  const data: Record<string, unknown> = {};

  beforeEach(() => {
    for (const key of Object.keys(data)) delete data[key];
    vi.stubGlobal("browser", {
      storage: {
        local: {
          get: (key: string) =>
            Promise.resolve({ [key]: structuredClone(data[key]) }),
          set: (values: Record<string, unknown>) => {
            Object.assign(data, structuredClone(values));
            return Promise.resolve();
          },
        },
      },
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  const task = (id: string): PersistedPackTask => ({
    schemaVersion: 1,
    id,
    status: "downloading",
    repository: {
      owner: "acme",
      repo: "widgets",
      commitSha: "a".repeat(40),
      resolvedRef: "main",
    },
    selectedPaths: ["README.md"],
    completedPaths: [],
    failedPaths: [],
    createdAt: "2026-08-19T00:00:00.000Z",
    updatedAt: "2026-08-19T00:00:00.000Z",
  });

  const history = (id: string): DownloadHistoryEntry => ({
    schemaVersion: 1,
    taskId: id,
    repository: "acme/widgets",
    commitSha: "a".repeat(40),
    fileCount: 1,
    failedCount: 0,
    status: "completed",
    createdAt: "2026-08-19T00:00:00.000Z",
  });

  it("keeps concurrent task snapshots", async () => {
    await Promise.all([saveTask(task("task-a")), saveTask(task("task-b"))]);
    expect(
      (data.packTasksV1 as PersistedPackTask[]).map((entry) => entry.id),
    ).toEqual(["task-a", "task-b"]);
  });

  it("keeps concurrent history entries", async () => {
    await Promise.all([
      appendHistory(history("task-a")),
      appendHistory(history("task-b")),
    ]);
    expect((await getHistory()).map((entry) => entry.taskId)).toEqual([
      "task-b",
      "task-a",
    ]);
  });
});
