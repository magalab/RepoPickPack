import { GitHubApi } from "../../adapters/github/api";
import { parseGitHubUrl } from "../../adapters/github/url-parser";
import { filterByRules, parseRuleList, type PickRules } from "../../core/glob";
import { MAX_FILE_BYTES, MAX_PACK_FILES } from "../../core/limits";
import { sanitizeArchiveName } from "../../core/naming";
import { commonDirectories, filesUnderPrefix } from "../../core/selection";
import {
  preparePullSelection,
  type SkippedPullFile,
} from "../../github-page/pull-selection";
import { getRecipes, getSettings, saveRecipe } from "../../platform/storage";
import type {
  ApiStatus,
  PickRecipe,
  PullRequestInfo,
  RepositoryFile,
  ResolvedRepository,
  StartPackPayload,
} from "../../shared/types";

import "./style.css";

const ROOT_ID = "repopickpack-root";

export default defineContentScript({
  matches: ["https://github.com/*/*"],
  runAt: "document_idle",
  main() {
    mount();
    document.addEventListener("turbo:load", mount);
    window.addEventListener("popstate", mount);
  },
});

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}

function mount(): void {
  document.getElementById(ROOT_ID)?.remove();
  if (!parseGitHubUrl(location.href)) return;
  const root = element("div", "rpp-root");
  root.id = ROOT_ID;
  const button = element("button", "rpp-launch");
  button.type = "button";
  button.textContent = "Pick & Pack";
  button.addEventListener("click", () => void openPicker(root));
  root.append(button);
  document.body.append(root);
}

async function openPicker(root: HTMLElement): Promise<void> {
  const launch = root.querySelector<HTMLButtonElement>(".rpp-launch");
  if (!launch) return;
  launch.disabled = true;
  launch.textContent = "Loading…";
  try {
    const context = parseGitHubUrl(location.href);
    if (!context) throw new Error("Open a GitHub repository page first.");
    const settings = await getSettings();
    const recipes = await getRecipes();
    const api = new GitHubApi(settings.token);
    if (context.pullNumber) {
      const pull = await api.getPullRequest(
        context.owner,
        context.repo,
        context.pullNumber,
      );
      if (pull.partial) {
        throw new Error(
          "This pull request reaches GitHub's 3,000-file API limit. The result may be incomplete, so packing is disabled.",
        );
      }
      renderPullChooser(root, api, pull, settings.includeManifest, recipes);
      return;
    }
    const repository = await api.resolve(context);
    const result = await api.getFiles(repository);
    renderDialog(
      root,
      repository,
      result.files,
      settings.includeManifest,
      recipes,
      [],
      api.getStatus(),
    );
  } catch (error) {
    launch.disabled = false;
    launch.textContent = "Pick & Pack";
    window.alert(
      error instanceof Error
        ? error.message
        : "Unable to load repository files.",
    );
  }
}

