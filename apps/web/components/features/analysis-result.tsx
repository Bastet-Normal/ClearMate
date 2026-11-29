"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ArrowUpRight, Check, ClipboardCheck, Copy, Download, FolderPlus, LifeBuoy, Phone, Share2, ShieldAlert, Volume2 } from "lucide-react";
import { useConfirm } from "@/components/ui/confirm";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { getStoredProfile } from "@/lib/local-store";
import { getProviderMeta, RISK_META } from "@/lib/meta";
import { fillTemplate } from "@/lib/template-filler";
import { redactPrivateDetails } from "@/lib/unified-analyze";
import type { AnalysisResult, CaseFacts, Template } from "@/types";
import type { LocalProfile } from "@/lib/workspace-schema";

interface Props {
  result: AnalysisResult;
  topic: string;
  facts?: CaseFacts;
  className?: string;
  isElder?: boolean;
  completed?: string[];
  changingStep?: boolean;
  onComplete?: (action: string) => void;
  drafts?: Record<string, string>;
  onDraftsChange?: (drafts: Record<string, string>) => void;
  onSaveDrafts?: () => void;
  onSaveCase?: () => void;
  savingCase?: boolean;
  generalGuidance?: boolean;
}

function downloadText(name: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: "text/plain;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function DraftEditor({ template, facts, profile, draft, onChange }: {
  template: Template;
  facts?: CaseFacts;
  profile?: LocalProfile;
  draft?: string;
  onChange: (draft?: string) => void;
}) {
  const { toast } = useToast();
  const [editing, setEditing] = useState(false);
  const content = draft ?? fillTemplate(template.content, facts, profile);
  return (
    <section className="draft-paper">
      <h4>{template.title}</h4>
      {editing ? <textarea aria-label={template.title} autoFocus value={content} onChange={(event) => onChange(event.target.value)} maxLength={50000}
          rows={8} className="workspace-input mt-2 w-full resize-y font-normal leading-relaxed" />
        : <p className="draft-reading">{content}</p>}
      <div className="draft-tools flex flex-wrap gap-2">
        <button type="button" className="btn btn-sm btn-secondary" aria-pressed={editing}
          onClick={() => setEditing(!editing)}>{editing ? "收起编辑" : "改一改"}</button>
        <button type="button" className="btn btn-sm btn-secondary" onClick={async () => {
          try {
            await navigator.clipboard.writeText(content);
            toast.success("已复制材料");
          } catch {
            toast.error("无法复制，请下载材料或手动选择文本。");
          }
        }}>
          <Copy className="h-4 w-4" aria-hidden="true" /> 复制
        </button>
        <button type="button" className="btn btn-sm btn-ghost" onClick={() => downloadText(`${template.title}.txt`, content)}>
          <Download className="h-4 w-4" aria-hidden="true" /> 下载
        </button>
        {draft !== undefined && <button type="button" className="btn btn-sm btn-ghost" onClick={() => onChange()}>恢复自动填入</button>}
      </div>
    </section>
  );
}

const TABS = [
  { key: "actions", title: "下一步" },
  { key: "drafts", title: "怎么说" },
  { key: "evidence", title: "留好证据" },
] as const;

