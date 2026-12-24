// Everything is saved in the browser (IndexedDB). No login, no server database.
import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { Project } from "./types";

interface CaseProofDB extends DBSchema {
  projects: {
    key: string;
    value: Project;
    indexes: { "by-updated": number };
  };
}

let dbPromise: Promise<IDBPDatabase<CaseProofDB>> | null = null;

function db() {
  if (!dbPromise) {
    dbPromise = openDB<CaseProofDB>("caseproof", 1, {
      upgrade(database) {
        const store = database.createObjectStore("projects", { keyPath: "id" });
        store.createIndex("by-updated", "updatedAt");
      },
    });
  }
  return dbPromise;
}

export async function listProjects(): Promise<Project[]> {
  const all = await (await db()).getAllFromIndex("projects", "by-updated");
  return all.reverse(); // newest first
}

export async function getProject(id: string): Promise<Project | undefined> {
  return (await db()).get("projects", id);
}

export async function createProject(
  input: Pick<Project, "name" | "role" | "timeframe">,
): Promise<Project> {
  const now = Date.now();
  const project: Project = {
    id: crypto.randomUUID(),
    name: input.name.trim(),
    role: input.role.trim(),
    timeframe: input.timeframe.trim(),
    step: "upload",
    createdAt: now,
    updatedAt: now,
  };
  await (await db()).put("projects", project);
  return project;
}

export async function deleteProject(id: string): Promise<void> {
  await (await db()).delete("projects", id);
}
