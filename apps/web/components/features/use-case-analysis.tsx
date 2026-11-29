"use client";

import { useConfirm } from "@/components/ui/confirm";
import { getOutgoingAnalysis, unifiedAnalyze } from "@/lib/unified-analyze";
import type { TaskType } from "@/types";

export function useCaseAnalysis() {
  const confirm = useConfirm();
  return async (taskType: TaskType, title: string, description: string) => {
    const outgoing = description.trim() ? getOutgoingAnalysis(title, description) : undefined;
    const approved = outgoing && await confirm({
      title: "发送内容供云端辅助？",
      message: (
        <div className="space-y-3">
          <p>接收方 <strong className="break-all">{outgoing.destination}</strong></p>
          <p>请检查下方文本。若仍包含姓名、地址或其他个人资料，可选择仅在设备上整理。</p>
          <pre tabIndex={0} className="max-h-56 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-surface-1 p-3 text-xs">{outgoing.title}{"\n\n"}{outgoing.description}</pre>
        </div>
      ),
      confirmText: "发送并继续",
      cancelText: "仅在设备上整理",
    });
    return unifiedAnalyze(taskType, title, description, approved && outgoing ? outgoing : undefined);
  };
}
