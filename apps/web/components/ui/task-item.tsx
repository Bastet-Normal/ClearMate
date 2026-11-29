"use client";

import Link from "next/link";
import { CalendarClock, ChevronRight } from "lucide-react";
import { formatCaseDay } from "@/lib/utils";
import { CareTopicIcon } from "@/components/ui/care-topic-icon";
import { RiskBadge } from "@/components/ui/risk-badge";
import { getStatusMeta } from "@/lib/meta";
import type { TaskPreview } from "@/lib/local-store";
import type { CaseEvent } from "@/types";

export function TaskItem({ task }: { task: TaskPreview }) {
  const updated = task.updated_at || task.created_at;
  const reminder = task.reminder_at?.slice(0, 10);
  const risk = task.risk_level;
  const latest = task.timeline?.reduce<CaseEvent | undefined>(
    (last, entry) => !last || entry.date >= last.date ? entry : last, undefined,
  );
  return (
    <article className="workspace-panel case-card" data-scenario={task.task_type}>
      <Link href={`/tasks/detail?id=${encodeURIComponent(task.id)}`} className="case-card-link">
        <span className="case-card-icon"><CareTopicIcon type={task.task_type} /></span>
        <div className="case-card-main">
          <h2 className="case-card-title">{task.title}</h2>
          {task.nextAction && <p className="case-card-description line-clamp-2">下一步：{task.nextAction}</p>}
          {(latest || (!task.nextAction && task.description)) && <p className="case-card-description line-clamp-2">
            {latest ? `最近进展：${latest.note}` : task.description}
          </p>}
        </div>
        <div className="case-card-meta">
          <span className="case-card-status">{getStatusMeta(task.status).label}</span>
          {risk && risk !== "low" && <RiskBadge level={risk} data-risk={risk} className="case-card-risk" />}
          {reminder ? <span className="case-card-reminder"><CalendarClock aria-hidden="true" /> <time dateTime={reminder}>{formatCaseDay(reminder)}</time>跟进</span>
            : <time dateTime={updated}>{new Date(updated).toLocaleDateString("zh-CN", { month: "long", day: "numeric" })}更新</time>}
        </div>
        <ChevronRight className="case-card-chevron" aria-hidden="true" />
      </Link>
    </article>
  );
}
