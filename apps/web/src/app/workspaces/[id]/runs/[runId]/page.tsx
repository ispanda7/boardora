"use client";
import { use, useEffect, useState } from "react";
import { packageApi, type RunResult } from "@/lib/packages";
import { useT } from "@/lib/i18n";
import { ErrorState, LoadingState } from "@/components/StatusUI";
import { AppShell } from "@/components/shell/AppShell";

export default function RunResultPage({ params }: { params: Promise<{ id: string; runId: string }> }) {
  const { id, runId } = use(params);
  const { t } = useT();
  const [run, setRun] = useState<RunResult | null | undefined>(undefined);

  useEffect(() => {
    packageApi
      .getRun(runId)
      .then(setRun)
      .catch(() => setRun(null));
  }, [runId]);

  if (run === undefined) {
    return (
      <AppShell mode="workspace" workspaceId={id}>
        <LoadingState label={t("loadingGeneric")} />
      </AppShell>
    );
  }
  if (run === null) {
    return (
      <AppShell mode="workspace" workspaceId={id}>
        <ErrorState onRetry={() => location.reload()} />
      </AppShell>
    );
  }

  const hash = run.result?.hash ?? "";
  const short = hash ? hash.slice(0, 8) : "—";

  return (
    <AppShell mode="workspace" workspaceId={id}>
      <h1 className="text-2xl font-semibold">{t("runResult")}</h1>
      <p className="mt-1 text-muted">{t("runSucceeded", { hash: short })}</p>
      {(run.result?.criteria ?? []).map((c) =>
        c.status === "passed" ? (
          <div key={c.id} className="mt-3 rounded-[10px] border border-[#9DD9C4] bg-[#E8F7F1] px-4 py-3 text-[#0C5C42]">
            {c.id} {t("criterionPassed")}. {c.evidence}
          </div>
        ) : null,
      )}
      <ul className="mt-4 space-y-3">
        {(run.result?.criteria ?? []).map((c) => (
          <li key={c.id} className="flex items-center justify-between gap-3 rounded-lg border border-line bg-white px-4 py-3">
            <span>
              {c.id} {c.text}
            </span>
            <strong className={c.status === "passed" ? "text-success" : "text-danger"}>
              {c.status === "passed" ? t("criterionPassed") : t("criterionNoEvidence")}
            </strong>
          </li>
        ))}
      </ul>
    </AppShell>
  );
}
