import { getApiToken, getApiUrl, clearApiSession } from "./llm-mode";
import type { TaskType } from "@/types";

interface ApiUser {
  id: number;
  email: string;
  nickname: string;
  member_mode: string;
  is_active: boolean;
  created_at: string;
}

interface AuthResponse {
  access_token: string;
  user: ApiUser;
}

interface AnalysisPreview {
  provider: string;
  model: string;
  result: unknown;
}

async function request<T>(
  path: string,
  body?: unknown,
  options: { authenticated?: boolean; timeout?: number } = {},
): Promise<T> {
  const baseUrl = getApiUrl();
  const token = options.authenticated ? getApiToken() : null;
  if (options.authenticated && !token) throw new Error("请先登录自建服务。");

  const response = await fetch(`${baseUrl}${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(options.timeout ?? 10000),
    redirect: "error",
    cache: "no-store",
  });
  if (!response.ok) {
    if (response.status === 401 && token && getApiUrl() === baseUrl && getApiToken() === token) {
      clearApiSession();
    }
    const error = await response.json().catch(() => null);
    throw new Error(typeof error?.detail === "string" ? error.detail : `服务请求失败（${response.status}）`);
  }
  return response.json();
}

export function apiLogin(email: string, password: string) {
  return request<AuthResponse>("/api/v1/auth/login", { email, password });
}

export function apiRegister(email: string, nickname: string, password: string) {
  return request<AuthResponse>("/api/v1/auth/register", { email, nickname, password });
}

export function apiAnalyze(taskType: TaskType, title: string, description: string) {
  return request<AnalysisPreview>(
    "/api/v1/analysis-preview",
    { task_type: taskType, title, description },
    { authenticated: true, timeout: 35000 },
  );
}

export async function apiHealthCheck(): Promise<boolean> {
  try {
    const response = await request<{ status: string }>("/health", undefined, { timeout: 6000 });
    return response.status === "ok";
  } catch {
    return false;
  }
}
