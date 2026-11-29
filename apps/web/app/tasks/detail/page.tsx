"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { CalendarPlus, Download, FileText, History, Paperclip, Pencil, Plus, RefreshCw, Trash2, X } from "lucide-react";
import { AnalysisResultView } from "@/components/features/analysis-result";
import { VoiceInput } from "@/components/features/voice-input";
import { CaseFactsEditor } from "@/components/features/case-facts";
import { useCaseAnalysis } from "@/components/features/use-case-analysis";
import { CaseBack } from "@/components/ui/case-back";
import { useConfirm } from "@/components/ui/confirm";
import { useToast } from "@/components/ui/toast";
import { ThinkingSteps } from "@/components/ui/thinking-steps";
import { addTaskEvent, deleteTask, getTaskRecord, saveAnalysis, setTaskActionDone, updateTask, workspaceScope } from "@/lib/local-store";
import { getStatusMeta, getTypeMeta } from "@/lib/meta";
import { EMPTY_FACTS, MAX_CASE_EVIDENCE } from "@/lib/workspace-schema";
import { downloadFollowUp } from "@/lib/follow-up-calendar";
import { openImage } from "@/lib/read-case-image";
import { imageEvidence, readCaseDocument } from "@/lib/document-text";
import { downloadBackup } from "@/lib/workspace-backup";
import { formatCaseDay, getLocalDate } from "@/lib/utils";
import type { AnalysisResult, CaseEvidence, Task } from "@/types";

const PROGRESS_NOTES: Partial<Record<Task["task_type"], string[]>> = {
  refund_request: ["已提交售后申请", "退件已经寄回", "已经收到退款"],
  subscription_cancel: ["已关闭自动续费", "已申请退回扣款", "已经收到退款"],
  scam_check: ["已通过官方渠道核实", "已联系银行或支付平台", "已向警方反映"],
  document_review: ["已标出有疑问的地方", "已收到书面说明"],
  bill_check: ["已核对扣款记录", "已收到费用明细"],
};
const FOLLOW_UP: Task["status"][] = ["waiting_confirmation", "in_progress", "waiting_response", "completed", "archived"];

function EvidenceFile({ file }: { file: CaseEvidence }) {
  const [open, setOpen] = useState(false);
  return (
    <details className="rounded-xl border border-border p-3 text-sm" onToggle={event => setOpen(event.currentTarget.open)}>
      <summary className="cursor-pointer break-all font-semibold">{file.name}</summary>
      {open && <>
        {file.type === "image" && file.preview && <Image src={file.preview} alt={file.name} width={800} height={600}
          className="mt-3 h-auto max-h-96 w-auto max-w-full object-contain" unoptimized />}
        {file.text && <p className="max-h-64 overflow-auto whitespace-pre-wrap break-words pt-2">{file.text}</p>}
        {(file.original || file.preview) && <a href={file.original || file.preview} download={file.name} className="care-text-button">
          <Download aria-hidden="true" /> 下载原文件
        </a>}
      </>}
    </details>
  );
}

