"use client";
import { useId, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/lib/i18n";
import { workspaceApi } from "@/lib/api";
import { checkWorkspaceName, NAME_MAX, type NameProblem } from "@/lib/workspace";

/** Renders as a `.panel`; place it inside `.create-panel` on the workspaces page. */
export function CreateWorkspaceForm({ onCreated }: { onCreated?: () => void }) {
  const { t } = useT();
  const router = useRouter();
  const id = useId();
  const [name, setName] = useState("");
  const [problem, setProblem] = useState<NameProblem | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const existing = (await workspaceApi.list()).map((w) => w.name);
    const local = checkWorkspaceName(name, existing);
    if (local) return setProblem(local);
    setBusy(true);
    const r = await workspaceApi.create(name);
    setBusy(false);
    if (!r.ok) return setProblem(r.problem);
    onCreated?.();
    router.push(`/workspaces/${r.workspace.id}`);
  }

  return (
    <form onSubmit={submit} noValidate className="panel" aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`}>{t("createTitle")}</h2>
      <p>{t("createHint")}</p>
      <label htmlFor={id} className="lbl">
        {t("nameLabel")}
      </label>
      <input
        id={id}
        value={name}
        maxLength={NAME_MAX + 10}
        autoComplete="off"
        onChange={(e) => {
          setName(e.target.value);
          setProblem(null);
        }}
        aria-invalid={problem ? true : undefined}
        aria-describedby={`${id}-help ${problem ? id + "-err" : ""}`}
        className="field"
        style={problem ? { borderColor: "var(--sn-danger)" } : undefined}
      />
      <p id={`${id}-help`} className="help">
        {t("nameHelp")} ({name.trim().length}/{NAME_MAX})
      </p>
      <p id={`${id}-err`} role="alert" className="field-err" style={{ minHeight: 18, marginTop: 0 }}>
        {problem ? t(problem) : ""}
      </p>
      <button type="submit" disabled={busy} className="btn btn-primary" style={busy ? { opacity: 0.6 } : undefined}>
        {t("create")}
      </button>
    </form>
  );
}
