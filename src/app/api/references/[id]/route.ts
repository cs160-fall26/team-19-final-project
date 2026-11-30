import {
  describeStorageError,
  InvalidReferenceError,
  updateReferenceFolder,
} from "@/lib/reference-store";

function fail(status: number, error: string) {
  return Response.json({ error }, { status });
}

/** Files (or unfiles) a reference. The body is `{ folderId: string | null }`. */
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const body: unknown = await request.json().catch(() => null);
  if (body === null || typeof body !== "object" || !("folderId" in body)) {
    return fail(400, "Expected { folderId }.");
  }
  const { folderId } = body as { folderId: unknown };
  if (folderId !== null && typeof folderId !== "string") {
    return fail(400, '"folderId" must be a string or null.');
  }
  try {
    const reference = await updateReferenceFolder(id, folderId);
    if (!reference) return fail(404, "No reference has that id.");
    return Response.json({ reference });
  } catch (error) {
    if (error instanceof InvalidReferenceError) return fail(400, error.message);
    return fail(500, describeStorageError(error));
  }
}
