// Everything is saved in the browser (IndexedDB). No login, no server database.
import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { Answer, Material, Project } from "./types";
import type { Draft } from "./draft";
import type { Analysis } from "./analysis";
import type { Story } from "./story";

interface CaseProofDB extends DBSchema {
  projects: {
    key: string;
    value: Project;
    indexes: { "by-updated": number };
  };
  materials: {
    key: string;
    value: Material;
    indexes: { "by-project": string };
  };
  answers: {
    key: string;
    value: Answer;
    indexes: { "by-project": string };
  };
  drafts: {
    key: string; // one draft per project, keyed by projectId
    value: Draft;
  };
  analyses: {
    key: string; // what Vera found in the project's work, keyed by projectId
    value: Analysis;
  };
  stories: {
    key: string; // the finished case study, keyed by projectId
    value: Story;
  };
}

let dbPromise: Promise<IDBPDatabase<CaseProofDB>> | null = null;

function db() {
  if (!dbPromise) {
    dbPromise = openDB<CaseProofDB>("caseproof", 6, {
      upgrade(database, oldVersion) {
        if (oldVersion < 1) {
          const projects = database.createObjectStore("projects", { keyPath: "id" });
          projects.createIndex("by-updated", "updatedAt");
        }
        if (oldVersion < 2) {
          const materials = database.createObjectStore("materials", { keyPath: "id" });
          materials.createIndex("by-project", "projectId");
        }
        if (oldVersion < 3) {
          const answers = database.createObjectStore("answers", { keyPath: "id" });
          answers.createIndex("by-project", "projectId");
        }
        if (oldVersion < 4) {
          database.createObjectStore("drafts", { keyPath: "projectId" });
        }
        if (oldVersion < 5) {
          database.createObjectStore("analyses", { keyPath: "projectId" });
        }
        if (oldVersion < 6) {
          database.createObjectStore("stories", { keyPath: "projectId" });
        }
      },
    });
  }
  return dbPromise;
}

/* ---------- Projects ---------- */

export async function listProjects(): Promise<Project[]> {
  const all = await (await db()).getAllFromIndex("projects", "by-updated");
  return all.reverse(); // newest first
}

export async function getProject(id: string): Promise<Project | undefined> {
  return (await db()).get("projects", id);
}

export async function createProject(
  input: Pick<Project, "name" | "role" | "timeframe" | "structure" | "method" | "phases" | "flow">,
): Promise<Project> {
  const now = Date.now();
  const project: Project = {
    id: crypto.randomUUID(),
    name: input.name.trim(),
    role: input.role.trim(),
    timeframe: input.timeframe.trim(),
    structure: input.structure ?? "classic",
    ...(input.structure === "process" ? { method: input.method, phases: input.phases } : {}),
    step: "upload",
    flow: input.flow,
    createdAt: now,
    updatedAt: now,
  };
  await (await db()).put("projects", project);
  return project;
}

export async function updateProject(
  id: string,
  patch: Partial<Omit<Project, "id" | "createdAt">>,
): Promise<Project | undefined> {
  const database = await db();
  const current = await database.get("projects", id);
  if (!current) return undefined;
  const next = { ...current, ...patch, updatedAt: Date.now() };
  await database.put("projects", next);
  return next;
}

/** Marks the project as edited, so it moves to the top of the list. */
export async function touchProject(id: string) {
  return updateProject(id, {});
}

export async function deleteProject(id: string): Promise<void> {
  const database = await db();
  const tx = database.transaction(["projects", "materials", "answers", "drafts", "analyses", "stories"], "readwrite");
  const materialKeys = await tx.objectStore("materials").index("by-project").getAllKeys(id);
  const answerKeys = await tx.objectStore("answers").index("by-project").getAllKeys(id);
  await Promise.all([
    ...materialKeys.map((k) => tx.objectStore("materials").delete(k)),
    ...answerKeys.map((k) => tx.objectStore("answers").delete(k)),
    tx.objectStore("drafts").delete(id),
    tx.objectStore("analyses").delete(id),
    tx.objectStore("stories").delete(id),
    tx.objectStore("projects").delete(id),
  ]);
  await tx.done;
}

/* ---------- Material (images and notes) ---------- */

export async function listMaterials(projectId: string): Promise<Material[]> {
  const all = await (await db()).getAllFromIndex("materials", "by-project", projectId);
  return all.sort((a, b) => a.createdAt - b.createdAt);
}

export async function addMaterial(
  input: Omit<Material, "id" | "createdAt">,
): Promise<Material> {
  const item: Material = { ...input, id: crypto.randomUUID(), createdAt: Date.now() };
  await (await db()).put("materials", item);
  await touchProject(input.projectId);
  return item;
}

export async function updateMaterial(
  id: string,
  patch: Partial<Pick<Material, "name" | "caption" | "text">>,
): Promise<void> {
  const database = await db();
  const current = await database.get("materials", id);
  if (!current) return;
  await database.put("materials", { ...current, ...patch });
  await touchProject(current.projectId);
}

export async function deleteMaterial(id: string): Promise<void> {
  const database = await db();
  const current = await database.get("materials", id);
  await database.delete("materials", id);
  if (current) await touchProject(current.projectId);
}

/* ---------- Interview answers ---------- */

export async function listAnswers(projectId: string): Promise<Answer[]> {
  const all = await (await db()).getAllFromIndex("answers", "by-project", projectId);
  return all.sort((a, b) => a.createdAt - b.createdAt);
}

export async function addAnswer(
  input: Omit<Answer, "id" | "createdAt" | "text" | "status" | "picked">,
): Promise<Answer> {
  const answer: Answer = {
    ...input,
    id: crypto.randomUUID(),
    picked: [],
    text: "",
    status: "open",
    createdAt: Date.now(),
  };
  await (await db()).put("answers", answer);
  await touchProject(input.projectId);
  return answer;
}

export async function saveAnswer(
  id: string,
  patch: Partial<Pick<Answer, "text" | "status" | "picked" | "raw">>,
): Promise<Answer | undefined> {
  const database = await db();
  const current = await database.get("answers", id);
  if (!current) return undefined;
  const next = { ...current, ...patch };
  await database.put("answers", next);
  await touchProject(current.projectId);
  return next;
}

/* ---------- Draft ---------- */

export async function getDraft(projectId: string): Promise<Draft | undefined> {
  return (await db()).get("drafts", projectId);
}

export async function saveDraft(draft: Draft): Promise<Draft> {
  const next = { ...draft, updatedAt: Date.now() };
  await (await db()).put("drafts", next);
  await touchProject(draft.projectId);
  return next;
}

/* ---------- What Vera found ---------- */

export async function getAnalysis(projectId: string): Promise<Analysis | undefined> {
  return (await db()).get("analyses", projectId);
}

export async function saveAnalysis(analysis: Analysis): Promise<Analysis> {
  const next = { ...analysis, updatedAt: Date.now() };
  await (await db()).put("analyses", next);
  return next;
}

/* ---------- The finished case study ---------- */

export async function getStory(projectId: string): Promise<Story | undefined> {
  return (await db()).get("stories", projectId);
}

export async function saveStory(story: Story): Promise<Story> {
  const next = { ...story, updatedAt: Date.now() };
  await (await db()).put("stories", next);
  return next;
}
