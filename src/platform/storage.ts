import type {
  DownloadHistoryEntry,
  PickRecipe,
  PersistedPackTask,
  UserSettings,
} from "../shared/types";

const SETTINGS_KEY = "settingsV1";
const TASKS_KEY = "packTasksV1";
const HISTORY_KEY = "downloadHistoryV1";
const RECIPES_KEY = "pickRecipesV1";
const MAX_HISTORY = 100;
export const MAX_RECIPES = 50;
let mutationQueue: Promise<void> = Promise.resolve();

function serializeMutation<T>(mutation: () => Promise<T>): Promise<T> {
  const result = mutationQueue.then(mutation, mutation);
  mutationQueue = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}
export const DEFAULT_SETTINGS: UserSettings = {
  schemaVersion: 1,
  token: "",
  includeManifest: true,
};

interface ReadSettingsResult {
  settings: UserSettings;
  needsMigration: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export async function getSettings(): Promise<UserSettings> {
  const { settings, needsMigration } = await readSettings();
  if (needsMigration) {
    await serializeMutation(async () => {
      const latest = await readSettings();
      if (latest.needsMigration) await writeSettings(latest.settings);
    });
  }
  return settings;
}

async function readSettings(): Promise<ReadSettingsResult> {
  const stored = await browser.storage.local.get(SETTINGS_KEY);
  const candidate: unknown = stored[SETTINGS_KEY];
  return {
    settings: migrateSettings(candidate),
    needsMigration:
      !candidate ||
      typeof candidate !== "object" ||
      (candidate as { schemaVersion?: unknown }).schemaVersion !== 1,
  };
}

export function migrateSettings(value: unknown): UserSettings {
  if (!value || typeof value !== "object") return { ...DEFAULT_SETTINGS };
  const candidate = value as Record<string, unknown>;
  return {
    schemaVersion: 1,
    token: typeof candidate.token === "string" ? candidate.token : "",
    includeManifest:
      typeof candidate.includeManifest === "boolean"
        ? candidate.includeManifest
        : true,
  };
}

export async function saveSettings(settings: UserSettings): Promise<void> {
  await serializeMutation(() => writeSettings(settings));
}

async function writeSettings(settings: UserSettings): Promise<void> {
  await browser.storage.local.set({ [SETTINGS_KEY]: settings });
}

export async function clearToken(): Promise<void> {
  await serializeMutation(async () => {
    const { settings } = await readSettings();
    await writeSettings({ ...settings, token: "" });
  });
}

export async function saveTask(task: PersistedPackTask): Promise<void> {
  await serializeMutation(async () => {
    const stored = await browser.storage.local.get(TASKS_KEY);
    const tasks = Array.isArray(stored[TASKS_KEY])
      ? (stored[TASKS_KEY] as PersistedPackTask[])
      : [];
    const next = tasks.filter((item) => item.id !== task.id);
    next.push(task);
    await browser.storage.local.set({ [TASKS_KEY]: next.slice(-20) });
  });
}

export async function recoverInterruptedTasks(now: string): Promise<number> {
  const stored = await browser.storage.local.get(TASKS_KEY);
  if (!Array.isArray(stored[TASKS_KEY])) return 0;
  let recovered = 0;
  const terminal = new Set(["completed", "cancelled", "partial", "failed"]);
  const tasks = (stored[TASKS_KEY] as PersistedPackTask[]).map((task) => {
    if (terminal.has(task.status)) return task;
    recovered += 1;
    return {
      ...task,
      status: "failed" as const,
      updatedAt: now,
      error: "The browser stopped the previous task before it completed.",
    };
  });
  if (recovered > 0) await browser.storage.local.set({ [TASKS_KEY]: tasks });
  return recovered;
}

export async function appendHistory(
  entry: DownloadHistoryEntry,
): Promise<void> {
  await serializeMutation(async () => {
    const stored = await browser.storage.local.get(HISTORY_KEY);
    const history = Array.isArray(stored[HISTORY_KEY])
      ? (stored[HISTORY_KEY] as DownloadHistoryEntry[])
      : [];
    history.push(entry);
    await browser.storage.local.set({
      [HISTORY_KEY]: history.slice(-MAX_HISTORY),
    });
  });
}

export async function getHistory(): Promise<DownloadHistoryEntry[]> {
  const stored = await browser.storage.local.get(HISTORY_KEY);
  return migrateHistory(stored[HISTORY_KEY]).reverse();
}

export function migrateHistory(value: unknown): DownloadHistoryEntry[] {
  if (!Array.isArray(value)) return [];
  const allowedStatuses = new Set([
    "completed",
    "partial",
    "cancelled",
    "failed",
  ]);
  return value
    .filter(
      (entry) =>
        isRecord(entry) &&
        entry.schemaVersion === 1 &&
        typeof entry.taskId === "string" &&
        typeof entry.repository === "string" &&
        typeof entry.commitSha === "string" &&
        Number.isInteger(entry.fileCount) &&
        (entry.fileCount as number) >= 0 &&
        Number.isInteger(entry.failedCount) &&
        (entry.failedCount as number) >= 0 &&
        typeof entry.status === "string" &&
        allowedStatuses.has(entry.status) &&
        typeof entry.createdAt === "string",
    )
    .map((entry) => {
      const candidate = entry as Record<string, unknown>;
      return {
        schemaVersion: 1 as const,
        taskId: candidate.taskId as string,
        repository: candidate.repository as string,
        commitSha: candidate.commitSha as string,
        fileCount: candidate.fileCount as number,
        failedCount: candidate.failedCount as number,
        status: candidate.status as DownloadHistoryEntry["status"],
        createdAt: candidate.createdAt as string,
      };
    })
    .slice(-MAX_HISTORY);
}

export async function clearHistory(): Promise<void> {
  await browser.storage.local.remove(HISTORY_KEY);
}

export function validateRecipe(value: PickRecipe): PickRecipe {
  const name = value.name.trim().slice(0, 80);
  if (!name) throw new Error("Recipe name is required.");
  if (value.include.length + value.exclude.length > 100) {
    throw new Error("A recipe can contain at most 100 rules.");
  }
  if (
    value.minBytes !== undefined &&
    value.maxBytes !== undefined &&
    value.minBytes > value.maxBytes
  ) {
    throw new Error("Minimum size must not exceed maximum size.");
  }
  const cleanRules = (rules: string[]): string[] =>
    rules
      .map((rule) => rule.trim())
      .filter(Boolean)
      .slice(0, 100);
  return {
    schemaVersion: 1,
    id: value.id,
    name,
    include: cleanRules(value.include),
    exclude: cleanRules(value.exclude),
    ...(value.minBytes !== undefined && Number.isFinite(value.minBytes)
      ? { minBytes: Math.max(0, value.minBytes) }
      : {}),
    ...(value.maxBytes !== undefined && Number.isFinite(value.maxBytes)
      ? { maxBytes: Math.max(0, value.maxBytes) }
      : {}),
    includeManifest: value.includeManifest,
    namingTemplate: "{repo}-{sha}",
    archiveFormat: "zip",
    lfsHandling: value.lfsHandling,
    directoryStructure: "preserve",
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
  };
}

export async function getRecipes(): Promise<PickRecipe[]> {
  const stored = await browser.storage.local.get(RECIPES_KEY);
  return migrateRecipes(stored[RECIPES_KEY]);
}

export function migrateRecipes(value: unknown): PickRecipe[] {
  if (!Array.isArray(value)) return [];
  const migrated: PickRecipe[] = [];
  for (const recipe of value) {
    if (
      !isRecord(recipe) ||
      recipe.schemaVersion !== 1 ||
      typeof recipe.id !== "string" ||
      typeof recipe.name !== "string" ||
      !Array.isArray(recipe.include) ||
      !recipe.include.every((rule) => typeof rule === "string") ||
      !Array.isArray(recipe.exclude) ||
      !recipe.exclude.every((rule) => typeof rule === "string") ||
      (recipe.minBytes !== undefined &&
        (typeof recipe.minBytes !== "number" ||
          !Number.isFinite(recipe.minBytes))) ||
      (recipe.maxBytes !== undefined &&
        (typeof recipe.maxBytes !== "number" ||
          !Number.isFinite(recipe.maxBytes))) ||
      typeof recipe.includeManifest !== "boolean" ||
      (recipe.lfsHandling !== "pointer" && recipe.lfsHandling !== "skip") ||
      typeof recipe.createdAt !== "string" ||
      typeof recipe.updatedAt !== "string"
    )
      continue;
    try {
      migrated.push(validateRecipe(recipe as unknown as PickRecipe));
    } catch {
      // A malformed record must not prevent other local recipes from loading.
    }
  }
  return migrated.slice(-MAX_RECIPES);
}

export async function saveRecipe(recipe: PickRecipe): Promise<void> {
  const valid = validateRecipe(recipe);
  await serializeMutation(async () => {
    const recipes = await getRecipes();
    const next = recipes.filter((item) => item.id !== valid.id);
    next.push(valid);
    await browser.storage.local.set({
      [RECIPES_KEY]: next.slice(-MAX_RECIPES),
    });
  });
}

export async function deleteRecipe(id: string): Promise<void> {
  await serializeMutation(async () => {
    const recipes = await getRecipes();
    await browser.storage.local.set({
      [RECIPES_KEY]: recipes.filter((recipe) => recipe.id !== id),
    });
  });
}
