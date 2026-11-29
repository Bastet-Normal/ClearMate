"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { CalendarClock, ChevronRight, FolderOpen, Plus, Search } from "lucide-react";
import { getTaskPreviews, workspaceScope, type TaskPreview } from "@/lib/local-store";
import { readWorkspace } from "@/lib/workspace-store";
import { caseDraftId, type CaseDraft } from "@/lib/workspace-schema";
import { caseMaterialTitle } from "@/lib/utils";
import { TaskItem } from "@/components/ui/task-item";
import { CareTopicIcon } from "@/components/ui/care-topic-icon";
import { TYPE_LABELS, RISK_META, RISK_ORDER } from "@/lib/meta";

const TYPE_OPTIONS = [
  { value: "", label: "全部类型" },
  ...Object.entries(TYPE_LABELS).map(([value, meta]) => ({ value, label: meta.shortLabel })),
];

const RISK_OPTIONS = [
  { value: "", label: "全部风险" },
  ...Object.entries(RISK_META).map(([value, meta]) => ({ value, label: meta.label })),
];

function draftRow(draft: CaseDraft) {
  const { type, review, updated_at } = draft;
  const heading = review?.heading ?? TYPE_LABELS[type].shortLabel;
  const [topic, ...stage] = heading.split(" · ");
  const customTitle = review?.title.trim();
  const name = customTitle && customTitle !== heading ? customTitle : caseMaterialTitle(draft);
  return { id: caseDraftId(draft), type, updated_at, name: name || topic,
    context: name ? heading : stage.join(" · ") };
}

function draftUpdateLabel(value: string) {
  const date = new Date(value);
  const now = new Date();
  if (date.toDateString() === now.toDateString()) {
    return "今天 " + date.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit", hour12: false });
  }
  return date.toLocaleDateString("zh-CN", {
    year: date.getFullYear() === now.getFullYear() ? undefined : "numeric", month: "long", day: "numeric",
  });
}

