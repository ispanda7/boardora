/** Rules for images pasted or picked into a doc (BRD-E2-S2). Pure so they are unit-tested. */
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
// SVG is left out on purpose: it can carry script. The server must re-check type and size.
export const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"] as const;

export type ImageProblem = "IMAGE_TYPE" | "IMAGE_TOO_BIG" | "IMAGE_EMPTY";

export function checkImage(f: { type: string; size: number }): ImageProblem | null {
  if (!(IMAGE_TYPES as readonly string[]).includes(f.type)) return "IMAGE_TYPE";
  if (f.size === 0) return "IMAGE_EMPTY";
  if (f.size > MAX_IMAGE_BYTES) return "IMAGE_TOO_BIG";
  return null;
}

export const imageFilesOf = (items: ArrayLike<File> | null | undefined): File[] =>
  Array.from(items ?? []).filter((f) => f.type.startsWith("image/"));

/** Alt text defaults to the file name without extension, so a pasted image is never unlabeled. */
export const defaultAlt = (name: string) => name.replace(/\.[a-z0-9]+$/i, "").replace(/[-_]+/g, " ").trim() || "image";
