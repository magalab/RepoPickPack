import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  MAX_RECIPES,
  appendHistory,
  getHistory,
  getRecipes,
  saveRecipe,
  validateRecipe,
} from "../src/platform/storage";
import type { PickRecipe } from "../src/shared/types";

const makeRecipe = (index: number): PickRecipe => ({
  schemaVersion: 1,
  id: `recipe-${index}`,
  name: `Recipe ${index}`,
  include: ["src/**"],
  exclude: ["**/*.test.*"],
  includeManifest: true,
  namingTemplate: "{repo}-{sha}",
  archiveFormat: "zip",
  lfsHandling: "pointer",
  directoryStructure: "preserve",
  createdAt: "2026-08-19T00:00:00.000Z",
  updatedAt: "2026-08-19T00:00:00.000Z",
});

describe("recipes and history", () => {
  const data: Record<string, unknown> = {};

  beforeEach(() => {
    for (const key of Object.keys(data)) delete data[key];
    vi.stubGlobal("browser", {
      storage: {
        local: {
          get: (key: string) => Promise.resolve({ [key]: data[key] }),
          set: (values: Record<string, unknown>) => {
            Object.assign(data, values);
            return Promise.resolve();
          },
          remove: (key: string) => {
            delete data[key];
            return Promise.resolve();
          },
        },
      },
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  it("normalizes recipes without retaining unknown sensitive fields", () => {
    const input = { ...makeRecipe(1), token: "must-not-survive" };
    const result = validateRecipe(input);
    expect(result).not.toHaveProperty("token");
  });

  it("rejects an inverted file-size range", () => {
    expect(() =>
      validateRecipe({ ...makeRecipe(1), minBytes: 20, maxBytes: 10 }),
    ).toThrow(/Minimum size/);
  });

  it("keeps only the newest recipes", async () => {
    for (let index = 0; index < MAX_RECIPES + 2; index += 1) {
      await saveRecipe(makeRecipe(index));
    }
    const recipes = await getRecipes();
    expect(recipes).toHaveLength(MAX_RECIPES);
    expect(recipes[0]?.id).toBe("recipe-2");
  });

  it("keeps only the newest 100 history entries", async () => {
    for (let index = 0; index < 102; index += 1) {
      await appendHistory({
        schemaVersion: 1,
        taskId: `task-${index}`,
        repository: "acme/widgets",
        commitSha: "abc",
        fileCount: 1,
        failedCount: 0,
        status: "completed",
        createdAt: new Date(index).toISOString(),
      });
    }
    const history = await getHistory();
    expect(history).toHaveLength(100);
    expect(history[0]?.taskId).toBe("task-101");
    expect(history.at(-1)?.taskId).toBe("task-2");
  });
});