function renderPullChooser(
  root: HTMLElement,
  api: GitHubApi,
  pull: PullRequestInfo,
  includeManifest: boolean,
  recipes: PickRecipe[],
): void {
  const dialog = element("dialog", "rpp-dialog rpp-choice");
  const heading = element("h2");
  heading.textContent = `Pull Request #${pull.number}`;
  const explanation = element("p", "rpp-muted");
  explanation.textContent =
    "Choose the immutable commit used to read changed file content.";
  const source = element("select", "rpp-select");
  const sourceOptions: Array<[string, string]> = [
    ["head", `Head ${pull.headSha.slice(0, 12)}`],
    ["base", `Base ${pull.baseSha.slice(0, 12)}`],
  ];
  if (pull.mergeCommitSha) {
    sourceOptions.push([
      "merge",
      `Merge commit ${pull.mergeCommitSha.slice(0, 12)}`,
    ]);
  }
  for (const [value, label] of sourceOptions) {
    const option = element("option");
    option.value = value;
    option.textContent = label;
    source.append(option);
  }
  const scope = element("select", "rpp-select");
  const allChanges = element("option");
  allChanges.value = "changes";
  allChanges.textContent = "Added and modified files";
  const additions = element("option");
  additions.value = "added";
  additions.textContent = "Added files only";
  scope.append(allChanges, additions);
  const status = element("p", "rpp-muted");
  status.textContent = `${pull.files.length} changed files`;
  const actions = element("div", "rpp-actions");
  const cancel = element("button");
  cancel.type = "button";
  cancel.textContent = "Cancel";
  cancel.addEventListener("click", () => dialog.close());
  const proceed = element("button", "rpp-primary");
  proceed.type = "button";
  proceed.textContent = "Continue";
  proceed.addEventListener("click", () => {
    proceed.disabled = true;
    status.textContent = "Resolving changed files…";
    const contentSource =
      source.value === "base"
        ? "base"
        : source.value === "merge"
          ? "merge"
          : "head";
    void preparePullSelection(api, pull, contentSource, scope.value === "added")
      .then(({ repository, files, skipped }) => {
        dialog.close();
        renderDialog(
          root,
          repository,
          files,
          includeManifest,
          recipes,
          skipped,
          api.getStatus(),
          {
            number: pull.number,
            baseSha: pull.baseSha,
            headSha: pull.headSha,
            contentSource,
            ...(pull.mergeCommitSha
              ? { mergeCommitSha: pull.mergeCommitSha }
              : {}),
            partial: false,
            paginated: pull.paginated,
          },
          true,
        );
      })
      .catch((error: unknown) => {
        status.textContent =
          error instanceof Error
            ? error.message
            : "Unable to resolve pull request files.";
        proceed.disabled = false;
      });
  });
  actions.append(cancel, proceed);
  dialog.append(heading, explanation, source, scope, status, actions);
  dialog.addEventListener("close", () => {
    dialog.remove();
    const launch = root.querySelector<HTMLButtonElement>(".rpp-launch");
    if (launch) {
      launch.disabled = false;
      launch.textContent = "Pick & Pack";
    }
  });
  root.append(dialog);
  dialog.showModal();
}

