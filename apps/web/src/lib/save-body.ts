/** Build PUT bodies for board/doc save (testable without DB). */
import type { BoardScene } from "./boards";
import type { JSONContent } from "@tiptap/react";

export type BoardSaveInput = {
  base_revision: number;
  scene?: BoardScene;
  name?: string;
  description?: string;
};

export type DocSaveInput = {
  base_revision: number;
  content?: JSONContent;
  title?: string;
};

export function boardSaveBody(input: BoardSaveInput): Record<string, unknown> {
  const body: Record<string, unknown> = { base_revision: input.base_revision };
  if (input.scene !== undefined) body.scene = input.scene;
  if (input.name !== undefined) body.name = input.name;
  if (input.description !== undefined) body.description = input.description;
  return body;
}

export function docSaveBody(input: DocSaveInput): Record<string, unknown> {
  const body: Record<string, unknown> = { base_revision: input.base_revision };
  if (input.content !== undefined) body.content = input.content;
  if (input.title !== undefined) body.title = input.title;
  return body;
}

export function boardSaveHasPayload(input: BoardSaveInput): boolean {
  return input.scene !== undefined || input.name !== undefined || input.description !== undefined;
}

export function docSaveHasPayload(input: DocSaveInput): boolean {
  return input.content !== undefined || input.title !== undefined;
}
