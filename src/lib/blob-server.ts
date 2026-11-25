/**
 * Server-only local file deletion helpers.
 * Deletes uploaded media files directly from the server disk (no external services).
 * Never import this module from a Client Component.
 */

import { unlink } from "node:fs/promises";
import path from "node:path";

const MEDIA_ROOT = process.env.MEDIA_ROOT || "/app/public/uploads";

/**
 * Delete an image or video file from the local server disk.
 * Returns true when the file was deleted successfully (or did not exist).
 */
export async function deleteBlobImage(imageUrl: string): Promise<boolean> {
  try {
    if (!imageUrl || typeof imageUrl !== "string") {
      return false;
    }

    // Only handle local upload paths (e.g. /uploads/products/general/xxx.jpg)
    if (!imageUrl.startsWith("/uploads/")) {
      return false;
    }

    // Convert URL path to absolute disk path
    const relativePath = imageUrl.replace(/^\/uploads\//, "");
    const absolutePath = path.join(MEDIA_ROOT, relativePath);

    await unlink(absolutePath);
    return true;
  } catch (error: any) {
    // File not found is not an error — treat as already deleted
    if (error.code === "ENOENT") {
      return true;
    }
    console.error("[Local Media] Delete error:", error.message);
    return false;
  }
}
