import type { PackTaskStatus, PersistedPackTask } from "../shared/types";

const TRANSITIONS: Record<PackTaskStatus, ReadonlySet<PackTaskStatus>> = {
  resolving: new Set(["scanning", "cancelled", "failed"]),
  scanning: new Set(["downloading", "cancelled", "failed"]),
  downloading: new Set(["packing", "saving", "cancelled", "failed"]),
  packing: new Set(["saving", "cancelled", "failed"]),
  saving: new Set(["completed", "partial", "cancelled", "failed"]),
  completed: new Set(),
  cancelled: new Set(),
  partial: new Set(),
  failed: new Set(),
};

export function transitionTask(
  task: PersistedPackTask,
  status: PackTaskStatus,
  updatedAt: string,
): PersistedPackTask {
  if (!TRANSITIONS[task.status].has(status)) {
    throw new Error(`Invalid task transition: ${task.status} -> ${status}`);
  }
  return { ...task, status, updatedAt };
}
