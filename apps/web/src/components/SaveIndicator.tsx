"use client";
import { useT } from "@/lib/i18n";
import type { SaveState } from "@/lib/autosave";
import type { CollabLiveState } from "@/lib/collab-client";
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

const liveTone: Record<CollabLiveState, string> = {
  connecting: "tool-save is-muted",
  live: "tool-save",
  reconnecting: "tool-save is-muted",
  offline: "tool-save is-danger",
};

const liveTextTone: Record<CollabLiveState, string> = {
  connecting: "text-muted",
  live: "text-success",
  reconnecting: "text-muted",
  offline: "text-danger",
};

/** Text status: colour is never the only signal. role=status announces changes politely. */
export function SaveIndicator({
  state,
  onRetry,
  onSaveNow,
  compact,
  liveState,
}: {
  state: SaveState;
  onRetry: () => void;
  onSaveNow: () => void;
  compact?: boolean;
  /** When set, connection status is preferred over local save wording. */
  liveState?: CollabLiveState | null;
}) {
  const { t } = useT();
  const liveLabel =
    liveState === "live"
      ? t("save_live")
      : liveState === "reconnecting" || liveState === "connecting"
        ? t("save_reconnecting")
        : liveState === "offline"
          ? t("save_offline")
          : null;

  if (compact) {
    return (
      <span className="inline-flex items-center gap-2">
        <span role="status" className={liveLabel && liveState ? liveTone[liveState] : toolTone[state]}>
          {liveLabel ?? t(`save_${state}` as const)}
        </span>
        {state === "error" && !liveLabel && (
          <button type="button" className="tool-btn" onClick={onRetry}>
            {t("retrySave")}
          </button>
        )}
      </span>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-3">
      <span role="status" className={`text-sm ${liveLabel && liveState ? liveTextTone[liveState] : tone[state]}`}>
        {liveLabel ?? t(`save_${state}` as const)}
      </span>
      {state === "error" && !liveLabel && (
        <button type="button" className={btnGhost} onClick={onRetry}>
          {t("retrySave")}
        </button>
      )}
      {(state === "dirty" || state === "idle") && !liveLabel && (
        <button type="button" className={btnGhost} onClick={onSaveNow}>
          {t("saveNow")}
        </button>
      )}
    </div>
  );
}
