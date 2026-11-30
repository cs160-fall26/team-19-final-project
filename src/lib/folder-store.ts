import "server-only";

import { randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { dataDir } from "@/lib/reference-store";
import type { Folder } from "@/lib/types";

/**
 * Folders the designer sorts the library into: just a name and an id, so
 * they live together in one small file rather than one per folder.
 *
 *   <data dir>/folders.json
 */

const MAX_NAME_LENGTH = 80;

const FOLDERS_FILE = () => path.join(dataDir(), "folders.json");

/** The request described something that is not a storable folder. */
export class InvalidFolderError extends Error {}

function hasCode(error: unknown, ...codes: string[]) {
  return (
    error instanceof Error &&
    codes.includes((error as NodeJS.ErrnoException).code ?? "")
  );
}

function cleanName(name: unknown): string {
  if (typeof name !== "string") throw new InvalidFolderError('"name" must be text.');
  const trimmed = name.trim();
  if (!trimmed) throw new InvalidFolderError("A folder needs a name.");
  if (trimmed.length > MAX_NAME_LENGTH) {
    throw new InvalidFolderError(`"name" is longer than ${MAX_NAME_LENGTH} characters.`);
  }
  return trimmed;
}

async function readFolders(): Promise<Folder[]> {
  let raw: string;
  try {
    raw = await fs.readFile(FOLDERS_FILE(), "utf8");
  } catch (error) {
    if (hasCode(error, "ENOENT")) return [];
    throw error;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as Folder[];
  } catch {
    // A damaged file should not take folder browsing down with it.
    console.warn(`World Material Library: could not read ${FOLDERS_FILE()}`);
    return [];
  }
}

/** Written to a staging file and renamed into place, so a crash can't leave a half-written file. */
async function writeFolders(folders: Folder[]): Promise<void> {
  const file = FOLDERS_FILE();
  await fs.mkdir(path.dirname(file), { recursive: true });
  const staging = path.join(path.dirname(file), `.folders.json-${randomUUID()}`);
  try {
    const handle = await fs.open(staging, "wx");
    try {
      await handle.writeFile(`${JSON.stringify(folders, null, 2)}\n`);
      await handle.sync();
    } finally {
      await handle.close();
    }
    await fs.rename(staging, file);
  } catch (error) {
    await fs.rm(staging, { force: true });
    throw error;
  }
}

/** Every folder, alphabetically. */
export async function listFolders(): Promise<Folder[]> {
  const folders = await readFolders();
  return [...folders].sort((a, b) => a.name.localeCompare(b.name));
}

export async function createFolder(name: unknown): Promise<Folder> {
  const folder: Folder = {
    id: randomUUID(),
    name: cleanName(name),
    createdAt: new Date().toISOString(),
  };
  const folders = await readFolders();
  await writeFolders([...folders, folder]);
  return folder;
}

/** Null when no folder has that id. */
export async function renameFolder(id: string, name: unknown): Promise<Folder | null> {
  const cleaned = cleanName(name);
  const folders = await readFolders();
  const index = folders.findIndex((f) => f.id === id);
  if (index === -1) return null;
  const folder = { ...folders[index], name: cleaned };
  const next = [...folders];
  next[index] = folder;
  await writeFolders(next);
  return folder;
}

/** False when no folder has that id. */
export async function deleteFolder(id: string): Promise<boolean> {
  const folders = await readFolders();
  const next = folders.filter((f) => f.id !== id);
  if (next.length === folders.length) return false;
  await writeFolders(next);
  return true;
}
