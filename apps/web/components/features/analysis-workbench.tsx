"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Camera, ChevronDown, ChevronRight, FileText, LockKeyhole, PencilLine, X } from "lucide-react";
import { CaseBack } from "@/components/ui/case-back";
import { CareTopicIcon } from "@/components/ui/care-topic-icon";
import { ImageUpload, MAX_CASE_IMAGES } from "@/components/ui/image-upload";
import { ThinkingSteps } from "@/components/ui/thinking-steps";
import { useToast } from "@/components/ui/toast";
import { useConfirm } from "@/components/ui/confirm";
import { AnalysisResultView } from "./analysis-result";
import { CaseStart, type QuickGuide } from "./case-start";
import { CaseFactsEditor } from "./case-facts";
import { VoiceInput } from "./voice-input";
import { useCaseAnalysis } from "./use-case-analysis";
import { imageEvidence, readCaseDocument } from "@/lib/document-text";
import { createTask, saveCaseDraft, workspaceScope } from "@/lib/local-store";
import { readWorkspace } from "@/lib/workspace-store";
import { caseMaterialTitle } from "@/lib/utils";
import { caseDraftId, EMPTY_FACTS, MAX_CASE_EVIDENCE, type CaseDraft } from "@/lib/workspace-schema";
import type { AnalysisResult, CaseEvidence, ImageAttachment, TaskType } from "@/types";

const SCENARIOS = [
  {
    type: "refund_request", title: "网购售后", label: "退货退款", hint: "商品有问题，想退换",
    intro: "您办到哪一步了？",
    materialsLabel: "补充订单或商家回复", photoLabel: "选订单或商品照片", editorLabel: "补充订单和商家的答复",
    placeholder: "例如：耳机型号和订单不符，商家拒绝退款。我有订单和聊天截图。",
    example: "11月18日我在京东购买了一台标价 1,299 元的咖啡机，11月21日签收。收到的型号与订单不同。我向商家发了商品照片，客服说拆封后无法退换，我希望换成订单里的型号。",
  },
  {
    type: "subscription_cancel", title: "自动续费", label: "关掉续费", hint: "会员自动扣了钱",
    intro: "这笔钱是从哪里扣的？",
    materialsLabel: "补充扣款记录", photoLabel: "选扣款截图", editorLabel: "说说这笔扣款",
    placeholder: "例如：今天发现会员被扣费。我希望关闭下次扣款，也想了解能否申请退回这笔费用。",
    example: "11月23日支付宝扣了我 68 元的会员费。我记得上个月开通过试用，没有找到续费前的通知。我想关闭续费，并向服务商询问能否退回这笔扣款。",
  },
  {
    type: "scam_check", title: "可疑消息", label: "识别骗局", hint: "有人要转账或验证码",
    intro: "先别转钱、点链接，也别给验证码。",
    materialsLabel: "给我看看可疑消息", photoLabel: "选聊天或短信截图", editorLabel: "贴上可疑消息，或说说对方的要求",
    placeholder: "粘贴可疑消息，或描述对方要求你做什么、你是否已付款。",
    example: "对方自称是电商客服，说可以处理订单退款。他要求我先缴纳 500 元解冻保证金，再把收到的验证码发给他。我还没有付款。",
  },
  {
    type: "document_review", title: "合同与账单", label: "看账单和合同", hint: "费用或条款看不懂",
    intro: "先找出想核对的那一页。",
    materialsLabel: "用文字或语音补充", photoLabel: "拍照或选截图", editorLabel: "写下看不懂的那一笔或那一条",
    placeholder: "粘贴想核对的条款，或上传 PDF。长文件请先选取与金额、时间或争议有关的段落。",
    example: "合同写明 12月1日付款 5,000 元，交付日期以商家通知为准。条款没有说明延期如何处理，我想先向对方确认。",
  },
] as const;

