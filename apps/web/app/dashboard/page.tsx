"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarClock, ChevronRight, Plus } from "lucide-react";
import { getStats, getTaskPreviews, workspaceScope } from "@/lib/local-store";
import { readWorkspace } from "@/lib/workspace-store";
import type { Workspace } from "@/lib/workspace-schema";
import { TaskItem } from "@/components/ui/task-item";
import { formatCaseDay, getLocalDate } from "@/lib/utils";

export default function DashboardPage() {
  const [data, setData] = useState<Workspace>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let generation = 0;
    const load = () => {
      const current = ++generation;
      setData(undefined);
      setFailed(false);
      readWorkspace(workspaceScope()).then((workspace) => { if (current === generation) setData(workspace); })
        .catch(() => { if (current === generation) setFailed(true); });
    };
    load();
    window.addEventListener("cm:auth-change", load);
    return () => { generation += 1; window.removeEventListener("cm:auth-change", load); };
  }, []);

  const stats = data && getStats(data);
  const today = getLocalDate();
  const followUp = (data?.tasks ?? []).flatMap((task) => task.reminder_at && !["archived", "completed"].includes(task.status)
    ? [{ task, date: task.reminder_at.slice(0, 10) }] : [])
    .sort((a, b) => a.date.localeCompare(b.date));
  const days = new Map<string, Workspace["tasks"]>();
  for (const { task, date } of followUp) {
    const group = days.get(date);
    if (group) group.push(task);
    else days.set(date, [task]);
  }
  const recent = data ? getTaskPreviews(data).slice(0, 5) : [];

  return (
    <div className="workspace-page">
      <div className="workspace-shell workspace-narrow workspace-flow">
        <header className="workspace-intro">
          <h1>跟进日期</h1>
          {!!data?.tasks.length && <Link href="/tasks/new" className="workspace-primary"><Plus className="h-4 w-4" aria-hidden="true" /> 记一件事</Link>}
        </header>
        {failed ? <p role="alert">无法读取本机工作区。</p> : !stats ? <p role="status">正在加载…</p> : recent.length === 0 ? (
          <section className="workspace-panel case-list-empty">
            <CalendarClock aria-hidden="true" />
            <h2 className="workspace-section-title">还没有跟进安排</h2>
            <p>先记下要办的事，保存后就可以选个日子跟进。</p>
            <Link href="/tasks/new" className="workspace-primary"><Plus className="h-4 w-4" aria-hidden="true" /> 记一件事</Link>
          </section>
        ) : (
          <>
            <section className="workspace-panel board-agenda" aria-labelledby="board-agenda-heading">
              <h2 id="board-agenda-heading" className="workspace-section-title flex items-center gap-2"><CalendarClock className="h-5 w-5 shrink-0" aria-hidden="true" /> 跟进安排</h2>
              {days.size ? Array.from(days, ([date, tasks]) => (
                <section className="board-day" key={date}>
                  <h3 className="board-agenda-date">
                    <time dateTime={date}>{formatCaseDay(date)}</time>
                    {date < today && <span className="text-amber-800 dark:text-amber-300">已过日期</span>}
                    {date === today && <span className="board-agenda-today">今天</span>}
                  </h3>
                  <ul>
                    {tasks.map(task => <li key={task.id}>
                      <Link className="board-agenda-link" href={`/tasks/detail?id=${encodeURIComponent(task.id)}&view=journal`}>
                        <strong>{task.title}</strong><ChevronRight className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    </li>)}
                  </ul>
                </section>
              )) : <p className="workspace-copy">打开存好的事，在「办理进展」里选个日子。</p>}
            </section>
            <dl className="workspace-panel board-stats" aria-label="事项统计">
              <div><dt>待处理</dt><dd>{stats.pendingTasks}</dd></div>
              <div><dt>高风险待处理</dt><dd className={stats.highRiskTasks ? "text-red-800 dark:text-red-300" : undefined}>{stats.highRiskTasks}</dd></div>
              <div><dt>已办结</dt><dd>{stats.completedTasks}</dd></div>
            </dl>
            <section className="space-y-3">
              <div className="flex items-center justify-between"><h2 className="workspace-section-title">最近更新</h2>
                <Link href="/tasks" className="care-text-button">所有事情 <ChevronRight aria-hidden="true" /></Link>
              </div>
              <ul className="case-register" aria-label="最近更新的事项">
                {recent.map((task) => <li key={task.id}><TaskItem task={task} /></li>)}
              </ul>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