function TaskDetail() {
  const params = useSearchParams();
  const id = params.get("id") || "";
  const initialView = params.get("view") === "journal" ? "journal" : "advice";
  const router = useRouter();
  const confirm = useConfirm();
  const { toast } = useToast();
  const analyze = useCaseAnalysis();
  const [task, setTask] = useState<Task | null>(null);
  const [result, setResult] = useState<AnalysisResult>();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<Task>();
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [view, setView] = useState<"advice" | "journal">("advice");
  const [listening, setListening] = useState(false);
  const [entryMode, setEntryMode] = useState<"closed" | "choose" | "type">("closed");
  const writing = entryMode !== "closed";
  const [eventDate, setEventDate] = useState("");
  const [eventNote, setEventNote] = useState("");
  const [attachments, setAttachments] = useState<CaseEvidence[]>([]);
  const [readingFiles, setReadingFiles] = useState(false);
  const [fileError, setFileError] = useState("");
  const filePicker = useRef<HTMLInputElement>(null);
  const generation = useRef(0);

  useEffect(() => {
    let version = 0;
    const invalidate = () => { generation.current++; };
    const load = () => {
      const request = ++version;
      setLoading(true);
      setDraft(undefined);
      setEntryMode("closed");
      setListening(false);
      setEventNote("");
      setEventDate("");
      invalidate();
      setAttachments([]);
      setReadingFiles(false);
      setFileError("");
      setView(initialView);
      setError("");
      getTaskRecord(id).then((data) => {
        if (request !== version) return;
        setTask(data?.task ?? null);
        setDrafts(data?.task.drafts ?? {});
        setResult(data?.latest?.result_json);
      }).catch(() => { if (request === version) setError("无法读取本机事项。"); })
        .finally(() => { if (request === version) setLoading(false); });
    };
    load();
    window.addEventListener("cm:auth-change", load);
    return () => { version += 1; invalidate(); window.removeEventListener("cm:auth-change", load); };
  }, [id, initialView]);

  async function saveChange(operation: () => Promise<Task | null>) {
    if (busy) return;
    const scope = workspaceScope();
    const current = generation.current;
    setBusy(true);
    try {
      const updated = await operation();
      if (scope !== workspaceScope() || generation.current !== current) return;
      if (!updated) throw new Error("此事项已移除或工作区已切换。");
      setTask(updated);
      return updated;
    } catch (cause) {
      toast.error("修改未保存", cause instanceof Error ? cause.message : "请重试。");
    } finally {
      setBusy(false);
    }
  }

  function change(changes: Parameters<typeof updateTask>[1]) {
    if (task) return saveChange(() => updateTask(task.id, changes));
  }

  async function attachFiles(files: File[]) {
    if (!task || !files.length || readingFiles) return;
    const current = generation.current;
    const available = MAX_CASE_EVIDENCE - (task.evidence?.length ?? 0) - attachments.length;
    const failures: string[] = [];
    const added: CaseEvidence[] = [];
    setReadingFiles(true);
    setFileError("");
    try {
      for (const file of files) {
        if (generation.current !== current) return;
        if (added.length >= available) {
          failures.push(`每件事最多保存 ${MAX_CASE_EVIDENCE} 份材料，其余文件未加入。`);
          break;
        }
        try {
          const attachment = file.type.startsWith("image/")
            ? imageEvidence(await openImage(file))
            : await readCaseDocument(file, { allowScannedPdf: true });
          added.push(attachment);
        } catch (error) {
          failures.push(`${file.name}：${error instanceof Error ? error.message : "无法读取，请重新选择。"}`);
        }
      }
      if (generation.current === current) {
        setAttachments(items => [...items, ...added]);
        setFileError(failures.join(" "));
      }
    } finally {
      if (generation.current === current) setReadingFiles(false);
    }
  }

  async function rerun(target = task) {
    if (!target || processing) return;
    const owner = workspaceScope();
    setProcessing(true);
    try {
      const analysis = await analyze(target.task_type, target.title, target.description);
      await saveAnalysis(target, analysis, owner);
      if (workspaceScope() !== owner) return;
      const next = await getTaskRecord(target.id, owner);
      setTask(next?.task ?? null);
      setResult(next?.latest?.result_json);
    } catch (cause) {
      toast.error("整理失败", cause instanceof Error ? cause.message : "请重试。");
    } finally {
      setProcessing(false);
    }
  }

  async function remove() {
    if (!task) return;
    const oldScope = workspaceScope();
    if (!await confirm({ title: "删除这件事？", message: "事项、证据和分析记录将从当前设备工作区移除。", confirmText: "删除事项", danger: true })) return;
    if (workspaceScope() !== oldScope) return;
    try {
      await deleteTask(task.id);
      router.push("/tasks");
    } catch {
      toast.error("删除未完成，请重试。");
    }
  }

  if (loading) return <p role="status" className="workspace-panel p-6">正在读取本机事项…</p>;
  if (!task || error) return <p role="status" className="workspace-panel p-6">{error || "当前工作区没有这件事。"}</p>;

  const orderedEvents = [...(task.timeline ?? [])].reverse().sort((a, b) => b.date.localeCompare(a.date));
  const done = task.completed_actions ?? [];
  const overdue = !!task.reminder_at && task.reminder_at.slice(0, 10) < getLocalDate() && !["completed", "archived"].includes(task.status);

  return (
    <div className="workspace-flow" data-scenario={task.task_type}>
      <header className="workspace-intro saved-intro">
        <div>
          <h1 className="saved-title">{task.title}</h1>
          <p className="case-heading-meta">
            <span>{getTypeMeta(task.task_type).shortLabel}</span>
            <span className="case-card-status">{getStatusMeta(task.status).label}</span>
          </p>
        </div>
        <nav className="journal-switch" aria-label="查看这件事">
          <button type="button" aria-pressed={view === "advice"} aria-controls="saved-advice" disabled={listening} onClick={() => setView("advice")}>办理建议</button>
          <button type="button" aria-pressed={view === "journal"} aria-controls="saved-journal" onClick={() => setView("journal")}>办理进展</button>
        </nav>
      </header>

      <div className="saved-layout">
        <div id="saved-advice" className="saved-pane" data-active={view === "advice"}>
          {processing ? <ThinkingSteps currentStep="正在整理最新材料…" className="workspace-panel p-5" />
            : result ? <AnalysisResultView result={result} topic={getTypeMeta(task.task_type).shortLabel} generalGuidance={!task.description.trim()} facts={task.confirmed_facts} completed={done} changingStep={busy}
              drafts={drafts} onDraftsChange={setDrafts} onSaveDrafts={async () => {
                if (await change({ drafts })) toast.success("沟通稿已保存");
              }} onComplete={(action) => void saveChange(() => setTaskActionDone(task.id, action, !done.includes(action)))} />
            : <div className="workspace-panel p-5">
                <button type="button" className="workspace-primary" disabled={!task.description.trim()} onClick={() => rerun()}>
                  <RefreshCw className="h-4 w-4" aria-hidden="true" /> 根据当前材料整理
                </button>
              </div>}

          {task.description && <details className="workspace-panel journal-management">
            <summary>回看当时的情况</summary>
            <p className="draft-reading pb-2">{task.description}</p>
          </details>}
          {!!task.evidence?.length && (
            <section className="workspace-panel space-y-3 p-5 sm:p-7">
              <h2 className="workspace-section-title flex items-center gap-2"><FileText className="h-5 w-5" aria-hidden="true" /> 已保存证据</h2>
              {task.evidence.map(file => <EvidenceFile key={file.id} file={file} />)}
            </section>
          )}

        </div>
        <div id="saved-journal" className="saved-pane" data-active={view === "journal"}>
          <section className="workspace-panel journal-panel" aria-labelledby="case-progress">
            <h2 id="case-progress" className="journal-panel-title"><History aria-hidden="true" /> 办理进展</h2>
            <details className="journal-disclosure">
              <summary><span>办到哪了</span><strong>{getStatusMeta(task.status).label}</strong></summary>
              <div className="journal-choices" role="group" aria-label="选择处理状态">
                {FOLLOW_UP.map(status => <button type="button" key={status} aria-pressed={task.status === status}
                  disabled={busy} onClick={() => void change({ status })}>{getStatusMeta(status).label}</button>)}
              </div>
            </details>
            <details className="journal-disclosure">
              <summary><span>下次跟进</span><strong>{task.reminder_at ? formatCaseDay(task.reminder_at) : "选个日子"}</strong></summary>
              <label className="block py-3">哪天再来看看？
                <input type="date" className="workspace-input mt-2" value={task.reminder_at?.slice(0, 10) ?? ""}
                  disabled={busy} onChange={(event) => void change({ reminder_at: event.target.value || null })} />
              </label>
              {task.reminder_at && <>
                <div className="flex flex-wrap items-center gap-4">
                  <button type="button" className="care-text-button" disabled={busy} onClick={() => downloadFollowUp(task)}>
                    <CalendarPlus aria-hidden="true" /> 下载日历提醒
                  </button>
                  <button type="button" className="care-text-button" disabled={busy} onClick={() => void change({ reminder_at: null })}>清除日期</button>
                </div>
                <p className="journal-muted">打开下载的文件，加入日历。提醒时间为跟进日早上 9 点。改期或取消时，也请在日历中更新。</p>
              </>}
            </details>
            {overdue && <p className="my-2 text-amber-800 dark:text-amber-300">跟进日期已到，可以问问进展了。</p>}
            <div className="journal-notes">
              <h3 className="journal-section-heading">跟进记录</h3>
              {!writing && <button type="button" className="workspace-primary" onClick={() => setEntryMode("choose")}>
                <Plus aria-hidden="true" /> 记一条进展
              </button>}
              {writing && <form className="journal-entry" onSubmit={async event => {
                event.preventDefault();
                if ((!eventNote.trim() && !attachments.length) || readingFiles || listening || busy) return;
                const entry = { id: crypto.randomUUID(), date: eventDate || getLocalDate(), note: eventNote.trim() || `补充了 ${attachments.length} 份材料` };
                if (await saveChange(() => addTaskEvent(task.id, entry, attachments))) {
                  setAttachments([]); setFileError("");
                  setEventNote(""); setEventDate(""); setEntryMode("closed"); toast.success("已记下这条进展");
                }
              }}>
                <h4 className="font-semibold">事情有什么进展？</h4>
                <div className="journal-choices" role="group" aria-label="常用记录">
                  {(PROGRESS_NOTES[task.task_type] ?? ["已联系对方，等回复", "已收到处理答复"]).map((note, index) => <button type="button" key={note} autoFocus={index === 0}
                    onClick={() => setEventNote(current => current.trim() ? current.trimEnd() + "。" + note : note)} disabled={busy || eventNote.includes(note) || eventNote.length + note.length + 1 > 3000}>{note}</button>)}
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <button type="button" className="care-text-button" disabled={busy || readingFiles} onClick={() => filePicker.current?.click()}>
                    <Paperclip aria-hidden="true" /> {readingFiles ? "正在读文件…" : "加照片或文件"}
                  </button>
                  <input ref={filePicker} type="file" hidden multiple accept="image/jpeg,image/png,image/webp,image/gif,.pdf,.txt,.md,.csv"
                    onChange={event => {
                      const files = Array.from(event.currentTarget.files ?? []);
                      event.currentTarget.value = "";
                      void attachFiles(files);
                    }} />
                  <VoiceInput disabled={busy} onListeningChange={setListening}
                    onTranscript={text => setEventNote(current => [current.trimEnd(), text].filter(Boolean).join("，").slice(0, 3000))} />
                  {!eventNote && entryMode === "choose" && <button type="button" className="care-text-button" onClick={() => setEntryMode("type")}><Pencil aria-hidden="true" /> 自己打字</button>}
                </div>
                {!!attachments.length && <ul aria-label="这条进展的附件" className="space-y-1">
                  {attachments.map(item => <li key={item.id} className="flex items-center justify-between gap-2">
                    <span className="min-w-0 break-all">{item.name}</span>
                    <button type="button" className="care-icon-button" disabled={busy || readingFiles}
                      aria-label={`移除 ${item.name}`} onClick={() => setAttachments(items => items.filter(row => row.id !== item.id))}><X /></button>
                  </li>)}
                </ul>}
                {fileError && <p className="care-error" role="alert">{fileError}</p>}
                {(eventNote || entryMode === "type") && <label className="block font-semibold">要记下的话
                  <textarea autoFocus={entryMode === "type"} className="workspace-input mt-2" value={eventNote} maxLength={3000} rows={2}
                    placeholder="记下联系了谁、收到什么答复，或接下来要做什么" onChange={e => { setEntryMode("type"); setEventNote(e.target.value); }} />
                </label>}
                <details className="journal-disclosure">
                  <summary>记录日期 <strong>{eventDate ? formatCaseDay(eventDate) : "今天"}</strong></summary>
                  <label className="block py-2">选择记录日期<input type="date" className="workspace-input mt-1" value={eventDate || getLocalDate()} onChange={e => setEventDate(e.target.value)} /></label>
                </details>
                <div className="flex flex-wrap gap-3">
                  <button type="submit" className="workspace-primary" disabled={busy || listening || readingFiles || (!eventNote.trim() && !attachments.length)}>存下这条记录</button>
                  <button type="button" className="care-text-button" disabled={busy || listening || readingFiles} onClick={() => setEntryMode("closed")}>收起</button>
                </div>
              </form>}
              {orderedEvents.length ? <ol className="journal-timeline">
                {orderedEvents.map(entry => <li key={entry.id}><time dateTime={entry.date}>{formatCaseDay(entry.date)}</time>
                  <p>{entry.note}</p>
                  {!!entry.evidence_ids?.length && <div className="mt-2 space-y-2">
                    {task.evidence?.filter(item => entry.evidence_ids?.includes(item.id)).map(file => <EvidenceFile key={file.id} file={file} />)}
                  </div>}
                </li>)}
              </ol> : !writing && <p className="journal-muted">可以记下今天做了什么，回来时接着看。</p>}
            </div>
          </section>
          <details className="workspace-panel journal-management">
            <summary>修改、备份或删除这件事</summary>
            <div className="case-progress-actions flex flex-wrap gap-x-2 gap-y-1">
              <button type="button" className="btn btn-sm btn-secondary" onClick={() => setDraft(task)} disabled={busy || processing}>
                <Pencil className="h-4 w-4" aria-hidden="true" /> 修改这件事
              </button>
              <button type="button" className="btn btn-sm btn-ghost" onClick={async () => {
                try { await downloadBackup(task.id); }
                catch { toast.error("暂时无法下载事项备份"); }
              }} disabled={busy || processing}>
                <Download className="h-4 w-4" aria-hidden="true" /> 下载备份
              </button>
              <button type="button" className="btn btn-sm btn-ghost" onClick={remove} disabled={busy || processing}>
                <Trash2 className="h-4 w-4" aria-hidden="true" /> 删除
              </button>
            </div>
            {draft && (
              <form className="workspace-panel space-y-4 p-5 sm:p-7" onSubmit={async (event) => {
                event.preventDefault();
                const changed = draft.description.trim() !== task.description;
                const updated = await change({
                  title: draft.title.trim(), description: draft.description.trim(), confirmed_facts: draft.confirmed_facts ?? EMPTY_FACTS,
                });
                if (!updated) return;
                setDraft(undefined);
                if (changed) {
                  setResult(undefined);
                  if (updated.description.trim()) void rerun(updated);
                }
              }}>
                <h2 className="workspace-section-title">修改这件事</h2>
                <label className="block text-sm font-semibold">这件事叫什么
                  <input required className="workspace-input mt-1.5" maxLength={120} value={draft.title}
                    onChange={(event) => setDraft({ ...draft, title: event.target.value })} />
                </label>
                <label className="block text-sm font-semibold">用于整理的原始材料
                  <textarea className="workspace-input mt-1.5 min-h-36 resize-y" value={draft.description} maxLength={50000}
                    onChange={(event) => setDraft({ ...draft, description: event.target.value })} />
                </label>
                <CaseFactsEditor facts={draft.confirmed_facts ?? EMPTY_FACTS} suggestions={result?.extracted_facts}
                  onChange={(confirmed_facts) => setDraft({ ...draft, confirmed_facts })} />
                <div className="flex justify-end gap-2">
                  <button type="button" className="btn btn-md btn-secondary" onClick={() => setDraft(undefined)}>取消</button>
                  <button type="submit" className="workspace-primary" disabled={busy || !draft.title.trim()}>保存修改</button>
                </div>
              </form>
            )}

            {result && !!task.description.trim() && !processing && <button type="button" className="btn btn-md btn-secondary" disabled={busy} onClick={() => rerun()}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" /> 重新整理
            </button>}
          </details>
        </div>
      </div>
    </div>
  );
}

export default function TaskDetailPage() {
  return (
    <div className="workspace-page">
      <div className="workspace-shell saved-shell">
        <CaseBack href="/tasks">返回我的事情</CaseBack>
        <Suspense fallback={<p role="status">正在加载事项…</p>}><TaskDetail /></Suspense>
      </div>
    </div>
  );
}