const TITLE_BY_TYPE: Partial<Record<TaskType, string>> = {
  complaint: "消费投诉", bill_check: "账单核对", shopping_risk: "购物风险", general_life_issue: "消费事项",
};

interface AnalysisSnapshot {
  result: AnalysisResult;
  heading: string;
  guided: boolean;
}

interface WorkbenchProps {
  initialType?: TaskType;
  draftId?: string;
  resume?: boolean;
  resources?: ReactNode;
}

export function AnalysisWorkbench(props: WorkbenchProps) {
  const { draftId, resume } = props;
  const [scope, setScope] = useState("");
  const [loaded, setLoaded] = useState<{scope: string; draft?: CaseDraft; taskId?: string; error?: string}>();
  useEffect(() => {
    const sync = () => setScope(workspaceScope());
    sync();
    window.addEventListener("cm:auth-change", sync);
    return () => window.removeEventListener("cm:auth-change", sync);
  }, []);
  useEffect(() => {
    if (!scope) return;
    if (!draftId) { setLoaded({ scope }); return; }
    let active = true;
    readWorkspace(scope).then(workspace => {
      if (active) setLoaded({ scope, draft: workspace.case_drafts?.find(row => caseDraftId(row) === draftId),
        taskId: workspace.tasks.find(task => task.source_draft_id === draftId)?.id });
    }).catch(() => {
      if (active) setLoaded({ scope, error: "暂时无法读取本机草稿。" });
    });
    return () => { active = false; };
  }, [scope, draftId]);
  if (!loaded || loaded.scope !== scope) return <p className="workspace-shell" role="status">正在打开事项…</p>;
  if (!loaded.draft && (resume || loaded.taskId || loaded.error)) {
    return <section className="workspace-shell workspace-narrow">
      <h1 className="workspace-section-title">{loaded.error ?? (loaded.taskId ? "这件事已经保存" : "找不到这份草稿")}</h1>
      <Link className="workspace-text-action" href={loaded.taskId ? `/tasks/detail?id=${encodeURIComponent(loaded.taskId)}` : "/tasks"}>
        {loaded.taskId ? "打开这件事" : "回到我的事情"}
      </Link>
    </section>;
  }
  return <WorkbenchEditor key={scope} {...props} scope={scope} initial={loaded.draft} />;
}

function restoreImages(draft?: CaseDraft) {
  return (draft?.images ?? []).map(image => image.ocrStatus === "loading" ? { ...image, ocrStatus: "error" as const } : image);
}

function newDraftHref(type: TaskType) {
  return `/tasks/new?type=${type}&entry=${crypto.randomUUID()}`;
}

