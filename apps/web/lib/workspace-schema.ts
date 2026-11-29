import type { AnalysisResult, CaseEvidence, CaseFacts, ImageAttachment, Task, TaskType } from "@/types";

export interface StoredAnalysis {
  id: number;
  task_id: string;
  provider: string;
  model: string;
  risk_level: string;
  result_json: AnalysisResult;
  created_at: string;
}

export interface LocalProfile {
  real_name: string;
  phone: string;
}

export interface StoredChecklist {
  listIndex: number;
  answers: Record<string, boolean>;
  timestamp: string;
}

export interface Workspace {
  tasks: Task[];
  analyses: StoredAnalysis[];
  profile: LocalProfile;
  self_checks?: StoredChecklist[];
  case_drafts?: CaseDraft[];
}

export interface CaseDraft {
  id?: string;
  type: TaskType;
  revision: string;
  updated_at?: string;
  input: string;
  images: ImageAttachment[];
  documents: CaseEvidence[];
  review?: {
    heading: string;
    guided: boolean;
    result: AnalysisResult;
    title: string;
    facts: CaseFacts;
    completed: string[];
    scripts: Record<string, string>;
  };
}

// Old drafts have only a revision. Keep links to those originals stable on their first edit.
export function caseDraftId(draft: Pick<CaseDraft, "id" | "type" | "revision">) {
  return draft.id ?? `legacy-${draft.type}-${draft.revision}`;
}

export const MAX_CASE_EVIDENCE = 12;

const risks = ["low", "medium", "high", "critical"];
const types = ["scam_check", "refund_request", "complaint", "subscription_cancel", "document_review", "bill_check", "shopping_risk", "general_life_issue"];
const statuses = ["draft", "pending_info", "analyzing", "waiting_confirmation", "ready_to_execute", "in_progress", "waiting_response", "completed", "failed", "archived"];

export function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown, limit = 50000): value is string {
  return typeof value === "string" && value.length <= limit;
}

function stringList(value: unknown) {
  return Array.isArray(value) && value.length <= 250 && value.every((item) => text(item));
}

function entries(value: unknown, test: (row: Record<string, unknown>) => boolean, limit = 250) {
  return Array.isArray(value) && value.length <= limit && value.every((row) => record(row) && test(row));
}

function optional(value: unknown, test: (item: unknown) => boolean) {
  return value === undefined || test(value);
}

function isDate(value: unknown) {
  return typeof value === "string" && value.length <= 40 && Number.isFinite(Date.parse(value));
}

