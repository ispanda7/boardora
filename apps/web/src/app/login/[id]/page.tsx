"use client";
import { Suspense, use, useEffect, useState } from "react";
import { workspaceApi } from "@/lib/api";
import type { AuthConfig } from "@/lib/auth-config";
import { emptyConfig } from "@/lib/auth-config";
import { LoginMethods } from "@/components/LoginMethods";
import { ErrorState, LoadingState } from "@/components/StatusUI";
import { useT } from "@/lib/i18n";

function LoginInner({ id }: { id: string }) {
  const { t } = useT();
  const [name, setName] = useState<string | null>(null);
  const [config, setConfig] = useState<AuthConfig | null>(null);
  const [error, setError] = useState(false);

  function load() {
    setError(false);
    setName(null);
    setConfig(null);
    Promise.all([workspaceApi.get(id), workspaceApi.getAuthConfig(id)])
      .then(([w, c]) => {
        if (!w) {
          setError(true);
          return;
        }
        setName(w.name);
        setConfig(c ?? emptyConfig());
      })
      .catch(() => setError(true));
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (error)
    return (
      <div className="p-6">
        <ErrorState title={t("errorTitle")} onRetry={load} />
      </div>
    );
  if (!config || name === null)
    return (
      <div className="p-6">
        <LoadingState label={t("loadingGeneric")} />
      </div>
    );
  return <LoginMethods name={name} config={config} workspaceId={id} />;
}

export default function LoginPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { t } = useT();
  return (
    <Suspense
      fallback={
        <div className="p-6">
          <LoadingState label={t("loadingGeneric")} />
        </div>
      }
    >
      <LoginInner id={id} />
    </Suspense>
  );
}