function WorkbenchEditor({ initialType, resources, scope, draftId, initial }: WorkbenchProps & { scope: string; initial?: CaseDraft }) {
  const picked = initial?.type ?? initialType;
  const saved = useRef(initial);
  const revision = useRef(initial?.revision);
  const writes = useRef(Promise.resolve());
  const restoring = useRef(true);
  const submitted = useRef(false);
  const [draftStatus, setDraftStatus] = useState(initial ? "已恢复本机草稿" : "");
  const taskType = picked ?? "refund_request";
  const [choosing, setChoosing] = useState(!picked);
  const choices = useRef<HTMLDivElement>(null);
  const [input, setInput] = useState(initial?.input ?? "");
  const [images, setImages] = useState<ImageAttachment[]>(() => restoreImages(initial));
  const [documents, setDocuments] = useState<CaseEvidence[]>(initial?.documents ?? []);
  const [materialsOpen, setMaterialsOpen] = useState(!!initial);
  const [editorOpen, setEditorOpen] = useState(!!initial?.input);
  const [importingPhotos, setImportingPhotos] = useState(false);
  const [listening, setListening] = useState(false);
  const [reading, setReading] = useState(false);
  const [analysing, setAnalysing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState("");
  const [snapshot, setSnapshot] = useState<AnalysisSnapshot | undefined>(initial?.review);
  const [reviewing, setReviewing] = useState(!!initial?.review);
  const [facts, setFacts] = useState(initial?.review?.facts ?? EMPTY_FACTS);
  const [completed, setCompleted] = useState<string[]>(initial?.review?.completed ?? []);
  const [drafts, setDrafts] = useState<Record<string, string>>(initial?.review?.scripts ?? {});
  const [title, setTitle] = useState(() => initial?.review && initial.review.title === initial.review.heading
    ? caseMaterialTitle(initial) || initial.review.title : initial?.review?.title ?? "");
  const editor = useRef<HTMLTextAreaElement>(null);
  const output = useRef<HTMLElement>(null);
  const photoPicker = useRef<HTMLInputElement>(null);
  const filePicker = useRef<HTMLInputElement>(null);
  const materialHeading = useRef<HTMLHeadingElement>(null);
  const changed = useRef(0);
  const { toast } = useToast();
  const confirm = useConfirm();
  const analyze = useCaseAnalysis();
  const router = useRouter();
  const selected = SCENARIOS.find((scenario) => scenario.type === taskType);
  const isDocument = taskType === "document_review" || taskType === "bill_check";
  const scenario = selected ?? (isDocument ? SCENARIOS[3] : undefined);
  const displayedTitle = selected?.title ?? TITLE_BY_TYPE[taskType] ?? "消费事项";
  const readingMaterials = reading || importingPhotos || images.some((image) => image.ocrStatus === "loading");
  const hasMaterials = Boolean(input.trim() || documents.length || images.length);
  const imageLimit = Math.min(MAX_CASE_IMAGES, MAX_CASE_EVIDENCE - documents.length);
  const busy = analysing || saving;
  const [resultTitle, ...resultContext] = snapshot?.heading.split(" · ") ?? [];

  const evidence = [...images.map(imageEvidence), ...documents];
  const description = [input.trim(), ...evidence.filter(item => item.text.trim())
    .map(item => `【${item.name}】\n${item.text.trim()}`)].filter(Boolean).join("\n\n");

  useEffect(() => {
    if (restoring.current || !picked || !draftId || submitted.current) { restoring.current = false; return; }
    const previous = saved.current;
    const materialTitle = caseMaterialTitle({ input, documents, images });
    const renamed = title.trim().length > 0 && title.trim() !== snapshot?.heading && title.trim() !== materialTitle;
    const hasReviewEdits = renamed || completed.length > 0 ||
      Object.values(facts).some(value => value?.trim()) || Object.keys(drafts).length > 0;
    // Reading a different guide must not create a draft or replace an existing one.
    if (snapshot?.guided && !hasReviewEdits && previous?.review?.heading !== snapshot.heading &&
        (!hasMaterials || previous?.review)) {
      setDraftStatus("");
      return;
    }
    if (!previous && !hasMaterials && !snapshot) return;
    const draft: CaseDraft | undefined = hasMaterials || snapshot ? {
      id: draftId, revision: crypto.randomUUID(), updated_at: new Date().toISOString(), type: picked, input, images, documents,
      review: snapshot && { heading: snapshot.heading, guided: snapshot.guided, result: snapshot.result, facts, completed, scripts: drafts, title },
    } : undefined;
    saved.current = draft;
    setDraftStatus("正在保存草稿…");
    writes.current = writes.current.then(async () => {
      if (saved.current !== draft) return;
      await saveCaseDraft(scope, draftId, draft, revision.current);
      revision.current = draft?.revision;
      if (saved.current === draft) setDraftStatus(draft ? "草稿已存到本机" : "");
    }).catch((error: unknown) => {
      if (saved.current === draft) setDraftStatus(error instanceof Error ? error.message : "本机草稿未保存，请重试。");
    });
  }, [picked, draftId, scope, input, images, documents, snapshot, facts, completed, drafts, title, hasMaterials]);

  useEffect(() => {
    if (picked) (materialHeading.current ?? output.current)?.focus({ preventScroll: true });
  }, [picked]);

  const showChoices = useCallback(() => {
    flushSync(() => {
      setReviewing(false);
      setChoosing(true);
    });
    const previous = choices.current?.querySelector<HTMLButtonElement>(`[data-scenario="${taskType}"]`);
    window.scrollTo({ top: 0, behavior: "instant" });
    (previous ?? choices.current?.querySelector("button"))?.focus();
  }, [taskType]);

  useEffect(() => {
    function returnHome() {
      if (listening) toast.info("请先结束语音输入");
      else if (busy || readingMaterials) toast.info("请等当前操作完成");
      else showChoices();
    }
    window.addEventListener("cm:show-choices", returnHome);
    return () => window.removeEventListener("cm:show-choices", returnHome);
  }, [busy, readingMaterials, listening, showChoices, toast]);

  function openResult() {
    setReviewing(true);
    window.requestAnimationFrame(() => {
      output.current?.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: "instant" });
    });
  }

  function focusMaterialStart() {
    (materialHeading.current ?? output.current)?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function discardResult() {
    changed.current += 1;
    setSnapshot(undefined);
    setProblem("");
  }

  function restoreReview(review?: CaseDraft["review"]) {
    setSnapshot(review);
    setFacts(review?.facts ?? EMPTY_FACTS);
    setCompleted(review?.completed ?? []);
    setDrafts(review?.scripts ?? {});
    setTitle(review && review.title === review.heading ? caseMaterialTitle({ input, documents, images }) || review.title : review?.title ?? "");
  }

  function selectScenario(type: TaskType) {
    if (type !== picked) {
      router.push(newDraftHref(type));
      return;
    }
    flushSync(() => {
      setReviewing(!!snapshot);
      setChoosing(false);
    });
    focusMaterialStart();
  }

  function openEditor() {
    flushSync(() => {
      setMaterialsOpen(true);
      setEditorOpen(true);
    });
    editor.current?.focus();
  }

  async function addDocument(file: File) {
    setProblem("");
    setMaterialsOpen(true);
    setReading(true);
    try {
      if (evidence.length >= MAX_CASE_EVIDENCE) throw new Error(`每件事最多保存 ${MAX_CASE_EVIDENCE} 份材料。`);
      const item = await readCaseDocument(file);
      discardResult();
      setDocuments(current => [...current, item]);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "读取文件失败，请手动输入相关内容。");
    } finally {
      setReading(false);
    }
  }

  async function showAdvice(guide?: QuickGuide) {
    if (choosing || listening || readingMaterials || busy) return;
    const heading = guide?.name ?? displayedTitle;
    if (snapshot && snapshot.guided === !!guide && snapshot.heading === heading) { openResult(); return; }
    const storedReview = saved.current?.review;
    if (guide && storedReview?.guided && storedReview.heading === heading) {
      restoring.current = true;
      restoreReview(storedReview);
      setDraftStatus("已恢复本机草稿");
      openResult();
      return;
    }
    if (description.length > 50000) { setProblem("请缩短材料，将用于整理的文本控制在 50,000 字符内。"); return; }
    if (evidence.length > MAX_CASE_EVIDENCE) { setProblem(`请将材料减少到 ${MAX_CASE_EVIDENCE} 份以内。`); return; }
    const editVersion = changed.current;
    setAnalysing(true);
    setProblem("");
    try {
      const analysis = await analyze(taskType, heading, description);
      const urgentMaterial = description && analysis.assessment === "signals" &&
        (analysis.risk_level === "critical" && guide?.risk_level !== "critical" ||
          analysis.risk_level === "high" && !["critical", "high"].includes(guide?.risk_level ?? ""));
      const result = guide && !urgentMaterial ? {
        ...analysis,
        summary: guide.summary ?? guide.suggested_actions?.[0] ?? analysis.suggested_actions[0] ?? analysis.summary,
        counter_scripts: guide.counter_scripts ?? analysis.counter_scripts,
        evidence_checklist: guide.evidence_checklist ?? analysis.evidence_checklist,
        templates: guide.templates ?? analysis.templates,
        risk_level: guide.risk_level ?? analysis.risk_level,
        assessment: guide.assessment ?? analysis.assessment,
        help_channels: [...(guide.help_channels ?? []), ...analysis.help_channels].filter((channel, index, all) =>
          all.findIndex(item => item.name === channel.name && item.contact === channel.contact) === index),
        suggested_actions: guide.suggested_actions ?? analysis.suggested_actions,
      } : analysis;
      if (changed.current !== editVersion) {
        setProblem("材料在整理期间有更新，请用当前版本重新整理。");
        return;
      }
      setCompleted([]);
      setFacts(EMPTY_FACTS);
      setDrafts({});
      setTitle(caseMaterialTitle({ input, documents, images }) || heading);
      setSnapshot({ result, heading, guided: !!guide });
      openResult();
    } catch {
      setProblem("暂时无法整理，请保留当前输入后重试。");
    } finally {
      setAnalysing(false);
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (hasMaterials) void showAdvice();
  }

  async function clearDraft() {
    if (!draftId) return;
    if (!await confirm({ title: "清除这份草稿？", message: "将移除这份草稿中的材料和已勾选的步骤。", confirmText: "清除草稿", danger: true })) return;
    if (workspaceScope() !== scope) return;
    setSaving(true);
    try {
      await writes.current;
      await saveCaseDraft(scope, draftId, undefined, revision.current);
      saved.current = undefined;
      revision.current = undefined;
      router.replace(newDraftHref(taskType));
    } catch (error) {
      toast.error("未能清除草稿", error instanceof Error ? error.message : "请重试。");
    } finally {
      setSaving(false);
    }
  }

  async function handleSave() {
    if (!snapshot || submitted.current) return;
    if (scope !== workspaceScope()) { toast.error("工作区已切换，请重新整理后保存。"); return; }
    submitted.current = true;
    setSaving(true);
    try {
      await writes.current;
      const draft = saved.current;
      const savedRevision = draft?.review?.heading === snapshot.heading && draft.revision === revision.current ? draft.revision : undefined;
      const task = await createTask({
        title: title.trim() || snapshot.heading, task_type: taskType, description, evidence, confirmed_facts: facts, drafts, completed_actions: completed,
        guided: snapshot.guided, draftId: savedRevision ? draftId : undefined, draftRevision: savedRevision,
      }, snapshot.result, scope);
      if (scope !== workspaceScope()) return;
      toast.success("已存到「我的事情」");
      router.push(`/tasks/detail?id=${encodeURIComponent(task.id)}`);
    } catch (error) {
      submitted.current = false;
      toast.error("保存失败", error instanceof Error ? error.message : "请检查浏览器存储后重试。");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="workspace-shell care-workbench care-home" data-view={choosing ? "choose" : "case"}>
      {!(reviewing && snapshot) && <form onSubmit={handleSubmit} className="care-form" aria-label="整理消费事项" aria-busy={analysing}>
        {choosing && <div ref={choices} className="care-choice-panel">
          <header className="care-hero">
            <h1 id="care-choice-heading">您想处理哪件事？</h1>
            <p>选一项，看看接下来怎么做</p>
          </header>
          <div role="group" aria-labelledby="care-choice-heading" className="care-scenarios">
            {SCENARIOS.map(({ type, label, hint }) => (
              <button key={type} type="button" data-scenario={type} className="care-case"
                aria-labelledby={`care-choice-label-${type}`} aria-describedby={`care-choice-hint-${type}`}
                onClick={() => selectScenario(type)}>
                <span className="care-case-icon"><CareTopicIcon type={type} /></span>
                <span className="care-case-copy">
                  <strong id={`care-choice-label-${type}`} className="care-case-title">{label}</strong>
                  <span id={`care-choice-hint-${type}`} className="care-case-hint">{type === picked && saved.current ? "继续这份草稿" : hint}</span>
                  <ChevronRight className="care-case-arrow" aria-hidden="true" />
                </span>
              </button>
            ))}
          </div>
          {resources}
        </div>}

        {!choosing && <section className="care-materials" data-scenario={taskType} aria-labelledby="care-material-heading">
          <CaseBack disabled={busy || readingMaterials || listening} onClick={showChoices}>重选问题</CaseBack>

          <div className="case-start">
            <header className="case-start-heading">
              <h1 id="care-material-heading" tabIndex={-1} ref={materialHeading}>{scenario?.label ?? displayedTitle}</h1>
              {scenario && <p>{scenario.intro}</p>}
              {scenario && <span className="case-start-mark"><CareTopicIcon type={scenario.type} /></span>}
            </header>
            <CaseStart type={taskType} disabled={busy || readingMaterials || listening}
              photoDisabled={busy || readingMaterials || listening || images.length >= imageLimit}
              onGuide={(guide) => void showAdvice(guide)} onPhoto={() => photoPicker.current?.click()}
              onFile={() => filePicker.current?.click()} onWrite={openEditor} />
          </div>

          <button type="button" aria-controls="case-materials-panel" aria-expanded={materialsOpen} className="case-materials-toggle"
            disabled={busy || listening} onClick={() => setMaterialsOpen(!materialsOpen)}>
            <PencilLine aria-hidden="true" />
            <span>{hasMaterials ? "查看或补充材料" : scenario?.materialsLabel ?? "补充照片、语音或文字"}</span>
            <ChevronDown aria-hidden="true" />
          </button>
          <div id="case-materials-panel" className="case-materials-panel" hidden={!materialsOpen}>
            <div className="care-methods">
              {!isDocument && <button type="button" className="care-method care-method-photo"
                disabled={busy || readingMaterials || listening || images.length >= imageLimit}
                onClick={() => photoPicker.current?.click()}>
                <Camera aria-hidden="true" /> {scenario?.photoLabel ?? "拍照或选截图"}
              </button>}
              <VoiceInput disabled={busy || readingMaterials} onListeningChange={setListening} onTranscript={(text) => {
                setInput((current) => `${current ? `${current}\n` : ""}${text}`.slice(0, 12000));
                setEditorOpen(true);
                discardResult();
              }} />
              <button type="button" className="care-method" disabled={busy || listening} aria-expanded={editorOpen}
                aria-controls="care-description-panel" onClick={() => {
                  if (editorOpen) setEditorOpen(false);
                  else openEditor();
                }}><PencilLine aria-hidden="true" /> {input.trim() ? "看看文字" : "自己打字"}</button>
              {!isDocument && <button type="button" className="care-text-button" disabled={busy || readingMaterials || listening}
                onClick={() => filePicker.current?.click()}><FileText aria-hidden="true" /> 选文件</button>}
              <input ref={filePicker} type="file" hidden accept=".pdf,.txt,.md,.csv" disabled={readingMaterials || listening || busy}
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0];
                  event.currentTarget.value = "";
                  if (file) void addDocument(file);
                }} />
            </div>
            <div className="care-text-editor" id="care-description-panel" hidden={!editorOpen}>
              <div className="care-text-editor-heading">
                <label htmlFor="case-description">{scenario?.editorLabel ?? "说说发生了什么"}</label>
                {scenario && !input.trim() && <button type="button" className="care-text-button" disabled={busy}
                  onClick={() => { setInput(scenario.example); discardResult(); }}>试试示例</button>}
              </div>
              <textarea id="case-description" ref={editor} rows={3} maxLength={12000} className="workspace-input resize-y"
                placeholder={scenario?.placeholder} value={input} disabled={busy}
                onChange={(event) => { setInput(event.target.value); discardResult(); }} />
            </div>

            <ImageUpload images={images} picker={photoPicker} limit={imageLimit} disabled={busy || listening} onImporting={(active) => {
              if (active) setMaterialsOpen(true);
              setImportingPhotos(active);
            }}
              onChange={(update) => { setImages(update); discardResult(); }}
              onEditText={(id, text) => {
                setImages((items) => items.map((item) => item.id === id ? { ...item, ocrText: text } : item));
                discardResult();
              }} />

            {documents.map(document => (
              <div className="care-evidence" key={document.id}>
                <div className="care-evidence-row">
                  <span className="care-file-icon"><FileText aria-hidden="true" /></span>
                  <p className="care-evidence-name">{document.name}</p>
                  <button type="button" className="care-icon-button" disabled={busy} aria-label="移除文件"
                    onClick={() => { setDocuments(items => items.filter(item => item.id !== document.id)); discardResult(); }}><X aria-hidden="true" /></button>
                </div>
                <details>
                  <summary>看看读出的文字</summary>
                  <label className="block">
                    <span className="sr-only">文件提取的文字</span>
                    <textarea className="workspace-input mt-2 resize-y" rows={3} value={document.text} maxLength={20000}
                      disabled={busy} onChange={(event) => { const text = event.target.value; setDocuments(items => items.map(item => item.id === document.id ? { ...item, text } : item)); discardResult(); }} />
                  </label>
                </details>
              </div>
            ))}

            <footer className="care-material-footer">
              <div className="care-support">
                <p><LockKeyhole aria-hidden="true" /> {draftStatus || "默认在本机整理"}</p>
                {(hasMaterials || (snapshot && saved.current?.review?.heading === snapshot.heading)) && <button type="button" className="care-text-button" disabled={busy || readingMaterials || listening}
                  onClick={() => void clearDraft()}>清除草稿</button>}
              </div>
              <button type="submit" className="workspace-primary care-primary" disabled={!hasMaterials || readingMaterials || listening || busy}>
                {listening ? "正在听您说…" : readingMaterials ? "正在读材料…" : analysing ? "正在整理…" : snapshot && !snapshot.guided ? "回到办理建议" : "按材料整理"}
                <ArrowRight aria-hidden="true" />
              </button>
            </footer>
          </div>
          {problem && <p role="alert" className="care-error">{problem}</p>}
        </section>}
      </form>}

      {analysing && <ThinkingSteps currentStep="正在整理您提供的内容…" className="workspace-panel p-4" />}

      {reviewing && !choosing && snapshot && (
        <section ref={output} tabIndex={-1} className="care-results" data-scenario={taskType} aria-label="办理建议">
          <div className="journal-result-intro">
            <CaseBack disabled={saving} onClick={() => {
              flushSync(() => setReviewing(false));
              focusMaterialStart();
            }}>{snapshot.guided ? "返回上一步" : "回看我的情况"}</CaseBack>
            <h1>{resultTitle}</h1>
            {resultContext.length > 0 && <p className="case-title-context">{resultContext.join(" · ")}</p>}
          </div>
          <AnalysisResultView result={snapshot.result} topic={scenario?.label ?? displayedTitle} facts={facts} drafts={drafts} onDraftsChange={setDrafts}
            completed={completed} changingStep={saving}
            onComplete={action => setCompleted(items => items.includes(action) ? items.filter(item => item !== action) : [...items, action])}
            onSaveCase={handleSave} savingCase={saving} generalGuidance={!description} />
          {draftStatus && <p className="journal-muted">{draftStatus}</p>}
          <details className="workspace-panel care-optional">
            <summary><span>补充资料或改个名字</span><ChevronDown aria-hidden="true" /></summary>
            <div className="care-optional-fields">
              <label className="mb-4 block font-semibold">
                事项名称 <input className="workspace-input mt-1.5" value={title} maxLength={120}
                  onChange={(event) => setTitle(event.target.value)} />
              </label>
              <CaseFactsEditor facts={facts} suggestions={snapshot.result.extracted_facts} onChange={setFacts} />
            </div>
          </details>
        </section>
      )}
    </div>
  );
}
