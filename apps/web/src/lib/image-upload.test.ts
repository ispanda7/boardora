import { describe, expect, it } from "vitest";
import { checkImage, defaultAlt, imageFilesOf, MAX_IMAGE_BYTES } from "./image-upload";

describe("checkImage", () => {
  it("accepts png/jpeg/webp/gif up to 5 MB", () => {
    for (const type of ["image/png", "image/jpeg", "image/webp", "image/gif"]) expect(checkImage({ type, size: 1000 })).toBeNull();
    expect(checkImage({ type: "image/png", size: MAX_IMAGE_BYTES })).toBeNull();
  });
  it("rejects svg and non-images", () => {
    expect(checkImage({ type: "image/svg+xml", size: 10 })).toBe("IMAGE_TYPE");
    expect(checkImage({ type: "text/html", size: 10 })).toBe("IMAGE_TYPE");
  });
  it("rejects empty and too big", () => {
    expect(checkImage({ type: "image/png", size: 0 })).toBe("IMAGE_EMPTY");
    expect(checkImage({ type: "image/png", size: MAX_IMAGE_BYTES + 1 })).toBe("IMAGE_TOO_BIG");
  });
});

describe("helpers", () => {
  it("keeps only image files", () => {
    const a = new File(["x"], "a.png", { type: "image/png" });
    const b = new File(["x"], "b.txt", { type: "text/plain" });
    expect(imageFilesOf([a, b])).toEqual([a]);
    expect(imageFilesOf(null)).toEqual([]);
  });
  it("builds alt text from the file name", () => {
    expect(defaultAlt("sprint-board_v2.PNG")).toBe("sprint board v2");
    expect(defaultAlt(".png")).toBe("image");
  });
});
