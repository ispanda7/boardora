/** Starter scenes for an empty board (stable object_ids via ensureObjectIds). */
import { ensureObjectIds } from "./object-ids";

export type BoardTemplateId = "blank" | "problem" | "flow" | "prd";

export function isEmptyScene(elements: readonly { isDeleted?: boolean }[]): boolean {
  return !elements.some((e) => !e.isDeleted);
}

type El = Record<string, unknown>;

function base(partial: El): El {
  const seed = Math.floor(Math.random() * 2 ** 31);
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
    updated: Date.now(),
    link: null,
    locked: false,
    ...partial,
  };
}

function rect(id: string, x: number, y: number, w: number, h: number, bg: string, extra: El = {}): El {
  return base({
    id,
    type: "rectangle",
    x,
    y,
    width: w,
    height: h,
    backgroundColor: bg,
    ...extra,
  });
}

function frame(id: string, x: number, y: number, w: number, h: number, name: string): El {
  return base({
    id,
    type: "frame",
    x,
    y,
    width: w,
    height: h,
    name,
    backgroundColor: "transparent",
    strokeColor: "#94A3B8",
    strokeStyle: "dashed",
    roundness: null,
  });
}

function text(id: string, x: number, y: number, value: string, fontSize = 16): El {
  return base({
    id,
    type: "text",
    x,
    y,
    width: Math.max(40, value.length * fontSize * 0.55),
    height: fontSize * 1.4,
    text: value,
    originalText: value,
    fontSize,
    fontFamily: 1,
    textAlign: "left",
    verticalAlign: "top",
    containerId: null,
    autoResize: true,
    lineHeight: 1.25,
    backgroundColor: "transparent",
    strokeWidth: 1,
  });
}

function arrow(id: string, x: number, y: number, points: [number, number][]): El {
  return base({
    id,
    type: "arrow",
    x,
    y,
    width: Math.abs(points[points.length - 1]![0]),
    height: Math.abs(points[points.length - 1]![1]),
    points,
    startBinding: null,
    endBinding: null,
    startArrowhead: null,
    endArrowhead: "arrow",
    strokeColor: "#008CFF",
    backgroundColor: "transparent",
    roundness: { type: 2 },
  });
}

/** Build starter elements for a template. Blank returns []. */
export function templateElements(kind: BoardTemplateId, newId: () => string = () => crypto.randomUUID()): readonly El[] {
  if (kind === "blank") return [];

  const ids = () => newId().replace(/-/g, "").slice(0, 20);

  if (kind === "problem") {
    const f = ids();
    const s1 = ids();
    const s2 = ids();
    const a = ids();
    const t1 = ids();
    const t2 = ids();
    const raw = [
      frame(f, 180, 120, 900, 480, "Decision"),
      rect(s1, 240, 220, 220, 140, "#FFD23F"),
      text(t1, 256, 244, "Problem"),
      rect(s2, 620, 220, 220, 140, "#EAF3FF", { strokeColor: "#0066D6" }),
      text(t2, 636, 244, "Solution"),
      arrow(a, 470, 290, [[0, 0], [140, 0]]),
    ];
    return ensureObjectIds(raw as never, newId) as unknown as El[];
  }

  if (kind === "flow") {
    const f1 = ids();
    const f2 = ids();
    const f3 = ids();
    const a1 = ids();
    const a2 = ids();
    const t1 = ids();
    const t2 = ids();
    const t3 = ids();
    const raw = [
      frame(f1, 120, 180, 240, 160, "Start"),
      frame(f2, 460, 180, 240, 160, "Step"),
      frame(f3, 800, 180, 240, 160, "End"),
      text(t1, 150, 240, "Start"),
      text(t2, 500, 240, "Step"),
      text(t3, 860, 240, "End"),
      arrow(a1, 370, 260, [[0, 0], [80, 0]]),
      arrow(a2, 710, 260, [[0, 0], [80, 0]]),
    ];
    return ensureObjectIds(raw as never, newId) as unknown as El[];
  }

  // PRD workshop
  const f = ids();
  const c1 = ids();
  const c2 = ids();
  const c3 = ids();
  const t0 = ids();
  const t1 = ids();
  const t2 = ids();
  const t3 = ids();
  const raw = [
    frame(f, 160, 100, 1000, 520, "Requirements lane"),
    text(t0, 180, 80, "PRD workshop"),
    rect(c1, 220, 180, 260, 140, "#fff", { strokeColor: "#0066D6" }),
    text(t1, 236, 204, "AC-01  Reproducible"),
    rect(c2, 520, 180, 260, 140, "#fff", { strokeColor: "#0066D6" }),
    text(t2, 536, 204, "AC-02  Stable links"),
    rect(c3, 820, 180, 260, 140, "#FFD23F"),
    text(t3, 836, 204, "Open question"),
  ];
  return ensureObjectIds(raw as never, newId) as unknown as El[];
}
