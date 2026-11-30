import {
  deleteReference,
  describeStorageError,
  InvalidReferenceError,
  updateReferenceFolder,
} from "@/lib/reference-store";
import { readStudyState } from "@/lib/study-store";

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

/**
 * Deletes a reference for good, with its photo and any deep-analysis parts.
 * Refused while a deep analysis is still running on it.
 */
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  try {
    const study = await readStudyState(id);
    if (study?.job?.status === "running") {
      return fail(
        409,
        "A deep analysis is running on this reference. Stop it before deleting the reference.",
      );
    }
    if (!(await deleteReference(id))) return fail(404, "No reference has that id.");
    return Response.json({ ok: true });
  } catch (error) {
    return fail(500, describeStorageError(error));
  }
}