export default function TasksPage() {
  const [tasks, setTasks] = useState<TaskPreview[]>([]);
  const [drafts, setDrafts] = useState<ReturnType<typeof draftRow>[]>([]);
  const [loading, setLoading] = useState(true);
  const [readError, setReadError] = useState(false);
  const [search, setSearch] = useState("");
  const [filterType, setFilterType] = useState("");
  const [filterRisk, setFilterRisk] = useState("");
  const [sortBy, setSortBy] = useState<"time" | "risk">("time");

  useEffect(() => {
    let request = 0;
    const refresh = () => {
      const current = ++request;
      setLoading(true);
      setReadError(false);
      readWorkspace(workspaceScope())
        .then(workspace => {
          if (current !== request) return;
          setTasks(getTaskPreviews(workspace));
          // Older versions appended each edited draft but did not record its date.
          setDrafts((workspace.case_drafts ?? []).map(draftRow).reverse().sort((a, b) =>
            (b.updated_at ? Date.parse(b.updated_at) : 0) - (a.updated_at ? Date.parse(a.updated_at) : 0)));
        })
        .catch(() => { if (current === request) { setTasks([]); setDrafts([]); setReadError(true); } })
        .finally(() => { if (current === request) setLoading(false); });
    };
    refresh();
    window.addEventListener("cm:auth-change", refresh);
    return () => { request += 1; window.removeEventListener("cm:auth-change", refresh); };
  }, []);

  const sortedFiltered = useMemo(() => {
    const query = search.trim().toLowerCase();
    const list = tasks.filter(task => {
      if (query && ![task.title, task.description, task.confirmed_facts?.merchant ?? "",
        ...(task.evidence ?? []).map(entry => entry.name), ...(task.timeline ?? []).map(entry => entry.note)]
        .some(text => text.toLowerCase().includes(query))) return false;
      if (filterType && task.task_type !== filterType) return false;
      if (filterRisk && task.risk_level !== filterRisk) return false;
      return true;
    });
    return list.sort((a, b) => {
      if (sortBy === "risk") {
        const diff = (RISK_ORDER[a.risk_level ?? "low"] ?? 4) - (RISK_ORDER[b.risk_level ?? "low"] ?? 4);
        if (diff !== 0) return diff;
      }
      return Date.parse(b.updated_at) - Date.parse(a.updated_at);
    });
  }, [tasks, search, filterType, filterRisk, sortBy]);

  const filtered = Boolean(search.trim() || filterRisk || filterType);
  function clearFilters() {
    setSearch(""); setFilterType(""); setFilterRisk("");
    setSortBy("time");
  }

  const newCaseLink = (
    <Link href="/tasks/new" className="workspace-primary shrink-0">
      <Plus className="h-4 w-4" aria-hidden="true" /> 记一件事
    </Link>
  );

  return (
    <div className="workspace-page">
      <div className="workspace-shell case-list-shell">
        <header className="workspace-intro journal-intro">
          <div>
            <h1>我的事情</h1>
            {!loading && !readError && tasks.length > 0 && <p aria-live="polite">
              {filtered ? `找到 ${sortedFiltered.length} 件，共 ${tasks.length} 件` : `已保存 ${tasks.length} 件`}
            </p>}
          </div>
          {(tasks.length > 0 || drafts.length > 0 || readError) && newCaseLink}
        </header>

        {!loading && !filtered && drafts.length > 0 && <section className="draft-group" aria-label="本机草稿">
          <h2>继续草稿</h2>
          <ul className="draft-list">{drafts.map(draft => (
            <li key={draft.id} data-scenario={draft.type}>
              <Link className="draft-link workspace-panel" href={`/tasks/new?draft=${encodeURIComponent(draft.id)}`}>
                <span className="case-card-icon"><CareTopicIcon type={draft.type} /></span>
                <span className="draft-copy"><strong>{draft.name}</strong>
                  {draft.context && <span>{draft.context}</span>}
                </span>
                {draft.updated_at && <time dateTime={draft.updated_at}><span className="sr-only">最后编辑于</span>{draftUpdateLabel(draft.updated_at)}</time>}
                <ChevronRight className="case-card-chevron" aria-hidden="true" />
              </Link>
            </li>
          ))}</ul>
        </section>}
        {tasks.length > 0 && <div className="journal-tools">
          <details className="case-search-tools">
            <summary><Search aria-hidden="true" /> 查找事情{filtered ? "（已筛选）" : sortBy === "risk" ? "（按风险排序）" : ""}</summary>
            <div className="case-filters" role="search" aria-label="查找事项">
              <div className="case-search">
                <Search className="h-4 w-4" aria-hidden="true" />
                <input
                  type="search"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  aria-label="搜索事项" placeholder="找名称、经过或商家答复"
                  className="workspace-input"
                />
              </div>
              <select aria-label="事项类型" value={filterType} onChange={e => setFilterType(e.target.value)} className="workspace-input">
                {TYPE_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
              <select aria-label="风险等级" value={filterRisk} onChange={e => setFilterRisk(e.target.value)} className="workspace-input">
                {RISK_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
              <select aria-label="排序方式" value={sortBy} onChange={e => setSortBy(e.target.value === "risk" ? "risk" : "time")} className="workspace-input">
                <option value="time">按更新</option>
                <option value="risk">按风险</option>
              </select>
            </div>
            {(filtered || sortBy !== "time") && <button type="button" className="care-text-button" onClick={clearFilters}>显示全部，按最近更新排</button>}
          </details>
          <Link href="/dashboard" className="journal-date-link"><CalendarClock aria-hidden="true" /> 跟进日期</Link>
        </div>}

        {loading ? <p className="workspace-panel p-5" role="status">正在读取本机事项…</p>
          : readError ? <p className="workspace-panel p-5" role="alert">无法读取工作区，请检查浏览器存储设置。</p>
          : tasks.length === 0 && drafts.length > 0 ? null : tasks.length === 0 ? (
          <section className="workspace-panel case-list-empty">
            <FolderOpen aria-hidden="true" />
            <h2 className="workspace-section-title">还没有存下来的事</h2>
            <p>有消费问题时，可以从这里开始。保存后，随时回来接着办。</p>
            {newCaseLink}
          </section>
        ) : sortedFiltered.length === 0 ? (
          <div className="workspace-panel case-list-empty">
            <Search className="h-7 w-7" aria-hidden="true" />
            <h2 className="workspace-section-title">没有找到这件事</h2>
            <button type="button" className="workspace-text-action" onClick={clearFilters}>
              清除筛选
            </button>
          </div>
        ) : (
          <ul className="case-register" aria-label="事项列表">
            {sortedFiltered.map((task) => (
              <li key={task.id}><TaskItem task={task} /></li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
