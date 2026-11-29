"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Phone, RotateCcw, Volume2 } from "lucide-react";
import Link from "next/link";
import { CaseBack } from "@/components/ui/case-back";
import { useToast } from "@/components/ui/toast";
import { safeGetItem } from "@/lib/client-storage";
import { workspaceScope } from "@/lib/local-store";
import { changeWorkspace, readWorkspace } from "@/lib/workspace-store";
import type { StoredChecklist } from "@/lib/workspace-schema";

const CHECKLISTS = [
  {
    questions: [
      { id: "q9", text: "您已经给过可疑的人钱或验证码吗？", isDanger: true },
      { id: "q2", text: "对方有没有找您要验证码？", isDanger: true },
      { id: "q8", text: "对方有没有让您先交保证金或解冻费？", isDanger: true },
      { id: "q1", text: "对方有没有让您转账或付款？", isDanger: true },
      { id: "q3", text: "对方有没有让您加微信或 QQ 私下聊？", isDanger: true },
      { id: "q4", text: "对方有没有说一定赚钱、没有风险？", isDanger: true },
      { id: "q5", text: "对方有没有催您马上办，说晚了就来不及？", isDanger: true },
      { id: "q6", text: "您有没有遇到这种情况：通过官方渠道也查不到对方的身份？", isDanger: true },
      { id: "q7", text: "对方有没有说您中奖了，或有东西可以免费领？", isDanger: true },
    ],
  },
  {
    questions: [
      { id: "c1", text: "商品和介绍里说的差别很大吗？", isDanger: true },
      { id: "c2", text: "商家拒绝给您退货或退款了吗？", isDanger: true },
      { id: "c3", text: "您有没有在不知情时被自动扣费？", isDanger: true },
      { id: "c4", text: "收到的商品有质量问题吗？", isDanger: true },
      { id: "c5", text: "商家的宣传有让您误解的地方吗？", isDanger: true },
      { id: "c6", text: "订单过了发货时间，也联系不上商家吗？", isDanger: true },
    ],
  },
  {
    questions: [
      { id: "d1", text: "合同里有您觉得不公平的违约条款吗？", isDanger: true },
      { id: "d2", text: "合同写了到期自动续费或续约吗？", isDanger: true },
      { id: "d3", text: "合同写了对方可以自行改条款吗？", isDanger: true },
      { id: "d4", text: "合同要求您提供和这次交易无关的个人信息吗？", isDanger: true },
      { id: "d5", text: "金额或期限有没有写不清楚的地方？", isDanger: true },
    ],
  },
];

const TAB_TITLES = ["疑似诈骗", "消费售后", "合同条款"];
const TASK_TYPES = ["scam_check", "refund_request", "document_review"];