export function AnalysisResultView({ result, topic, facts, className, isElder, completed = [], changingStep, onComplete, drafts, onDraftsChange,
  onSaveDrafts, onSaveCase, savingCase, generalGuidance }: Props) {
  const [tab, setTab] = useState<typeof TABS[number]["key"]>("actions");
  const [profile, setProfile] = useState<LocalProfile>();
  const [includeProfile, setIncludeProfile] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const speechRef = useRef<SpeechSynthesisUtterance>();
  const controlsRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const contentId = useId();
  const confirm = useConfirm();
  const { toast } = useToast();
  const urgent = result.risk_level === "critical" || result.risk_level === "high";
  const label = urgent ? RISK_META[result.risk_level].label : generalGuidance ? "一般建议" : result.assessment === "insufficient" ? "还可以补材料"
    : result.assessment === "unconfirmed" ? "待核对"
    : RISK_META[result.risk_level].label;
  const provider = getProviderMeta(result._provider);
  const actions = result.suggested_actions;
  const currentIndex = actions.findIndex(action => !completed.includes(action));
  const finished = actions.length > 0 && currentIndex === -1;
  const heading = finished ? "建议里的步骤都做好了。" : actions[currentIndex] || result.summary;
  const emergency = result.risk_level === "critical" ? result.help_channels.find(channel => channel.contact === "110") : undefined;
  const helpChannels = result.help_channels.filter(channel => !emergency || channel.contact !== emergency.contact);
  const stepsTitle = finished ? "做过的步骤" : completed.length ? "其他步骤" : "接着做";

  useEffect(() => {
    let version = 0;
    const refresh = () => {
      const request = ++version;
      setProfile(undefined);
      setIncludeProfile(false);
      getStoredProfile().then((stored) => { if (request === version) setProfile(stored); }).catch(() => {});
    };
    refresh();
    window.addEventListener("cm:auth-change", refresh);
    return () => { version += 1; window.removeEventListener("cm:auth-change", refresh); };
  }, []);

  useEffect(() => () => {
    const speech = speechRef.current;
    if (!speech) return;
    speech.onend = speech.onerror = null;
    window.speechSynthesis?.cancel();
  }, []);

  const shareWithFamily = async () => {
    const text = redactPrivateDetails([
      `ClearMate · ${topic}`, ...(actions.includes(result.summary) ? [] : [result.summary]), "",
      ...(finished ? [heading] : actions.filter(action => !completed.includes(action)).slice(0, 3)),
    ].join("\n"));
    const canShare = typeof navigator.share === "function";
    const agreed = await confirm({
      title: "预览分享内容",
      message: <pre className="whitespace-pre-wrap break-words font-sans">{text}</pre>,
      confirmText: canShare ? "打开分享" : "复制摘要",
    });
    if (!agreed) return;
    try {
      if (canShare) await navigator.share({ title: "ClearMate 事项摘要", text });
      else {
        await navigator.clipboard.writeText(text);
        toast.success("已复制分享摘要");
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) toast.error("暂时无法分享");
    }
  };

  const speak = () => {
    if (!window.speechSynthesis) { toast.error("当前浏览器不支持朗读"); return; }
    if (speechRef.current) {
      speechRef.current = undefined;
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    const spoken = currentIndex >= 0 ? actions.filter(action => !completed.includes(action)).slice(0, 3) : [heading];
    if (urgent && result.summary !== heading) spoken.unshift(result.summary);
    const speech = new SpeechSynthesisUtterance(spoken.join("。"));
    speech.lang = "zh-CN";
    speech.rate = isElder || onSaveCase ? 0.85 : 1;
    speech.onend = speech.onerror = () => {
      if (speechRef.current !== speech) return;
      speechRef.current = undefined;
      setSpeaking(false);
    };
    speechRef.current = speech;
    setSpeaking(true);
    window.speechSynthesis.speak(speech);
  };

  function selectTab(nextTab: typeof tab) {
    if (nextTab === tab) return;
    const controls = controlsRef.current;
    const content = contentRef.current;
    if (controls && content) {
      const scrollDelta = content.getBoundingClientRect().top - controls.getBoundingClientRect().bottom;
      if (scrollDelta < -1) window.scrollBy({ top: scrollDelta, behavior: "instant" });
    }
    setTab(nextTab);
  }

  return (
    <section className={cn("care-result", className)} aria-label="整理结果">
      <div className={cn("result-brief", urgent && "result-brief-urgent")}>
        <header className="result-header">
          <div className="result-lead">
            <p className="care-next-label">
              {currentIndex >= 0 ? <span className="result-step" aria-label={`第 ${currentIndex + 1} 步`}>{currentIndex + 1}</span>
                : <span className="result-step">{finished ? <Check aria-hidden="true" /> : <ClipboardCheck aria-hidden="true" />}</span>}
              {finished ? "已做完" : currentIndex > 0 ? "接下来做" : currentIndex >= 0 ? "先做这一步" : "办理建议"}
            </p>
            {urgent && <span className="result-risk"><ShieldAlert aria-hidden="true" /> {label}</span>}
          </div>
          <h2 className="result-heading" aria-live="polite">{heading}</h2>
          {emergency && (
            <div className="result-emergency">
              <a href="tel:110" className="result-call"><Phone aria-hidden="true" /> 拨打 110</a>
              <p>{emergency.desc}</p>
            </div>
          )}
          {urgent && result.summary !== heading && <p className="result-warning">{result.summary}</p>}
          {onComplete && currentIndex >= 0 && <button type="button" className="care-result-action result-complete"
            disabled={changingStep} onClick={() => onComplete(actions[currentIndex])}>
            <Check aria-hidden="true" /> 这一步做好了
          </button>}
          {onSaveCase && completed.length > 0 && <p className="result-progress-note" role="status">
            已勾选 {completed.length} 步，保存这件事后可以接着办。
          </p>}
          {result._error && <p role="status" className="text-sm text-amber-800 dark:text-amber-300">{result._error}</p>}
        </header>
        <div className="result-toolbar" role="group" aria-label="使用这份办理建议">
          <button type="button" className="care-result-action" onClick={speak} aria-pressed={speaking}>
            <Volume2 aria-hidden="true" /> {speaking ? "停止朗读" : "听下一步"}
          </button>
          <button type="button" className="care-result-action" onClick={shareWithFamily}>
            <Share2 aria-hidden="true" /> 分享给家人
          </button>
          {onSaveCase && <button type="button" className="care-result-action care-save" onClick={onSaveCase} disabled={savingCase}>
            <FolderPlus aria-hidden="true" /> {savingCase ? "正在保存…" : "保存这件事"}
          </button>}
        </div>
      </div>
      <div className="result-controls" ref={controlsRef}>
        <nav aria-label="查看办理建议" className="result-nav">
          {TABS.map(({ key, title }) => (
            <button type="button" key={key} onClick={() => selectTab(key)} aria-pressed={tab === key} aria-controls={contentId}
              className="result-tab">{title}</button>
          ))}
        </nav>
      </div>
      <div ref={contentRef} id={contentId} className="result-content">
        {tab === "actions" && (
          <>
            {actions.length > (currentIndex >= 0 ? 1 : 0) && (
              <section className="result-section">
                <h3 className="journal-section-heading">{stepsTitle}</h3>
                <ol aria-label={stepsTitle} className="journal-steps">
                  {actions.map((action, index) => {
                    if (index === currentIndex) return null;
                    const done = completed.includes(action);
                    return (
                      <li key={`${index}-${action}`} className="result-action-row">
                        <span className="result-step" aria-label={`第 ${index + 1} 步`}>{index + 1}</span>
                        <div>
                          <p className="result-action-text" data-done={done}>{action}</p>
                          {onComplete && <button type="button" className="step-toggle" disabled={changingStep}
                            onClick={() => onComplete(action)} aria-pressed={done}
                            aria-label={`${done ? "撤销已做" : "标为已做"}：${action}`}>
                            {done && <Check aria-hidden="true" />}
                            {done ? "已做 · 撤销" : "标为已做"}
                          </button>}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </section>
            )}
            {!!helpChannels.length && (
              <section className="result-section">
                <h3 className="journal-section-heading">可以找谁帮忙</h3>
                <ul className="result-channels">
                  {helpChannels.map((channel, index) => {
                    const href = channel.url || (/^\d{3,6}$/.test(channel.contact) ? `tel:${channel.contact}` : undefined);
                    const isPhone = href?.startsWith("tel:");
                    const linkLabel = isPhone ? `拨打 ${channel.contact}` : "打开网站";
                    return (
                      <li key={`${channel.name}-${index}`} className="result-channel">
                        <span className="result-channel-icon"><LifeBuoy aria-hidden="true" /></span>
                        <div className="result-channel-copy">
                          <strong>{channel.name} {channel.contact && !channel.name.includes(channel.contact) && <span>{channel.contact}</span>}</strong>
                          <p>{channel.desc}</p>
                        </div>
                        {href && <a href={href} target={href.startsWith("https") ? "_blank" : undefined} rel="noreferrer"
                          aria-label={`${linkLabel}，${channel.name}`} className="care-result-action result-channel-link">
                          {linkLabel} {isPhone ? <Phone aria-hidden="true" /> : <ArrowUpRight aria-hidden="true" />}
                        </a>}
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}
          </>
        )}

        {tab === "evidence" && (
          <>
            {!generalGuidance && <section className="result-section">
              <h3 className="journal-section-heading">请对照原文看一看</h3>
              {result.summary !== heading && <p>{result.summary}</p>}
              {result.extracted_facts?.length ? (
                <dl className="result-facts">
                  {result.extracted_facts.map((item, index) => (
                    <div key={index}>
                      <dt>{item.label}</dt>
                      <dd>{item.value}</dd>
                      <dd>原文「{item.quote}」</dd>
                    </div>
                  ))}
                </dl>
              ) : result.key_facts.length ? <ul className="result-evidence-list">{result.key_facts.map((item, index) => <li key={index}>{item}</li>)}</ul>
                : <p className="result-source-note">还没有读到金额、日期等信息。</p>}
            </section>}
            {!!result.evidence?.length && (
              <section className="result-section">
                <h3 className="journal-section-heading">需要核实的信号</h3>
                <div className="result-signals">
                  {result.evidence.map(({ quote, reason }, index) => (
                    <blockquote key={index}>
                      <p>「{quote}」</p><p className="result-source-note">{reason}</p>
                    </blockquote>
                  ))}
                </div>
              </section>
            )}
            {[
              { title: "建议留好的材料", items: result.evidence_checklist },
              { title: "待核实问题", items: result.questions_to_verify },
            ].filter(({ items }) => items.length > 0).map(({ title, items }) => (
              <section className="result-section" key={title}>
                <h3 className="journal-section-heading">{title}</h3>
                <ul className="result-evidence-list">
                  {items.map((item, index) => <li key={index}>{item}</li>)}
                </ul>
              </section>
            ))}
            {!!result.references?.length && (
              <section className="result-section">
                <h3 className="journal-section-heading">官方依据</h3>
                <div className="result-references">
                  {result.references.map((source) => (
                    <article key={source.url}>
                      <a href={source.url} target="_blank" rel="noreferrer" className="care-text-button">
                        <span>{source.title}</span><ArrowUpRight aria-hidden="true" />
                      </a>
                      <p className="result-source-note">{source.note}</p>
                      <time dateTime={source.effectiveDate}>生效日期 {source.effectiveDate}</time>
                    </article>
                  ))}
                </div>
              </section>
            )}
            {!!result.model_notes?.length && (
              <div className="rounded-xl bg-surface-1 p-4">
                <h3 className="mb-2 font-semibold">模型补充 · 待核实</h3>
                <ul className="space-y-1.5 text-sm">{result.model_notes.map((note, index) => <li key={index}>• {note}</li>)}</ul>
              </div>
            )}
            {!!result.similar_cases.length && (
              <details className="rounded-xl border border-border p-4 text-sm">
                <summary className="cursor-pointer font-semibold">相似情形参考</summary>
                {result.similar_cases.map((item) => <p key={item.title} className="mt-2"><strong>{item.title}。</strong>{item.advice}</p>)}
              </details>
            )}
          </>
        )}

        {tab === "drafts" && (
          <>
            {result.counter_scripts[0] && <section className="journal-quote">
              <h3 className="journal-section-heading">可以这样说</h3>
              <p>{result.counter_scripts[0]}</p>
              <button type="button" className="care-text-button" onClick={async () => {
                try { await navigator.clipboard.writeText(result.counter_scripts[0]); toast.success("已复制这句话"); }
                catch { toast.error("可以长按这句话，选择复制。"); }
              }}><Copy aria-hidden="true" /> 复制这句话</button>
            </section>}
            {result.templates.length > 0 && <details className="journal-disclosure">
              <summary>查看或修改完整沟通稿</summary>
              <div className="space-y-4 py-3">
                {(profile?.real_name || profile?.phone) && (
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={includeProfile} onChange={(event) => setIncludeProfile(event.target.checked)} />
                    将本机保存的姓名和电话填入材料
                  </label>
                )}
                {result.templates.map((template, index) => (
                  <DraftEditor key={`${template.title}-${index}`} template={template} facts={facts} profile={includeProfile ? profile : undefined}
                    draft={drafts && Object.hasOwn(drafts, template.title) ? drafts[template.title] : undefined} onChange={(value) => {
                      if (value !== undefined) onDraftsChange?.({ ...drafts, [template.title]: value });
                      else {
                        const next = { ...drafts };
                        delete next[template.title];
                        onDraftsChange?.(next);
                      }
                    }} />
                ))}
                {onSaveDrafts && <button type="button" className="workspace-primary" onClick={onSaveDrafts}>保存沟通稿修改</button>}
              </div>
            </details>}
            {result.counter_scripts.length > 1 && (
              <details className="rounded-xl border border-border p-4 text-sm">
                <summary className="cursor-pointer font-semibold">其他沟通建议</summary>
                {result.counter_scripts.slice(1).map((script, index) => <p key={index} className="mt-2 leading-relaxed">{script}</p>)}
              </details>
            )}
          </>
        )}
      </div>
      <footer className="result-origin">
        <p>{urgent ? provider.label : `${label} · ${provider.label}`}</p>
        <p>{result.disclaimer}</p>
      </footer>
    </section>
  );
}