function renderDialog(
  root: HTMLElement,
  repository: ResolvedRepository,
  allFiles: RepositoryFile[],
  includeManifest: boolean,
  recipes: PickRecipe[],
  additionalSkipped: SkippedPullFile[],
  apiStatus: ApiStatus,
  pullRequest?: NonNullable<StartPackPayload["pullRequest"]>,
  initiallySelected = false,
): void {
  const dialog = element("dialog", "rpp-dialog");
  const heading = element("h2");
  heading.textContent = `${repository.owner}/${repository.repo}`;
  const commit = element("p", "rpp-muted");
  commit.textContent = `Pinned to ${repository.commitSha}`;
  const search = element("input", "rpp-search");
  search.type = "search";
  search.placeholder = "Filter paths";
  const rulesBox = element("details", "rpp-rules");
  const rulesSummary = element("summary");
  rulesSummary.textContent = "Smart Pick rules";
  const recipeSelect = element("select", "rpp-select");
  const recipePlaceholder = element("option");
  recipePlaceholder.value = "";
  recipePlaceholder.textContent = "Choose a saved recipe";
  recipeSelect.append(recipePlaceholder);
  for (const recipe of recipes) {
    const option = element("option");
    option.value = recipe.id;
    option.textContent = recipe.name;
    recipeSelect.append(option);
  }
  const includeLabel = element("label");
  includeLabel.textContent = "Include patterns";
  const includeInput = element("textarea");
  includeInput.placeholder = "src/**, README.md, LICENSE";
  includeInput.rows = 2;
  const excludeLabel = element("label");
  excludeLabel.textContent = "Exclude patterns";
  const excludeInput = element("textarea");
  excludeInput.placeholder = "**/*.test.*, **/fixtures/**, **/*.map";
  excludeInput.rows = 2;
  const sizeFields = element("div", "rpp-size-fields");
  const minimumSize = element("input");
  minimumSize.type = "number";
  minimumSize.min = "0";
  minimumSize.step = "0.1";
  minimumSize.placeholder = "Minimum MiB";
  minimumSize.setAttribute("aria-label", "Minimum file size in MiB");
  const maximumSize = element("input");
  maximumSize.type = "number";
  maximumSize.min = "0";
  maximumSize.step = "0.1";
  maximumSize.placeholder = "Maximum MiB";
  maximumSize.setAttribute("aria-label", "Maximum file size in MiB");
  sizeFields.append(minimumSize, maximumSize);
  const applyRules = element("button");
  applyRules.type = "button";
  applyRules.textContent = "Apply rules";
  const ruleStatus = element("p", "rpp-muted");
  const manifestLabel = element("label", "rpp-inline");
  const manifestInput = element("input");
  manifestInput.type = "checkbox";
  manifestInput.checked = includeManifest;
  const manifestText = element("span");
  manifestText.textContent = "Include Pack Manifest";
  manifestLabel.append(manifestInput, manifestText);
  const lfsLabel = element("label");
  lfsLabel.textContent = "Git LFS pointers";
  const lfsSelect = element("select", "rpp-select");
  const keepPointer = element("option");
  keepPointer.value = "pointer";
  keepPointer.textContent = "Keep pointer files";
  const skipPointer = element("option");
  skipPointer.value = "skip";
  skipPointer.textContent = "Skip pointer files";
  lfsSelect.append(keepPointer, skipPointer);
  const recipeName = element("input", "rpp-recipe-name");
  recipeName.placeholder = "Recipe name";
  const saveRecipeButton = element("button");
  saveRecipeButton.type = "button";
  saveRecipeButton.textContent = "Save recipe";
  rulesBox.append(
    rulesSummary,
    recipeSelect,
    includeLabel,
    includeInput,
    excludeLabel,
    excludeInput,
    sizeFields,
    applyRules,
    manifestLabel,
    lfsLabel,
    lfsSelect,
    recipeName,
    saveRecipeButton,
    ruleStatus,
  );
  const directory = element("select", "rpp-select");
  const all = element("option");
  all.value = "";
  all.textContent = "All directories";
  directory.append(all);
  for (const path of commonDirectories(allFiles)) {
    const option = element("option");
    option.value = path;
    option.textContent = path;
    directory.append(option);
  }
  const count = element("p", "rpp-count");
  const packSummary = element("p", "rpp-muted");
  packSummary.textContent = `Archive ${sanitizeArchiveName(`${repository.repo}-${repository.commitSha.slice(0, 8)}`)}.zip · original directory structure`;
  const apiSummary = element("p", "rpp-muted");
  apiSummary.textContent = [
    `${apiStatus.requestCount} API request(s)`,
    apiStatus.rateLimitRemaining === null
      ? "rate limit unknown"
      : `${apiStatus.rateLimitRemaining} requests remaining`,
    apiStatus.truncated ? "tree fallback used" : "complete tree response",
    apiStatus.paginated ? "paginated response" : "single-page response",
  ].join(" · ");
  const risk = element("p", "rpp-risk");
  const list = element("div", "rpp-list");
  const selected = new Set<string>();
  if (initiallySelected) {
    for (const file of allFiles) selected.add(file.path);
  }
  const ruleExcluded = new Set<string>();
  let activeRules: PickRules = { include: [], exclude: [] };
  let activeTaskId: string | null = null;

  const updateSummary = (): void => {
    const chosen = allFiles.filter((file) => selected.has(file.path));
    const knownBytes = chosen.reduce((sum, file) => sum + (file.size ?? 0), 0);
    const unknownSizes = chosen.filter((file) => file.size === null).length;
    count.textContent = `${chosen.length} file(s) · ${commonDirectories(chosen).length} director${commonDirectories(chosen).length === 1 ? "y" : "ies"} · ${(knownBytes / 1024 / 1024).toFixed(1)} MB known${unknownSizes > 0 ? ` · ${unknownSizes} unknown size` : ""} · ${ruleExcluded.size} rule-excluded`;
    const warnings: string[] = [];
    if (chosen.length > MAX_PACK_FILES)
      warnings.push(`Limit exceeded: select at most ${MAX_PACK_FILES} files.`);
    const oversized = chosen.filter(
      (file) => file.size !== null && file.size > MAX_FILE_BYTES,
    );
    if (oversized.length > 0)
      warnings.push(`${oversized.length} file(s) exceed the 100 MB limit.`);
    if (knownBytes > 250 * 1024 * 1024)
      warnings.push("Large packs may use substantial browser memory.");
    risk.textContent = warnings.join(" ");
  };

  const renderFiles = (): void => {
    list.replaceChildren();
    const query = search.value.trim().toLocaleLowerCase();
    const candidates = filesUnderPrefix(allFiles, directory.value).filter(
      (file) => file.path.toLocaleLowerCase().includes(query),
    );
    for (const file of candidates) {
      const label = element("label", "rpp-file");
      const checkbox = element("input");
      checkbox.type = "checkbox";
      checkbox.checked = selected.has(file.path);
      checkbox.addEventListener("change", () => {
        if (checkbox.checked) selected.add(file.path);
        else selected.delete(file.path);
        updateSummary();
      });
      const text = element("span");
      text.textContent = file.path;
      label.append(checkbox, text);
      list.append(label);
    }
    updateSummary();
  };
  search.addEventListener("input", renderFiles);
  directory.addEventListener("change", renderFiles);
  applyRules.addEventListener("click", () => {
    try {
      const minBytes = parseSizeMiB(minimumSize.value);
      const maxBytes = parseSizeMiB(maximumSize.value);
      if (
        minBytes !== undefined &&
        maxBytes !== undefined &&
        minBytes > maxBytes
      )
        throw new Error("Minimum size must not exceed maximum size.");
      activeRules = {
        include: parseRuleList(includeInput.value),
        exclude: parseRuleList(excludeInput.value),
        ...(minBytes !== undefined ? { minBytes } : {}),
        ...(maxBytes !== undefined ? { maxBytes } : {}),
      };
      const result = filterByRules(allFiles, activeRules);
      selected.clear();
      ruleExcluded.clear();
      for (const file of result.included) selected.add(file.path);
      for (const file of result.excluded) ruleExcluded.add(file.path);
      ruleStatus.textContent = `${result.included.length} matched · ${result.excluded.length} excluded${result.unknownSize.length > 0 ? ` · ${result.unknownSize.length} unknown size` : ""}`;
      renderFiles();
    } catch (error) {
      ruleStatus.textContent =
        error instanceof Error ? error.message : "Invalid selection rule.";
    }
  });
  recipeSelect.addEventListener("change", () => {
    const recipe = recipes.find((item) => item.id === recipeSelect.value);
    if (!recipe) return;
    includeInput.value = recipe.include.join(", ");
    excludeInput.value = recipe.exclude.join(", ");
    minimumSize.value =
      recipe.minBytes === undefined
        ? ""
        : String(recipe.minBytes / 1024 / 1024);
    maximumSize.value =
      recipe.maxBytes === undefined
        ? ""
        : String(recipe.maxBytes / 1024 / 1024);
    manifestInput.checked = recipe.includeManifest;
    lfsSelect.value = recipe.lfsHandling;
    applyRules.click();
  });
  saveRecipeButton.addEventListener("click", () => {
    const name = recipeName.value.trim();
    if (!name) {
      ruleStatus.textContent = "Enter a recipe name.";
      return;
    }
    const now = new Date().toISOString();
    let recipeMinBytes: number | undefined;
    let recipeMaxBytes: number | undefined;
    try {
      recipeMinBytes = parseSizeMiB(minimumSize.value);
      recipeMaxBytes = parseSizeMiB(maximumSize.value);
      if (
        recipeMinBytes !== undefined &&
        recipeMaxBytes !== undefined &&
        recipeMinBytes > recipeMaxBytes
      )
        throw new Error("Minimum size must not exceed maximum size.");
    } catch (error) {
      ruleStatus.textContent =
        error instanceof Error ? error.message : "Invalid file size rule.";
      return;
    }
    const recipe: PickRecipe = {
      schemaVersion: 1,
      id: crypto.randomUUID(),
      name,
      include: parseRuleList(includeInput.value),
      exclude: parseRuleList(excludeInput.value),
      ...(recipeMinBytes !== undefined ? { minBytes: recipeMinBytes } : {}),
      ...(recipeMaxBytes !== undefined ? { maxBytes: recipeMaxBytes } : {}),
      includeManifest: manifestInput.checked,
      namingTemplate: "{repo}-{sha}",
      archiveFormat: "zip",
      lfsHandling: lfsSelect.value === "skip" ? "skip" : "pointer",
      directoryStructure: "preserve",
      createdAt: now,
      updatedAt: now,
    };
    void saveRecipe(recipe)
      .then(() => {
        recipes.push(recipe);
        const option = element("option");
        option.value = recipe.id;
        option.textContent = recipe.name;
        recipeSelect.append(option);
        recipeSelect.value = recipe.id;
        recipeName.value = "";
        ruleStatus.textContent = "Recipe saved locally.";
      })
      .catch((error: unknown) => {
        ruleStatus.textContent =
          error instanceof Error ? error.message : "Unable to save recipe.";
      });
  });

  const actions = element("div", "rpp-actions");
  const visibleFiles = (): RepositoryFile[] => {
    const query = search.value.trim().toLocaleLowerCase();
    return filesUnderPrefix(allFiles, directory.value).filter((file) =>
      file.path.toLocaleLowerCase().includes(query),
    );
  };
  const selectVisible = element("button");
  selectVisible.type = "button";
  selectVisible.textContent = "Select visible";
  selectVisible.addEventListener("click", () => {
    for (const file of visibleFiles()) selected.add(file.path);
    renderFiles();
  });
  const selectAll = element("button");
  selectAll.type = "button";
  selectAll.textContent = "Select all";
  selectAll.addEventListener("click", () => {
    for (const file of allFiles) selected.add(file.path);
    renderFiles();
  });
  const invert = element("button");
  invert.type = "button";
  invert.textContent = "Invert";
  invert.addEventListener("click", () => {
    for (const file of visibleFiles()) {
      if (selected.has(file.path)) selected.delete(file.path);
      else selected.add(file.path);
    }
    renderFiles();
  });
  const clearSelection = element("button");
  clearSelection.type = "button";
  clearSelection.textContent = "Clear";
  clearSelection.addEventListener("click", () => {
    selected.clear();
    renderFiles();
  });
  const cancel = element("button");
  cancel.type = "button";
  cancel.textContent = "Cancel";
  cancel.addEventListener("click", () => {
    if (!activeTaskId) {
      dialog.close();
      return;
    }
    const taskId = activeTaskId;
    cancel.disabled = true;
    cancel.textContent = "Cancelling…";
    void browser.runtime
      .sendMessage({ type: "RPP_CANCEL_PACK", taskId })
      .finally(() => {
        cancel.disabled = false;
        cancel.textContent = "Cancel";
      });
  });
  const download = element("button", "rpp-primary");
  download.type = "button";
  download.textContent = "Download ZIP";
  const startDownload = async (): Promise<void> => {
    const files = allFiles.filter((file) => selected.has(file.path));
    if (files.length === 0) {
      count.textContent = "Select at least one file.";
      return;
    }
    if (
      files.length > MAX_PACK_FILES ||
      files.some((file) => file.size !== null && file.size > MAX_FILE_BYTES)
    ) {
      updateSummary();
      return;
    }
    activeTaskId = crypto.randomUUID();
    download.disabled = true;
    download.textContent = "Packing…";
    const response: unknown = await browser.runtime.sendMessage({
      type: "RPP_START_PACK",
      payload: {
        taskId: activeTaskId,
        repository,
        files,
        includeManifest: manifestInput.checked,
        rules: activeRules,
        excludedFiles: allFiles.filter(
          (file) => ruleExcluded.has(file.path) && !selected.has(file.path),
        ),
        lfsHandling: lfsSelect.value === "skip" ? "skip" : "pointer",
        additionalSkipped,
        api: apiStatus,
        ...(pullRequest ? { pullRequest } : {}),
      },
    });
    const result =
      typeof response === "object" && response !== null
        ? (response as Record<string, unknown>)
        : {};
    activeTaskId = null;
    if (result.ok === true) dialog.close();
    else {
      count.textContent =
        typeof result.error === "string" ? result.error : "Download failed.";
      download.disabled = false;
      download.textContent = "Download ZIP";
    }
  };
  download.addEventListener("click", () => void startDownload());
  actions.append(
    selectVisible,
    selectAll,
    invert,
    clearSelection,
    cancel,
    download,
  );
  dialog.addEventListener("close", () => {
    dialog.remove();
    const launch = root.querySelector<HTMLButtonElement>(".rpp-launch");
    if (launch) {
      launch.disabled = false;
      launch.textContent = "Pick & Pack";
    }
  });
  dialog.append(
    heading,
    commit,
    rulesBox,
    search,
    directory,
    count,
    packSummary,
    apiSummary,
    risk,
    list,
    actions,
  );
  root.append(dialog);
  renderFiles();
  dialog.showModal();
}

function parseSizeMiB(value: string): number | undefined {
  if (value.trim() === "") return undefined;
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0)
    throw new Error("File size must be a non-negative number.");
  return Math.round(amount * 1024 * 1024);
}
