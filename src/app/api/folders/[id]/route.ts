import { clearFolder, describeStorageError } from "@/lib/reference-store";
import { deleteFolder, InvalidFolderError, renameFolder } from "@/lib/folder-store";

function fail(status: number, error: string) {
  return Response.json({ error }, { status });
}

/** Renames a folder. The body is `{ name }`. */
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const body: unknown = await request.json().catch(() => null);
  if (body === null || typeof body !== "object") {
    return fail(400, "Expected a folder as JSON.");
  }
  try {
    const folder = await renameFolder(id, (body as { name?: unknown }).name);
    if (!folder) return fail(404, "No folder has that id.");
    return Response.json({ folder });
  } catch (error) {
    if (error instanceof InvalidFolderError) return fail(400, error.message);
    return fail(500, describeStorageError(error));
  }
}

/** Deletes a folder; anything filed in it becomes unfiled. */
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  try {
    const existed = await deleteFolder(id);
    if (!existed) return fail(404, "No folder has that id.");
    await clearFolder(id);
    return Response.json({ ok: true });
  } catch (error) {
    return fail(500, describeStorageError(error));
  }
}