function link(value: unknown) {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

const mandatoryArrays = [
  "risk_points", "key_facts", "assumptions", "suggested_actions",
  "questions_to_verify", "evidence_checklist", "counter_scripts",
];

function isResult(value: unknown): value is AnalysisResult {
  if (!record(value) || !text(value.summary) || !risks.includes(String(value.risk_level)) ||
      !text(value.disclaimer) || !mandatoryArrays.every((key) => stringList(value[key]))) return false;
  return entries(value.templates, (row) => text(row.title, 250) && text(row.content)) &&
    entries(value.help_channels, (row) => text(row.name, 250) && text(row.contact, 500) &&
      text(row.desc) && optional(row.url, link)) &&
    entries(value.similar_cases, (row) => text(row.title, 250) && text(row.pattern) &&
      text(row.advice) && optional(row.steps, stringList)) &&
    optional(value.scam_steps, (rows) => entries(rows, (row) => text(row.step) && text(row.explanation))) &&
    optional(value.assessment, (item) => ["insufficient", "signals", "unconfirmed"].includes(String(item))) &&
    optional(value.evidence, (rows) => entries(rows, (row) => text(row.quote) && text(row.reason))) &&
    optional(value.extracted_facts, (rows) => entries(rows, (row) => text(row.label) && text(row.value) && text(row.quote))) &&
    optional(value.references, (rows) => entries(rows, (row) => text(row.title) && link(row.url) &&
      isDate(row.effectiveDate) && text(row.note))) &&
    optional(value.model_notes, stringList) && optional(value.image_findings, stringList) &&
    ["_provider", "_model", "_error"].every((key) => optional(value[key], (item) => text(item, 500)));
}

function imagePreview(value: unknown) {
  return text(value, 6_000_000) && /^data:image\/(?:jpeg|png|webp|gif);base64,[a-z0-9+/=]+$/i.test(value);
}

function isEvidence(value: Record<string, unknown>): value is Record<string, unknown> & CaseEvidence {
  return text(value.id, 100) && text(value.name, 255) && text(value.text) &&
    (value.type === "image" || value.type === "document") && optional(value.preview, imagePreview) &&
    optional(value.original, (data) => text(data, 7_000_000) &&
      /^data:(?:application\/pdf|text\/plain);base64,[a-z0-9+/=]+$/i.test(data));
}

export const EMPTY_FACTS: CaseFacts = {
  merchant: "", amount: "", date: "", order: "", request: "", description: "",
};

function isFacts(value: unknown) {
  return record(value) && Object.keys(EMPTY_FACTS).every((key) => text(value[key])) && optional(value.platform, (item) => text(item, 160));
}

function isScripts(value: unknown) {
  return record(value) && Object.keys(value).length <= 250 &&
    Object.entries(value).every(([key, draft]) => key.length <= 250 && text(draft));
}

function isImage(row: Record<string, unknown>) {
  return text(row.id, 100) && text(row.fileName, 255) && imagePreview(row.base64) &&
    text(row.ocrText) && text(row.mimeType, 100) && typeof row.sizeKb === "number" &&
    ["idle", "loading", "done", "error"].includes(String(row.ocrStatus));
}

function isCaseDraft(row: Record<string, unknown>) {
  return optional(row.id, id => typeof id === "string" && id.length > 0 && id.length <= 160) &&
    types.includes(String(row.type)) && text(row.revision, 100) && optional(row.updated_at, isDate) && text(row.input, 12000) &&
    entries(row.images, isImage, 4) && entries(row.documents, isEvidence, MAX_CASE_EVIDENCE) &&
    optional(row.review, item => record(item) && text(item.heading, 255) && typeof item.guided === "boolean" &&
      isResult(item.result) && text(item.title, 255) && isFacts(item.facts) && stringList(item.completed) && isScripts(item.scripts));
}

export function isTask(value: unknown): value is Task {
  return record(value) && text(value.id, 100) && value.id.length > 0 && text(value.title, 255) &&
    optional(value.source_draft_revision, item => text(item, 100)) &&
    optional(value.source_draft_id, item => text(item, 160)) &&
    types.includes(String(value.task_type)) && statuses.includes(String(value.status)) &&
    (value.risk_level === null || risks.includes(String(value.risk_level))) && text(value.description) &&
    (value.deadline_at === null || isDate(value.deadline_at)) &&
    (value.reminder_at === null || isDate(value.reminder_at)) &&
    isDate(value.created_at) && isDate(value.updated_at) &&
    optional(value.evidence, (items) => entries(items, isEvidence, MAX_CASE_EVIDENCE)) &&
    optional(value.confirmed_facts, isFacts) && optional(value.completed_actions, stringList) &&
    optional(value.analysis_stale, (item) => typeof item === "boolean") &&
    optional(value.drafts, isScripts) &&
    optional(value.timeline, (items) => entries(items, (row) => text(row.id, 100) && isDate(row.date) && text(row.note, 3000) &&
      optional(row.evidence_ids, stringList), 500)) &&
    optional(value.images, (items) => entries(items, isImage, 12)) &&
    optional(value.analysis_result, isResult);
}

export function isAnalysis(value: unknown): value is StoredAnalysis {
  return record(value) && Number.isSafeInteger(value.id) && text(value.task_id, 100) &&
    text(value.provider, 100) && text(value.model, 100) && risks.includes(String(value.risk_level)) &&
    isDate(value.created_at) && isResult(value.result_json);
}

export function isProfile(value: unknown): value is LocalProfile {
  return record(value) && text(value.real_name, 200) && text(value.phone, 60);
}

export function isChecklist(value: unknown): value is StoredChecklist {
  return record(value) && typeof value.listIndex === "number" && [0, 1, 2].includes(value.listIndex) &&
    isDate(value.timestamp) && record(value.answers) && Object.keys(value.answers).length <= 15 &&
    Object.entries(value.answers).every(([key, checked]) => /^[qcd]\d+$/.test(key) && typeof checked === "boolean");
}

export function isWorkspace(value: unknown): value is Workspace {
  if (!record(value) || !Array.isArray(value.tasks) || !Array.isArray(value.analyses) ||
      value.tasks.length > 5000 || value.analyses.length > 20000 ||
      !value.tasks.every(isTask) || !value.analyses.every(isAnalysis) || !isProfile(value.profile) ||
      !optional(value.case_drafts, rows => entries(rows, isCaseDraft, 5000) &&
        Array.isArray(rows) && new Set(rows.map(caseDraftId)).size === rows.length) ||
      !optional(value.self_checks, (items) => Array.isArray(items) && items.length <= 3 && items.every(isChecklist))) return false;
  const ids = new Set(value.tasks.map((task) => task.id));
  return ids.size === value.tasks.length && new Set(value.analyses.map((entry) => entry.id)).size === value.analyses.length &&
    value.analyses.every((entry) => ids.has(entry.task_id));
}