export default function SelfCheckPage() {
  const [active, setActive] = useState(0);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const questionHeading = useRef<HTMLHeadingElement>(null);
  const reportHeading = useRef<HTMLHeadingElement>(null);
  const [saved, setSaved] = useState<StoredChecklist[]>([]);
  const [answers, setAnswers] = useState<Record<string, boolean>>({});
  const [reported, setReported] = useState(false);
  const [saving, setSaving] = useState(false);
  const { toast } = useToast();
  const list = CHECKLISTS[active];
  const question = list.questions[questionIndex] ?? list.questions[0];
  const signals = list.questions.filter((item) => answers[item.id] === true);
  const answered = list.questions.filter((item) => answers[item.id] !== undefined).length;
  const urgent = active === 0 && (answers.q2 || answers.q8 || answers.q9);

  const nextStep = urgent
    ? answers.q9 ? "现在联系银行或支付平台，并尽快报警。保留交易记录与聊天内容。"
      : "先暂停付款或提供验证码，通过官方入口核实对方身份。"
    : signals.length
      ? ["保留与对方的记录，核实消息来源后再决定是否行动。", "保留订单和商家答复，先通过原平台售后入口沟通。", "标出需要核对的条款，请对方给出书面解释。"][active]
      : "您已回答的情况中，暂时没有发现风险信号。对不确定的事项，可继续补充原始材料。";

  useEffect(() => {
    let version = 0;
    const load = () => {
      const request = ++version;
      setLoading(true);
      setQuestionIndex(0);
      setAnswers({});
      setReported(false);
      setSaved([]);
      readWorkspace(workspaceScope()).then((workspace) => {
        if (version !== request) return;
        const items = workspace.self_checks ?? [];
        setSaved(items);
        const existing = items.find((item) => item.listIndex === active);
        if (existing) { setAnswers(existing.answers); setReported(true); }
      }).catch(() => {}).finally(() => { if (version === request) setLoading(false); });
    };
    load();
    window.addEventListener("cm:auth-change", load);
    return () => { version += 1; window.removeEventListener("cm:auth-change", load); window.speechSynthesis?.cancel(); };
  }, [active]);

  async function persist(reset = false) {
    const owner = workspaceScope();
    const snapshot = { listIndex: active, answers, timestamp: new Date().toISOString() };
    setSaving(true);
    if (!reset) {
      setReported(true);
      requestAnimationFrame(() => reportHeading.current?.focus());
    }
    try {
      const items = await changeWorkspace(owner, (workspace) => {
        const other = (workspace.self_checks ?? []).filter((entry) => entry.listIndex !== active);
        workspace.self_checks = reset ? other : [...other, snapshot];
        return workspace.self_checks;
      });
      if (owner === workspaceScope()) {
        setSaved(items);
        if (reset) { setAnswers({}); setReported(false); showQuestion(0); }
      }
    } catch {
      toast.error("无法保存自检记录");
    } finally {
      setSaving(false);
    }
  }

  function showQuestion(index: number) {
    setQuestionIndex(index);
    requestAnimationFrame(() => questionHeading.current?.focus());
  }

  return (
    <div className="workspace-page">
      <div className="workspace-shell guide-shell check-shell workspace-flow">
        <div>
          <CaseBack href="/">返回首页</CaseBack>
          <header className="workspace-intro"><div><h1>风险自检</h1><p>按您知道的情况回答。</p></div></header>
        </div>
        <nav aria-label="自检类别" className="check-categories">
          {TAB_TITLES.map((name, index) => <button type="button" key={name} className="workspace-scenario"
            aria-pressed={active === index} onClick={() => setActive(index)} disabled={saving}>
            {name}
          </button>)}
        </nav>
        {loading ? <p role="status">正在打开自检…</p> : !reported && (
          <section className="workspace-panel workspace-section check-sheet">
            <div className="check-question">
              <div className="check-position">
                <p>第 {questionIndex + 1} 个问题，共 {list.questions.length} 个</p>
                <progress aria-label="当前题目位置" value={questionIndex + 1} max={list.questions.length} />
              </div>
              <h2 id="check-question" tabIndex={-1} ref={questionHeading} aria-live="polite">{question.text}</h2>
              <div className="check-answers" role="group" aria-labelledby="check-question">
                {[true, false].map(choice => <button key={String(choice)} type="button"
                  aria-pressed={answers[question.id] === choice} disabled={saving}
                  onClick={() => setAnswers(before => ({ ...before, [question.id]: choice }))}>
                  {answers[question.id] === choice && <Check aria-hidden="true" />}{choice ? "有" : "没有"}
                </button>)}
              </div>
            </div>
            {urgent && <p className="check-warning"><strong>先留意</strong>　{nextStep}</p>}
            <div className="check-navigation">
              <div className="flex flex-wrap gap-x-5">
                {questionIndex > 0 && <button className="care-text-button" type="button" onClick={() => showQuestion(questionIndex - 1)}><ArrowLeft aria-hidden="true" /> 上一个</button>}
                {questionIndex + 1 < list.questions.length && <button className="care-text-button" type="button" onClick={() => showQuestion(questionIndex + 1)}>
                  {answers[question.id] === undefined ? "先跳过" : "下一个"} <ArrowRight aria-hidden="true" />
                </button>}
              </div>
              <button type="button" className="workspace-primary" disabled={saving || answered === 0} onClick={() => persist()}>查看结果</button>
            </div>
          </section>
        )}
        {reported && (
          <section className="workspace-panel workspace-section check-report" aria-label="自检结果" aria-live="polite" data-urgent={!!urgent}>
            <div className="check-report-message">
              <h2 ref={reportHeading} tabIndex={-1} className="workspace-section-title">{urgent ? "请先暂停风险操作" : "自检下一步"}</h2>
              <p className="journal-section-heading">{nextStep}</p>
              {answered < list.questions.length && <p className="workspace-copy">还有 {list.questions.length - answered} 项未回答，结果只涵盖已选内容。</p>}
            </div>
            <div className="check-report-actions">
              <button type="button" className="btn btn-sm btn-secondary" onClick={() => {
                if (!window.speechSynthesis) { toast.error("当前浏览器不支持朗读"); return; }
                if (window.speechSynthesis.speaking) { window.speechSynthesis.cancel(); return; }
                const speech = new SpeechSynthesisUtterance(nextStep);
                speech.lang = "zh-CN";
                speech.rate = safeGetItem("cm_elder_mode") === "elder" ? 0.85 : 1;
                window.speechSynthesis.speak(speech);
              }}><Volume2 className="h-4 w-4" aria-hidden="true" /> 朗读</button>
              {urgent && <a href={answers.q9 ? "tel:110" : "tel:96110"} className="btn btn-sm btn-secondary">
                <Phone className="h-4 w-4" aria-hidden="true" /> {answers.q9 ? "报警 110" : "反诈咨询 96110"}
              </a>}
              <Link href={`/tasks/new?type=${TASK_TYPES[active]}`} className="btn btn-sm btn-secondary">
                整理更多材料 <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
            <div className="check-report-footer">
              <button className="care-text-button" disabled={saving} onClick={() => { setReported(false); showQuestion(0); }}>回看我的回答</button>
              {saved.some(entry => entry.listIndex === active) && <button className="care-text-button" disabled={saving} onClick={() => persist(true)}>
                <RotateCcw aria-hidden="true" /> 清除本类记录
              </button>}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
