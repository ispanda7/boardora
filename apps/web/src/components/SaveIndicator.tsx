"use client";
import { useT } from "@/lib/i18n";
import type { SaveState } from "@/lib/autosave";
import { btnGhost } from "./ui";

const tone: Record<SaveState, string> = {
  idle: "text-muted",
  dirty: "text-muted",
  saving: "text-muted",
  saved: "text-success",
  error: "text-danger",
};

const toolTone: Record<SaveState, string> = {
  idle: "tool-save is-muted",
  dirty: "tool-save is-muted",
  saving: "tool-save is-muted",
  saved: "tool-save",
  error: "tool-save is-danger",
};

/** Text status: colour is never the only signal. role=status announces changes politely. */
export function SaveIndicator({
  state,
  onRetry,
  onSaveNow,
  compact,
}: {
  state: SaveState;
  onRetry: () => void;
  onSaveNow: () => void;
  compact?: boolean;
}) {
  const { t } = useT();
  if (compact) {
    return (
      <span className="inline-flex items-center gap-2">
        <span role="status" className={toolTone[state]}>
          {t(`save_${state}` as const)}
        </span>
        {state === "error" && (
          <button type="button" className="tool-btn" onClick={onRetry}>
            {t("retrySave")}
          </button>
        )}
      </span>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-3">
      <span role="status" className={`text-sm ${tone[state]}`}>
        {t(`save_${state}` as const)}
      </span>
      {state === "error" && (
        <button type="button" className={btnGhost} onClick={onRetry}>
          {t("retrySave")}
        </button>
      )}
      {(state === "dirty" || state === "idle") && (
        <button type="button" className={btnGhost} onClick={onSaveNow}>
          {t("saveNow")}
        </button>
      )}
    </div>
  );
}
