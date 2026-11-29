import { analyzeTask } from "./mock-analysis";
import type { AnalysisResult, TaskType } from "@/types";
import { getApiToken, getApiUrl, getGeminiApiKey, getLLMMode } from "./llm-mode";
import { callGemini, GEMINI_MODEL } from "./llm/gemini";
import { getValidAccessToken, GOOGLE_CLOUD_PROJECT_ID } from "./gemini-oauth";

export interface OutgoingAnalysis {
  mode: "api" | "gemini-key" | "gemini-oauth";
  destination: string;
  title: string;
  description: string;
}

export function redactPrivateDetails(text: string): string {
  return text
    .replace(/https?:\/\/[^\s，。；<>()]+/gi, "[链接已隐藏]")
    .replace(/[\w.%+-]+@[\w.-]+\.[A-Za-z]{2,}/g, "[邮箱已隐藏]")
    .replace(/(?:验证码|校验码|动态码)(?:为|是|[：:]|\s){0,3}\d{4,8}/g, "验证码 [已隐藏]")
    .replace(/\b\d{17}[0-9Xx]\b|\b\d{13,19}\b/g, "[号码已隐藏]")
    .replace(/(?:\+?86[-\s]?)?1[3-9]\d{9}(?!\d)/g, "[手机号已隐藏]")
    .replace(/((?:姓名|收件人|联系人|详细地址|通讯地址|收货地址)[：:]\s*)[^，。；;\r\n]+/g, "$1[已隐藏]");
}

export function getOutgoingAnalysis(title: string, description: string): OutgoingAnalysis | null {
  const mode = getLLMMode();
  if (mode === "local") return null;
  return {
    mode,
    destination: mode === "api" ? getApiUrl() : "Google Gemini",
    title: redactPrivateDetails(title).slice(0, 255),
    description: redactPrivateDetails(description).slice(0, 18000),
  };
}

function readModelNotes(raw: unknown): string[] {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) throw new Error("模型返回格式有误。");
  const { summary, questions_to_verify } = raw as Record<string, unknown>;
  if (typeof summary !== "string" || !summary.trim() ||
    (questions_to_verify !== undefined &&
     (!Array.isArray(questions_to_verify) || questions_to_verify.some((item) => typeof item !== "string")))) {
    throw new Error("模型返回格式有误。");
  }
  return [summary, ...((questions_to_verify ?? []) as string[])]
    .map((item) => item.trim().slice(0, 500))
    .filter(Boolean)
    .slice(0, 6);
}

export async function checkApiAvailable(): Promise<boolean> {
  const { apiHealthCheck } = await import("./api-client");
  return apiHealthCheck();
}

export async function unifiedAnalyze(
  taskType: TaskType,
  title: string,
  description: string,
  outgoing?: OutgoingAnalysis,
): Promise<AnalysisResult> {
  const result = analyzeTask(taskType, title, description);
  result._provider = "client-mock";
  result._model = "rules-v3";

  if (!outgoing || outgoing.mode !== getLLMMode()) return result;
  try {
    if (outgoing.mode === "api") {
      if (outgoing.destination !== getApiUrl() || !getApiToken()) {
        throw new Error("请重新登录已选择的自建服务。");
      }
      const { apiAnalyze } = await import("./api-client");
      const analysis = await apiAnalyze(taskType, outgoing.title, outgoing.description);
      if (analysis.provider === "mock") {
        result._error = "自建服务当前运行模拟模型，已显示设备端整理结果。";
        return result;
      }
      result.model_notes = readModelNotes(analysis.result);
      result._provider = "api";
      result._model = typeof analysis.model === "string" ? analysis.model.slice(0, 100) : undefined;
      return result;
    }

    const apiKey = outgoing.mode === "gemini-key" ? getGeminiApiKey() : "";
    const accessToken = outgoing.mode === "gemini-oauth" ? await getValidAccessToken() : null;
    if (!apiKey && !accessToken) throw new Error("请检查设置里的 Gemini 授权。");
    const raw = await callGemini(
      taskType,
      outgoing.title,
      outgoing.description,
      accessToken ? { accessToken, quotaProjectId: GOOGLE_CLOUD_PROJECT_ID || undefined } : { apiKey },
    );
    result.model_notes = readModelNotes(raw);
    result._provider = outgoing.mode;
    result._model = GEMINI_MODEL;
  } catch {
    result._error = "云端辅助暂不可用，本次显示设备端整理结果。";
  }
  return result;
}
