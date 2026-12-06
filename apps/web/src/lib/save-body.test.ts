import { describe, expect, it } from "vitest";
import { boardSaveBody, boardSaveHasPayload, docSaveBody, docSaveHasPayload } from "./save-body";

describe("boardSaveBody", () => {
  it("includes name-only updates without scene", () => {
    expect(boardSaveBody({ base_revision: 3, name: "Launch" })).toEqual({
      base_revision: 3,
      name: "Launch",
    });
    expect(boardSaveHasPayload({ base_revision: 3, name: "Launch" })).toBe(true);
  });

  it("includes scene, name, and description together", () => {
    const scene = { elements: [], appState: { viewBackgroundColor: "#F7F8FA" } };
    expect(boardSaveBody({ base_revision: 1, scene, name: "Idea", description: "demo" })).toEqual({
      base_revision: 1,
      scene,
      name: "Idea",
      description: "demo",
    });
  });

  it("rejects empty payload", () => {
    expect(boardSaveHasPayload({ base_revision: 0 })).toBe(false);
  });
});

describe("docSaveBody", () => {
  it("includes title-only updates without content", () => {
    expect(docSaveBody({ base_revision: 2, title: "Launch PRD" })).toEqual({
      base_revision: 2,
      title: "Launch PRD",
    });
    expect(docSaveHasPayload({ base_revision: 2, title: "Launch PRD" })).toBe(true);
  });

  it("includes content and title", () => {
    const content = { type: "doc", content: [] };
    expect(docSaveBody({ base_revision: 4, content, title: "PRD" })).toEqual({
      base_revision: 4,
      content,
      title: "PRD",
    });
  });
});
