"use client";

import { useState } from "react";
import type { AnalysisResult, CaseFacts } from "@/types";

const FIELDS = [
  { name: "merchant", label: "商家或扣款方", field: "" },
  { name: "platform", label: "平台或支付方式", field: "平台或支付方式" },
  { name: "amount", label: "涉及金额", field: "金额" },
  { name: "date", label: "交易或扣款日期", field: "时间" },
  { name: "order", label: "订单或工单号", field: "" },
  { name: "description", label: "发生的经过", field: "" },
  { name: "request", label: "希望怎么解决", field: "" },
] as const;

interface Props {
  facts: CaseFacts;
  suggestions?: AnalysisResult["extracted_facts"];
  onChange: (facts: CaseFacts) => void;
}

export function CaseFactsEditor({ facts, suggestions = [], onChange }: Props) {
  const [editing, setEditing] = useState<keyof CaseFacts>();
  const selected = FIELDS.find(field => field.name === editing);
  return (
    <section className="journal-facts">
      <h3 className="journal-section-heading">想补充哪一项？</h3>
      <div className="journal-choices" role="group" aria-label="选择要核对的信息">
        {FIELDS.map(field => <button type="button" key={field.name} aria-pressed={editing === field.name}
          onClick={() => setEditing(field.name)}>{field.label}{facts[field.name] && " ✓"}</button>)}
      </div>
      {selected && <div key={selected.name} className="space-y-2">
        <label className="block font-semibold">{selected.label}
          {selected.name === "description"
            ? <textarea className="workspace-input mt-1.5" rows={3} maxLength={3000} value={facts.description}
                onChange={event => onChange({ ...facts, description: event.target.value })} />
            : <input className="workspace-input mt-1.5" value={facts[selected.name] ?? ""} maxLength={selected.name === "request" ? 500 : 160}
                onChange={event => onChange({ ...facts, [selected.name]: event.target.value })} />}
        </label>
        {suggestions.filter(item => item.label === selected.field && item.value !== facts[selected.name]).map((item, index) => (
          <button type="button" key={index} className="care-text-button mr-3"
            onClick={() => onChange({ ...facts, [selected.name]: item.value })}>使用「{item.value}」</button>
        ))}
      </div>}
    </section>
  );
}
