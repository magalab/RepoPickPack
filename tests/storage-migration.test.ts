import { describe, expect, it } from "vitest";

import {
  DEFAULT_SETTINGS,
  migrateHistory,
  migrateRecipes,
  migrateSettings,
} from "../src/platform/storage";

describe("settings migration", () => {
  it("migrates unversioned settings", () => {
    expect(
      migrateSettings({ token: "secret", includeManifest: false }),
    ).toEqual({
      schemaVersion: 1,
      token: "secret",
      includeManifest: false,
    });
  });

  it("uses safe defaults for malformed data", () => {
    expect(migrateSettings({ token: 42, includeManifest: "yes" })).toEqual(
      DEFAULT_SETTINGS,
    );
  });

  it("drops malformed collection records and unknown sensitive fields", () => {
    const history = migrateHistory([
      {
        schemaVersion: 1,
        taskId: "task-1",
        repository: "acme/widgets",
        commitSha: "abc",
        fileCount: 1,
        failedCount: 0,
        status: "completed",
        createdAt: "2026-08-19T00:00:00.000Z",
        token: "must-not-survive",
      },
      { schemaVersion: 1, taskId: 42 },
    ]);
    expect(history).toHaveLength(1);
    expect(history[0]).not.toHaveProperty("token");

    const recipes = migrateRecipes([
      {
        schemaVersion: 1,
        id: "recipe-1",
        name: "Source files",
        include: ["src/**"],
        exclude: [],
        includeManifest: true,
        lfsHandling: "pointer",
        createdAt: "2026-08-19T00:00:00.000Z",
        updatedAt: "2026-08-19T00:00:00.000Z",
        token: "must-not-survive",
      },
      { schemaVersion: 1, id: "broken", name: 3 },
    ]);
    expect(recipes).toHaveLength(1);
    expect(recipes[0]).not.toHaveProperty("token");
  });
});
