import { buildArchive } from "../core/archive";
import { transitionTask } from "../core/task-state";
import { waitForBrowserDownload } from "../platform/downloads";
import { isGitHubPageUrl, isRuntimeMessage } from "../shared/messages";
import {
  appendHistory,
  clearToken,
  getSettings,
  recoverInterruptedTasks,
  saveTask,
} from "../platform/storage";
import type { PersistedPackTask } from "../shared/types";

const activeTasks = new Map<string, AbortController>();
const activeDownloads = new Map<string, number>();

export default defineBackground(() => {
  void recoverInterruptedTasks(new Date().toISOString());
  // Promise responses are supported by the WebExtension runtime messaging API.
  browser.runtime.onMessage.addListener((message: unknown, sender) => {
    if (sender.id !== browser.runtime.id || !isRuntimeMessage(message)) {
      return Promise.resolve({ ok: false, error: "Invalid message" });
    }
    if (
      (message.type === "RPP_START_PACK" ||
        message.type === "RPP_CANCEL_PACK") &&
      !isGitHubPageUrl(sender.tab?.url ?? sender.url)
    ) {
      return Promise.resolve({ ok: false, error: "Invalid message source" });
    }
    if (message.type === "RPP_GET_SETTINGS")
      return getSettings().then((settings) => ({ ok: true, settings }));
    if (message.type === "RPP_CLEAR_TOKEN")
      return clearToken().then(() => ({ ok: true }));
    if (message.type === "RPP_CANCEL_PACK") {
      const controller = activeTasks.get(message.taskId);
      if (!controller)
        return Promise.resolve({ ok: false, error: "Task is not active" });
      controller.abort();
      const downloadId = activeDownloads.get(message.taskId);
      if (downloadId !== undefined)
        void browser.downloads.cancel(downloadId).catch(() => undefined);
      return Promise.resolve({ ok: true });
    }

    if (activeTasks.has(message.payload.taskId)) {
      return Promise.resolve({ ok: false, error: "Task is already active" });
    }
    const now = new Date().toISOString();
    const controller = new AbortController();
    const taskId = message.payload.taskId;
    activeTasks.set(taskId, controller);
    let task: PersistedPackTask = {
      schemaVersion: 1,
      id: message.payload.taskId,
      status: "downloading",
      repository: {
        owner: message.payload.repository.owner,
        repo: message.payload.repository.repo,
        commitSha: message.payload.repository.commitSha,
        resolvedRef: message.payload.repository.resolvedRef,
      },
      selectedPaths: message.payload.files.map((file) => file.path),
      completedPaths: [],
      failedPaths: [],
      createdAt: now,
      updatedAt: now,
    };
    return saveTask(task)
      .then(() => getSettings())
      .then(async (settings) => {
        const archive = await buildArchive(
          message.payload,
          settings.token,
          browser.runtime.getManifest().version,
          controller.signal,
          {
            onPacking: async () => {
              task = transitionTask(task, "packing", new Date().toISOString());
              await saveTask(task);
            },
          },
        );
        task = {
          ...transitionTask(task, "saving", new Date().toISOString()),
          completedPaths: archive.fileResults
            .filter((file) => file.status === "included")
            .map((file) => file.path),
          failedPaths: archive.fileResults
            .filter((file) => file.status === "failed")
            .map((file) => ({
              path: file.path,
              reason: file.reason ?? "Unknown error",
            })),
        };
        await saveTask(task);
        const downloadId = await browser.downloads.download({
          url: archive.dataUrl,
          filename: archive.filename,
          saveAs: false,
        });
        activeDownloads.set(task.id, downloadId);
        await waitForBrowserDownload(downloadId, controller.signal);
        activeDownloads.delete(task.id);
        const finalStatus = archive.failed > 0 ? "partial" : "completed";
        task = transitionTask(task, finalStatus, new Date().toISOString());
        await saveTask(task);
        await appendHistory({
          schemaVersion: 1,
          taskId: task.id,
          repository: `${task.repository.owner}/${task.repository.repo}`,
          commitSha: task.repository.commitSha,
          fileCount: task.selectedPaths.length,
          failedCount: archive.failed,
          status: finalStatus,
          createdAt: task.createdAt,
        });
        return { ok: true, failed: archive.failed };
      })
      .catch(async (error: unknown) => {
        const reason =
          error instanceof Error ? error.message : "Download failed";
        if (
          task.status === "completed" ||
          task.status === "partial" ||
          task.status === "cancelled" ||
          task.status === "failed"
        ) {
          return { ok: true, warning: reason };
        }
        const cancelled = controller.signal.aborted;
        task = {
          ...transitionTask(
            task,
            cancelled ? "cancelled" : "failed",
            new Date().toISOString(),
          ),
          error: reason,
        };
        await saveTask(task);
        await appendHistory({
          schemaVersion: 1,
          taskId: task.id,
          repository: `${task.repository.owner}/${task.repository.repo}`,
          commitSha: task.repository.commitSha,
          fileCount: task.selectedPaths.length,
          failedCount: task.failedPaths.length,
          status: cancelled ? "cancelled" : "failed",
          createdAt: task.createdAt,
        });
        return {
          ok: false,
          cancelled,
          error: cancelled ? "Download cancelled." : reason,
        };
      })
      .finally(() => {
        if (activeTasks.get(taskId) === controller) activeTasks.delete(taskId);
        activeDownloads.delete(taskId);
      });
  });
});
