import { describe, expect, it } from "vitest";

import { transitionTask } from "../src/core/task-state";
import type { PersistedPackTask } from "../src/shared/types";

const task: PersistedPackTask = {
  schemaVersion: 1,
  id: "task-1",
  status: "downloading",
  repository: {
    owner: "acme",
    repo: "widgets",
    commitSha: "abc",
    resolvedRef: "main",
  },
  selectedPaths: ["README.md"],
  completedPaths: [],
  failedPaths: [],
  createdAt: "2026-08-19T00:00:00.000Z",
  updatedAt: "2026-08-19T00:00:00.000Z",
};

describe("task state", () => {
  it("allows the download lifecycle", () => {
    const packing = transitionTask(task, "packing", "2026-08-19T00:01:00.000Z");
    const saving = transitionTask(
      packing,
      "saving",
      "2026-08-19T00:01:30.000Z",
    );
    expect(
      transitionTask(saving, "completed", "2026-08-19T00:02:00.000Z").status,
    ).toBe("completed");
  });

  it("rejects transitions out of terminal states", () => {
    const failed = transitionTask(task, "failed", "2026-08-19T00:01:00.000Z");
    expect(() =>
      transitionTask(failed, "downloading", "2026-08-19T00:02:00.000Z"),
    ).toThrow(/Invalid task transition/);
  });

  it("allows cancellation while the browser is saving", () => {
    const saving = transitionTask(task, "saving", "2026-08-19T00:01:00.000Z");
    expect(
      transitionTask(saving, "cancelled", "2026-08-19T00:02:00.000Z").status,
    ).toBe("cancelled");
  });
});
