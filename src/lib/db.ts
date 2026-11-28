import Dexie, { type EntityTable } from "dexie";
import type { Task } from "./types";

// Everything stays on this device (IndexedDB). No accounts, no server storage.
export const db = new Dexie("task-unfurl") as Dexie & { tasks: EntityTable<Task, "id"> };

db.version(1).stores({ tasks: "id, status, updatedAt" });

export async function saveTask(task: Task) {
  await db.tasks.put(task);
}
