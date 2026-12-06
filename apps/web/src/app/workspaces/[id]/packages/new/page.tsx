"use client";
import { Suspense, use, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { boardApi } from "@/lib/boards";
import { docApi } from "@/lib/docs";
import { packageApi, type PackageItem } from "@/lib/packages";
import { workspaceApi } from "@/lib/api";
import { can } from "@/lib/permissions";
import type { MemberRole } from "@/lib/workspace";
import { useT } from "@/lib/i18n";
import { LoadingState } from "@/components/StatusUI";
import { PageError } from "@/components/PageError";
import { AppShell } from "@/components/shell/AppShell";

function NewPackageInner({ id }: { id: string }) {
  const { t } = useT();
  const router = useRouter();
  const sp = useSearchParams();
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState(false);
  const [role, setRole] = useState<MemberRole>("viewer");
  const [items, setItems] = useState<PackageItem[]>([]);
  const [labels, setLabels] = useState<Record<string, string>>({});

  useEffect(() => {
    (async () => {
      try {
        const ws = await workspaceApi.get(id);
        if (!ws) {
          setError(true);
          return;
        }
        setRole(ws.my_role);
        const boardId = sp.get("board");
        const docId = sp.get("doc");
        const next: PackageItem[] = [];
        const labs: Record<string, string> = {};
        if (boardId) {
          const b = await boardApi.get(boardId);
          if (b) {
            next.push({ type: "board", id: b.id, revision: b.revision });
            labs[b.id] = b.name;
          }
        }
        if (docId) {
          const d = await docApi.get(docId);
          if (d) {
            next.push({ type: "doc", id: d.id, revision: d.revision });
            labs[d.id] = d.title;
          }
        }
        if (!next.length) {
          const [boards, docs] = await Promise.all([boardApi.list(id), docApi.list(id)]);
          if (boards[0]) {
            const b = await boardApi.get(boards[0].id);
            if (b) {
              next.push({ type: "board", id: b.id, revision: b.revision });
              labs[b.id] = b.name;
            }
          }
          if (docs[0]) {
            const d = await docApi.get(docs[0].id);
            if (d) {
              next.push({ type: "doc", id: d.id, revision: d.revision });
              labs[d.id] = d.title;
            }
          }
        }
        setItems(next);
        setLabels(labs);
      } catch {
        setError(true);
      } finally {
        setBusy(false);
      }
    })();
  }, [id, sp]);

  async function createAndReview() {
    setBusy(true);
    try {
      const pkg = await packageApi.create(id, items);
      router.push(`/workspaces/${id}/packages/${pkg.id}`);
    } catch {
      setError(true);
      setBusy(false);
    }
  }

  if (error) return <PageError onRetry={() => location.reload()} />;
  if (busy && !items.length) return <LoadingState label={t("loadingGeneric")} />;

  return (
    <div>
      <div className="ws-page-head">
        <div>
          <h1>{t("reviewPackage")}</h1>
          <p className="muted" style={{ margin: "4px 0 0" }}>
            {t("reviewPackageHint")}
          </p>
        </div>
      </div>
      <div className="panel panel-pad">
        {items.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>
            {t("noBoards")}
          </p>
        ) : (
          <ul className="space-y-2">
            {items.map((it) => (
              <li key={it.id}>
                <strong>{it.type === "board" ? t("boards") : t("docs")}</strong> {labels[it.id] ?? it.id} · revision{" "}
                {it.revision}
              </li>
            ))}
            <li>
              <strong>AC-01</strong> Package is reproducible
            </li>
            <li>
              <strong>AC-02</strong> Link stays stable after reload
            </li>
          </ul>
        )}
      </div>
      <div className="row" style={{ marginTop: 16, gap: 12 }}>
        <button
          type="button"
          className="btn btn-primary"
          style={!items.length || busy ? { opacity: 0.5 } : undefined}
          disabled={!items.length || busy}
          onClick={createAndReview}
        >
          {t("reviewPackage")}
        </button>
        <Link href={`/workspaces/${id}/boards`} className="btn btn-ghost">
          {t("backToBoard")}
        </Link>
      </div>
      {!can(role, "send") && (
        <p className="muted" style={{ margin: "12px 0 0", fontSize: 13 }}>
          {t("cannotSend")}
        </p>
      )}
    </div>
  );
}

export default function NewPackagePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { t } = useT();
  return (
    <AppShell mode="workspace" workspaceId={id}>
      <Suspense fallback={<LoadingState label={t("loadingGeneric")} />}>
        <NewPackageInner id={id} />
      </Suspense>
    </AppShell>
  );
}
