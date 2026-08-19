import {
  clearHistory,
  clearToken,
  deleteRecipe,
  getHistory,
  getRecipes,
  getSettings,
  saveSettings,
} from "../../platform/storage";
import { summarizeHistory } from "../../core/history";

import "./style.css";

const form = document.querySelector<HTMLFormElement>("#settings-form");
const token = document.querySelector<HTMLInputElement>("#token");
const manifest = document.querySelector<HTMLInputElement>("#manifest");
const clear = document.querySelector<HTMLButtonElement>("#clear-token");
const status = document.querySelector<HTMLOutputElement>("#status");
const recipesList = document.querySelector<HTMLUListElement>("#recipes");
const historyList = document.querySelector<HTMLUListElement>("#history");
const historySummary =
  document.querySelector<HTMLParagraphElement>("#history-summary");
const clearHistoryButton =
  document.querySelector<HTMLButtonElement>("#clear-history");

if (
  !form ||
  !token ||
  !manifest ||
  !clear ||
  !status ||
  !recipesList ||
  !historyList ||
  !historySummary ||
  !clearHistoryButton
)
  throw new Error("Settings page is incomplete");

const emptyItem = (text: string): HTMLLIElement => {
  const item = document.createElement("li");
  item.className = "empty";
  item.textContent = text;
  return item;
};

interface DataCollectionPermissions {
  data_collection?: string[];
}

async function ensureAuthenticationConsent(): Promise<boolean> {
  if (!import.meta.env.FIREFOX) return true;
  const permissions = browser.permissions as unknown as {
    request(request: { data_collection: string[] }): Promise<boolean>;
  };
  const current =
    (await browser.permissions.getAll()) as unknown as DataCollectionPermissions;
  if (current.data_collection?.includes("authenticationInfo")) return true;
  return permissions.request({ data_collection: ["authenticationInfo"] });
}

async function removeAuthenticationConsent(): Promise<void> {
  if (!import.meta.env.FIREFOX) return;
  const permissions = browser.permissions as unknown as {
    remove(request: { data_collection: string[] }): Promise<boolean>;
  };
  await permissions.remove({ data_collection: ["authenticationInfo"] });
}

const renderRecipes = async (): Promise<void> => {
  const recipes = await getRecipes();
  recipesList.replaceChildren();
  if (recipes.length === 0) {
    recipesList.append(emptyItem("No saved recipes."));
    return;
  }
  for (const recipe of recipes) {
    const item = document.createElement("li");
    const description = document.createElement("span");
    description.textContent = `${recipe.name} · ${recipe.include.length} include · ${recipe.exclude.length} exclude`;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "secondary small";
    remove.textContent = "Delete";
    remove.addEventListener("click", () => {
      void deleteRecipe(recipe.id).then(() => renderRecipes());
    });
    item.append(description, remove);
    recipesList.append(item);
  }
};

const renderHistory = async (): Promise<void> => {
  const history = await getHistory();
  const summary = summarizeHistory(history);
  historySummary.textContent = `${summary.packs} pack(s) · ${summary.files} selected file(s) · ${summary.failedFiles} failed file(s) · ${summary.completed} completed · ${summary.partial} partial · ${summary.cancelled} cancelled · ${summary.failed} failed`;
  historyList.replaceChildren();
  if (history.length === 0) {
    historyList.append(emptyItem("No downloads recorded."));
    return;
  }
  for (const entry of history) {
    const item = document.createElement("li");
    const summary = document.createElement("span");
    summary.textContent = `${entry.repository} · ${entry.fileCount} files · ${entry.status}`;
    const time = document.createElement("time");
    time.dateTime = entry.createdAt;
    time.textContent = new Date(entry.createdAt).toLocaleString();
    item.append(summary, time);
    historyList.append(item);
  }
};

void getSettings().then((settings) => {
  token.value = settings.token;
  manifest.checked = settings.includeManifest;
});
void renderRecipes();
void renderHistory();

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const nextToken = token.value.trim();
  void (nextToken ? ensureAuthenticationConsent() : Promise.resolve(true))
    .then(async (granted) => {
      if (nextToken && !granted) {
        token.value = "";
        status.textContent =
          "Token was not saved because permission was declined.";
        return;
      }
      await saveSettings({
        schemaVersion: 1,
        token: nextToken,
        includeManifest: manifest.checked,
      });
      status.textContent = "Settings saved.";
    })
    .catch(() => {
      status.textContent = "Unable to save authentication settings.";
    });
});

clear.addEventListener("click", () => {
  void clearToken()
    .then(() => removeAuthenticationConsent())
    .then(() => {
      token.value = "";
      status.textContent = "Token cleared.";
    });
});

clearHistoryButton.addEventListener("click", () => {
  void clearHistory().then(() => renderHistory());
});
