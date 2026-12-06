/** Rich Idea board scene matching design/mockups/04-board-v2.html (Excalidraw 0.18). */
import { DEMO } from "./seed-ids";

type El = Record<string, unknown>;

function base(partial: El): El {
  const seed = typeof partial.seed === "number" ? partial.seed : 1;
  return {
    angle: 0,
    strokeColor: "#0A0F1C",
    backgroundColor: "transparent",
    fillStyle: "solid",
    strokeWidth: 2,
    strokeStyle: "solid",
    roughness: 0,
    opacity: 100,
    groupIds: [],
    frameId: null,
    roundness: { type: 3 },
    seed,
    version: 1,
    versionNonce: seed,
    isDeleted: false,
    boundElements: null,
    updated: 1,
    link: null,
    locked: false,
    ...partial,
  };
}

const FRAME = "frame-launch-path";
const STICKY = "el-sticky-problem";
const STICKY_TEXT = "el-sticky-problem-text";
const AC = "el-ac01";
const AC_TITLE = "el-ac01-title";
const AC_BODY = "el-ac01-body";
const SEND = "el-send-ai";
const SEND_TITLE = "el-send-ai-title";
const SEND_SUB = "el-send-ai-sub";
const CIRCLE = "el-circle";
const ARROW1 = "el-arrow-sticky-ac";
const ARROW2 = "el-arrow-ac-send";

/**
 * Deterministic demo scene for DEMO.boardIdea.
 * Heading/body texts are free (containerId null) and NOT listed in boundElements —
 * Excalidraw only supports one bound text per container; listing two hides/clips the body.
 */
