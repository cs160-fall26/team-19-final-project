import { createFolder, InvalidFolderError, listFolders } from "@/lib/folder-store";
import { describeStorageError } from "@/lib/reference-store";

function fail(status: number, error: string) {
  return Response.json({ error }, { status });
}

/** Every folder, alphabetically. */
export async function GET() {
  try {
    return Response.json(
      { folders: await listFolders() },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return fail(500, describeStorageError(error));
  }
}

/** Creates a folder. The body is `{ name }`. */
export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  if (body === null || typeof body !== "object") {
    return fail(400, "Expected a folder as JSON.");
  }
  try {
    const folder = await createFolder((body as { name?: unknown }).name);
    return Response.json({ folder }, { status: 201 });
  } catch (error) {
    if (error instanceof InvalidFolderError) return fail(400, error.message);
    return fail(500, describeStorageError(error));
  }
}
