"use client";

import { Suspense, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { AnalysisWorkbench } from "@/components/features/analysis-workbench";
import { TYPE_LABELS } from "@/lib/meta";
import type { TaskType } from "@/types";

function NewTask() {
  const params = useSearchParams();
  const raw = params.get("type") ?? Object.keys(TYPE_LABELS).find((type) => params.has(type));
  const type = raw && Object.hasOwn(TYPE_LABELS, raw) ? raw as TaskType : undefined;
  const resume = params.has("draft");
  const entry = params.get("entry");
  const id = params.get("draft") ?? (entry && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(entry) ? entry : undefined);
  useEffect(() => {
    if (!type || id !== undefined) return;
    const url = new URL(window.location.href);
    url.searchParams.set("entry", crypto.randomUUID());
    window.history.replaceState(null, "", url);
  }, [id, type]);
  if (type && id === undefined) return <p className="workspace-shell" role="status">正在打开事项…</p>;
  return <AnalysisWorkbench key={id ?? "choose"} initialType={type} draftId={id} resume={resume} />;
}

export default function NewTaskPage() {
  return (
    <div className="workspace-page care-page">
      <Suspense fallback={<p role="status" className="workspace-shell">正在打开…</p>}><NewTask /></Suspense>
    </div>
  );
}