export function ideaBoardScene(): { elements: El[]; appState: { viewBackgroundColor: string } } {
  // AC-01 card: ≥16px padding; title on two clean lines; body on two lines.
  const acX = 640;
  const acY = 220;
  const acW = 320;
  const acH = 196;
  const pad = 18;
  const textW = acW - pad * 2;
  const sendX = 1040;
  const sendY = 340;
  const stickyX = 280;
  const stickyY = 230;
  const stickyW = 220;
  const stickyH = 150;
  const stickyPad = 16;

  const elements: El[] = [
    base({
      id: FRAME,
      type: "frame",
      x: 220,
      y: 140,
      width: 1060,
      height: 560,
      name: "Launch path",
      backgroundColor: "transparent",
      strokeColor: "#94A3B8",
      strokeStyle: "dashed",
      strokeWidth: 1.5,
      roundness: null,
      seed: 10,
      versionNonce: 10,
    }),
    base({
      id: STICKY,
      type: "rectangle",
      x: stickyX,
      y: stickyY,
      width: stickyW,
      height: stickyH,
      backgroundColor: "#FFD23F",
      strokeColor: "#0A0F1C",
      strokeWidth: 1,
      frameId: FRAME,
      seed: 11,
      versionNonce: 11,
      boundElements: [{ id: ARROW1, type: "arrow" }],
      customData: { object_id: "f3333333-3333-4333-8333-333333333333" },
    }),
    base({
      id: STICKY_TEXT,
      type: "text",
      x: stickyX + stickyPad,
      y: stickyY + stickyPad,
      width: stickyW - stickyPad * 2,
      height: 108,
      text: "Problem: hand-off\nloses the version\nthe coder actually used.",
      originalText: "Problem: hand-off\nloses the version\nthe coder actually used.",
      fontSize: 15,
      fontFamily: 2,
      textAlign: "left",
      verticalAlign: "top",
      containerId: null,
      autoResize: false,
      lineHeight: 1.35,
      strokeWidth: 1,
      frameId: FRAME,
      seed: 12,
      versionNonce: 12,
    }),
    base({
      id: AC,
      type: "rectangle",
      x: acX,
      y: acY,
      width: acW,
      height: acH,
      backgroundColor: "#ffffff",
      strokeColor: "#0066D6",
      strokeWidth: 2,
      frameId: FRAME,
      seed: 13,
      versionNonce: 13,
      // Arrows only — free title/body text must not be bound (Excalidraw one-text rule).
      boundElements: [
        { id: ARROW1, type: "arrow" },
        { id: ARROW2, type: "arrow" },
      ],
      customData: {
        object_id: DEMO.objectOnBoard,
        ref_label: "AC-01  Package is reproducible",
        ref_id: DEMO.blockInDoc,
        ref_type: "doc",
      },
    }),
    base({
      id: AC_TITLE,
      type: "text",
      x: acX + pad,
      y: acY + pad,
      width: textW,
      height: 48,
      text: "AC-01  Package is\nreproducible",
      originalText: "AC-01  Package is\nreproducible",
      fontSize: 16,
      fontFamily: 2,
      textAlign: "left",
      verticalAlign: "top",
      containerId: null,
      autoResize: false,
      lineHeight: 1.3,
      strokeWidth: 1,
      frameId: FRAME,
      seed: 14,
      versionNonce: 14,
    }),
    base({
      id: AC_BODY,
      type: "text",
      x: acX + pad,
      y: acY + pad + 56,
      width: textW,
      height: 52,
      text: "Frozen revisions must hash\nthe same when rebuilt.",
      originalText: "Frozen revisions must hash\nthe same when rebuilt.",
      fontSize: 13,
      fontFamily: 2,
      textAlign: "left",
      verticalAlign: "top",
      containerId: null,
      autoResize: false,
      lineHeight: 1.35,
      strokeColor: "#4B5565",
      strokeWidth: 1,
      frameId: FRAME,
      seed: 15,
      versionNonce: 15,
    }),
    base({
      id: SEND,
      type: "rectangle",
      x: sendX,
      y: sendY,
      width: 200,
      height: 110,
      backgroundColor: "#EAF3FF",
      strokeColor: "#7EB8FF",
      strokeWidth: 1.5,
      frameId: FRAME,
      seed: 16,
      versionNonce: 16,
      boundElements: [{ id: ARROW2, type: "arrow" }],
      customData: { object_id: "f4444444-4444-4444-8444-444444444444" },
    }),
    base({
      id: SEND_TITLE,
      type: "text",
      x: sendX + 16,
      y: sendY + 32,
      width: 168,
      height: 24,
      text: "Send to AI coder",
      originalText: "Send to AI coder",
      fontSize: 15,
      fontFamily: 2,
      textAlign: "left",
      verticalAlign: "top",
      containerId: null,
      autoResize: false,
      lineHeight: 1.25,
      strokeWidth: 1,
      frameId: FRAME,
      seed: 17,
      versionNonce: 17,
    }),
    base({
      id: SEND_SUB,
      type: "text",
      x: sendX + 16,
      y: sendY + 56,
      width: 120,
      height: 20,
      text: "after review",
      originalText: "after review",
      fontSize: 13,
      fontFamily: 2,
      textAlign: "left",
      verticalAlign: "top",
      containerId: null,
      autoResize: false,
      lineHeight: 1.25,
      strokeColor: "#4B5565",
      strokeWidth: 1,
      frameId: FRAME,
      seed: 18,
      versionNonce: 18,
    }),
    base({
      id: CIRCLE,
      type: "ellipse",
      x: 356,
      y: 456,
      width: 88,
      height: 88,
      backgroundColor: "#7EB8FF",
      strokeColor: "#7EB8FF",
      strokeWidth: 1,
      frameId: FRAME,
      seed: 19,
      versionNonce: 19,
      customData: { object_id: "f5555555-5555-4555-8555-555555555555" },
    }),
    base({
      id: ARROW1,
      type: "arrow",
      x: 500,
      y: 305,
      width: acX - 500,
      height: 0,
      points: [
        [0, 0],
        [acX - 500, 0],
      ],
      startBinding: { elementId: STICKY, focus: 0, gap: 1 },
      endBinding: { elementId: AC, focus: 0, gap: 1 },
      startArrowhead: null,
      endArrowhead: "arrow",
      strokeColor: "#008CFF",
      backgroundColor: "transparent",
      roundness: { type: 2 },
      frameId: FRAME,
      seed: 20,
      versionNonce: 20,
    }),
    base({
      id: ARROW2,
      type: "arrow",
      x: acX + acW,
      y: acY + acH / 2,
      width: sendX - (acX + acW),
      height: sendY + 40 - (acY + acH / 2),
      points: [
        [0, 0],
        [(sendX - (acX + acW)) * 0.4, sendY + 40 - (acY + acH / 2) - 10],
        [sendX - (acX + acW), sendY + 40 - (acY + acH / 2)],
      ],
      startBinding: { elementId: AC, focus: 0.15, gap: 1 },
      endBinding: { elementId: SEND, focus: -0.2, gap: 1 },
      startArrowhead: null,
      endArrowhead: "arrow",
      strokeColor: "#008CFF",
      backgroundColor: "transparent",
      roundness: { type: 2 },
      frameId: FRAME,
      seed: 21,
      versionNonce: 21,
    }),
  ];

  return {
    elements,
    appState: { viewBackgroundColor: "#F7F8FA" },
  };
}
