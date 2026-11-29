/**客户端数据存储 — 用 localStorage 模拟后端数据库。

GitHub Pages 没有后端，所以所有数据存在浏览器本地。
数据结构与后端 API 返回格式一致，保证前端组件无感知切换。
*/

import type { CaseEvent, Task, AnalysisResult, TaskType } from "@/types";
import { changeWorkspace, GUEST_WORKSPACE, readWorkspace } from "./workspace-store";
import type { LocalProfile, StoredAnalysis, Workspace } from "./workspace-schema";
import { caseDraftId, MAX_CASE_EVIDENCE, type CaseDraft } from "./workspace-schema";
import { clearApiSession, getApiToken, getApiUrl, getLLMMode, setApiToken } from "./llm-mode";

const STORAGE_KEYS = {
  USER: "cm_user",
  TOKEN: "cm_token",
} as const;

const hasSupabase = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

async function loadSupabaseClient() {
  if (!hasSupabase) return null;
  const { supabase } = await import("./supabase");
  return supabase;
}

function getStorageItem(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function setStorageItem(key: string, value: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function removeStorageItem(key: string) {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(key);
  } catch {}
}

function getJsonItem<T>(key: string, fallback: T): T {
  const raw = getStorageItem(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function setJsonItem(key: string, value: unknown): boolean {
  try {
    return setStorageItem(key, JSON.stringify(value));
  } catch {
    return false;
  }
}

// ---- Local demo account password hashing ----

const PBKDF2_ITERATIONS = 210_000;

function legacySimpleHash(str: string): string {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    hash = ((hash << 5) - hash + ch) | 0;
  }
  return "h_" + Math.abs(hash).toString(36);
}

function bytesToBase64(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...Array.from(bytes)));
}

async function hashLocalPassword(password: string, salt?: Uint8Array): Promise<string> {
  if (!globalThis.crypto?.subtle) {
    throw new Error("当前浏览器不支持安全的本地账号存储，请启用 Supabase 登录");
  }
  const actualSalt = salt ?? globalThis.crypto.getRandomValues(new Uint8Array(16));
  const key = await globalThis.crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await globalThis.crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: actualSalt.buffer.slice(
        actualSalt.byteOffset,
        actualSalt.byteOffset + actualSalt.byteLength
      ) as ArrayBuffer,
      iterations: PBKDF2_ITERATIONS,
    },
    key,
    256
  );
  return `pbkdf2$${PBKDF2_ITERATIONS}$${bytesToBase64(actualSalt)}$${bytesToBase64(new Uint8Array(bits))}`;
}

async function verifyLocalPassword(password: string, stored: string): Promise<boolean> {
  if (stored.startsWith("h_")) return stored === legacySimpleHash(password);
  const [scheme, iterations, encodedSalt] = stored.split("$");
  if (scheme !== "pbkdf2" || Number(iterations) !== PBKDF2_ITERATIONS || !encodedSalt) return false;
  try {
    const salt = Uint8Array.from(atob(encodedSalt), (char) => char.charCodeAt(0));
    return (await hashLocalPassword(password, salt)) === stored;
  } catch {
    return false;
  }
}

/** 通知 Header 等持久组件刷新登录态（登录/注册/登出/会话恢复后触发） */
function emitAuthChange() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("cm:auth-change"));
  }
}

/**
 * 登录/会话恢复时：若本机尚未设置老人模式偏好，则采用账号上的偏好，
 * 让老人在新设备登录即自动进入老人模式。本机已显式设置则不覆盖。
 */
function adoptAccountElderPref(user: any) {
  if (typeof window === "undefined") return;
  const accPref = user?.user_metadata?.member_mode;
  if (accPref !== "elder" && accPref !== "normal") return;
  if (getStorageItem("cm_elder_mode") === null) {
    setStorageItem("cm_elder_mode", accPref);
    window.dispatchEvent(new CustomEvent("cm:elder-mode-change", { detail: { isElder: accPref === "elder" } }));
  }
}

/** 把老人模式偏好写穿到 Supabase 账号（fire-and-forget，失败不影响本地） */
export function syncElderModeToAccount(isElder: boolean) {
  if (!hasSupabase || getLLMMode() === "api" || !isLoggedIn()) return;
  void loadSupabaseClient().then((client) =>
    client?.auth.updateUser({ data: { member_mode: isElder ? "elder" : "normal" } })
  ).catch(() => {});
}

// ---- User ----

export interface LocalUser {
  id: string;
  email: string;
  nickname: string;
  member_mode: string;
  is_active: boolean;
  created_at: string;
  apiServer?: string;
}

export function getStoredUser(): LocalUser | null {
  return getJsonItem<LocalUser | null>(STORAGE_KEYS.USER, null);
}

export function setStoredUser(user: LocalUser | null) {
  if (user) setJsonItem(STORAGE_KEYS.USER, user);
  else removeStorageItem(STORAGE_KEYS.USER);
}

export function workspaceScope(): string {
  const user = isLoggedIn() ? getStoredUser() : null;
  if (!user) return GUEST_WORKSPACE;
  return user.apiServer ? `api:${encodeURIComponent(user.apiServer)}:${user.id}` : `account:${user.id}`;
}

export function getStoredProfile(): Promise<LocalProfile> {
  return readWorkspace(workspaceScope()).then((workspace) => workspace.profile);
}

export function setStoredProfile(profile: LocalProfile): Promise<void> {
  return changeWorkspace(workspaceScope(), (workspace) => { workspace.profile = profile; });
}

export function isLoggedIn(): boolean {
  const token = getStorageItem(STORAGE_KEYS.TOKEN);
  if (token && token === getStorageItem("cm_api_token") && !getApiToken()) return false;
  return !!getStoredUser() && !!token;
}

export function isApiAuthenticated(): boolean {
  return !!getApiToken();
}

export type TaskPreview = Task & { nextAction?: string };

export function getTaskPreviews(workspace: Workspace): TaskPreview[] {
  const latest = new Map(workspace.analyses.map(entry => [entry.task_id, entry.result_json]));
  return workspace.tasks.map(task => {
    const active = !task.analysis_stale && task.status !== "completed" && task.status !== "archived";
    const nextAction = active ? latest.get(task.id)?.suggested_actions.find(action => !task.completed_actions?.includes(action)) : undefined;
    return { ...task, nextAction };
  }).sort((a, b) => b.updated_at.localeCompare(a.updated_at));
}

export async function getUserTasks(): Promise<TaskPreview[]> {
  return getTaskPreviews(await readWorkspace(workspaceScope()));
}

interface CreateTaskInput {
  title: string;
  task_type: TaskType;
  description?: string;
  evidence?: Task["evidence"];
  confirmed_facts?: Task["confirmed_facts"];
  drafts?: Task["drafts"];
  completed_actions?: string[];
  guided?: boolean;
  draftRevision?: string;
  draftId?: string;
}

export function saveCaseDraft(scope: string, id: string, draft: CaseDraft | undefined, expected?: string) {
  return changeWorkspace(scope, workspace => {
    const rows = workspace.case_drafts ?? [];
    const current = rows.find(row => caseDraftId(row) === id);
    if (current?.revision !== expected) {
      throw new Error("另一个页面已更新这份草稿。您仍可将当前内容存为事项。");
    }
    if (draft && !current && rows.length >= 5000) throw new Error("草稿已满，请先整理已有草稿。");
    workspace.case_drafts = rows.filter(row => caseDraftId(row) !== id);
    if (draft) workspace.case_drafts.push(draft);
  });
}

function appendAnalysis(workspace: Workspace, task: Task, result: AnalysisResult): StoredAnalysis {
  const id = workspace.analyses.reduce((maximum, entry) => Math.max(maximum, entry.id), 0) + 1;
  const createdAt = new Date().toISOString();
  const analysis: StoredAnalysis = {
    id,
    task_id: task.id,
    provider: result._provider || "client-mock",
    model: result._model || "rules-v3",
    risk_level: result.risk_level,
    result_json: result,
    created_at: createdAt,
  };
  workspace.analyses.push(analysis);
  task.analysis_stale = false;
  task.risk_level = result.assessment === "insufficient" || result.assessment === "unconfirmed" ? null : result.risk_level;
  task.updated_at = createdAt;
  if (task.status === "draft" || task.status === "pending_info" || task.status === "failed") {
    task.status = result.assessment === "insufficient" ? "pending_info" : "waiting_confirmation";
  }
  return analysis;
}

export function createTask(data: CreateTaskInput, result?: AnalysisResult, scope = workspaceScope()): Promise<Task> {
  return changeWorkspace(scope, (workspace) => {
    const existing = data.draftRevision && workspace.tasks.find(task =>
      task.task_type === data.task_type && task.source_draft_id === data.draftId && task.source_draft_revision === data.draftRevision);
    if (data.draftId && data.draftRevision) workspace.case_drafts = workspace.case_drafts?.filter(
      row => caseDraftId(row) !== data.draftId || row.revision !== data.draftRevision);
    if (existing) return existing;
    if ((data.evidence?.length ?? 0) > MAX_CASE_EVIDENCE) throw new Error(`每件事最多保存 ${MAX_CASE_EVIDENCE} 份材料。`);
    const now = new Date().toISOString();
    const task: Task = {
      id: crypto.randomUUID(),
      source_draft_revision: data.draftRevision,
      source_draft_id: data.draftId,
      title: data.title.trim().slice(0, 255) || "新事项",
      task_type: data.task_type,
      status: "draft",
      risk_level: null,
      description: data.description ?? "",
      evidence: data.evidence,
      confirmed_facts: data.confirmed_facts,
      drafts: data.drafts,
      deadline_at: null,
      reminder_at: null,
      created_at: now,
      updated_at: now,
    };
    workspace.tasks.push(task);
    if (result) {
      appendAnalysis(workspace, task, result);
      task.completed_actions = result.suggested_actions.filter(action => data.completed_actions?.includes(action));
      if (task.completed_actions.length) task.status = "in_progress";
      else if (data.guided) task.status = "ready_to_execute";
    }
    return task;
  });
}

export async function getTaskRecord(taskId: string, scope = workspaceScope()) {
  const workspace = await readWorkspace(scope);
  const task = workspace.tasks.find((entry) => entry.id === taskId);
  if (!task) return null;
  const latest = task.analysis_stale ? null : workspace.analyses.filter((entry) => entry.task_id === taskId).at(-1) ?? null;
  return { task, latest };
}

type TaskChanges = Partial<Pick<Task,
  "status" | "title" | "description" | "reminder_at" | "confirmed_facts" | "drafts"
>>;

export function updateTask(taskId: string, changes: TaskChanges): Promise<Task | null> {
  return changeWorkspace(workspaceScope(), (workspace) => {
    const task = workspace.tasks.find((entry) => entry.id === taskId);
    if (!task) return null;
    const changedInput = changes.description !== undefined && changes.description !== task.description;
    Object.assign(task, changes, { updated_at: new Date().toISOString() });
    if (changedInput) {
      task.risk_level = null;
      task.analysis_stale = true;
      task.completed_actions = [];
    }
    return task;
  });
}

export function addTaskEvent(taskId: string, event: CaseEvent, evidence: NonNullable<Task["evidence"]> = [], scope = workspaceScope()): Promise<Task | null> {
  return changeWorkspace(scope, (workspace) => {
    const task = workspace.tasks.find((entry) => entry.id === taskId);
    if (!task) return null;
    if (task.timeline?.some(row => row.id === event.id)) return task;
    if ((task.timeline?.length ?? 0) >= 500) throw new Error("跟进记录已达到 500 条。");
    const materials = new Map((task.evidence ?? []).map(row => [row.id, row]));
    for (const item of evidence) materials.set(item.id, item);
    if (materials.size > MAX_CASE_EVIDENCE) throw new Error(`每件事最多保存 ${MAX_CASE_EVIDENCE} 份材料，请减少本次附件。`);
    if (evidence.length) task.evidence = [...materials.values()];
    task.timeline = [...(task.timeline ?? []), { ...event, evidence_ids: evidence.map(item => item.id) }];
    task.updated_at = new Date().toISOString();
    return task;
  });
}

export function setTaskActionDone(taskId: string, action: string, done: boolean): Promise<Task | null> {
  return changeWorkspace(workspaceScope(), (workspace) => {
    const task = workspace.tasks.find((entry) => entry.id === taskId);
    if (!task) return null;
    const actions = workspace.analyses.filter(entry => entry.task_id === taskId).at(-1)?.result_json.suggested_actions;
    if (task.analysis_stale || !actions?.includes(action)) throw new Error("办理建议已更新，请重新打开这件事。");
    const completed = task.completed_actions ?? [];
    if (completed.includes(action) === done) return task;
    task.completed_actions = done ? [...completed, action] : completed.filter(item => item !== action);
    if (done && ["ready_to_execute", "waiting_confirmation", "pending_info"].includes(task.status)) task.status = "in_progress";
    task.updated_at = new Date().toISOString();
    return task;
  });
}

export function deleteTask(taskId: string): Promise<void> {
  return changeWorkspace(workspaceScope(), (workspace) => {
    workspace.tasks = workspace.tasks.filter((task) => task.id !== taskId);
    workspace.analyses = workspace.analyses.filter((entry) => entry.task_id !== taskId);
  });
}

export function saveAnalysis(target: Task, result: AnalysisResult, scope = workspaceScope()): Promise<StoredAnalysis> {
  return changeWorkspace(scope, (workspace) => {
    const task = workspace.tasks.find((entry) => entry.id === target.id);
    if (!task || task.title !== target.title || task.description !== target.description) {
      throw new Error("事项已更改，请根据最新内容重新整理。");
    }
    return appendAnalysis(workspace, task, result);
  });
}

// ---- Auth ----
// Supabase 已配置 → 真实账号托管；否则回退本地模拟账号。

/** Supabase user → 本地 LocalUser 镜像 */
function mapSupabaseUser(u: any): LocalUser {
  const elder =
    typeof window !== "undefined" &&
    getStorageItem("cm_elder_mode") === "elder";
  return {
    id: String(u.id),
    email: u.email || "",
    nickname: u.user_metadata?.nickname || (u.email ? u.email.split("@")[0] : "用户"),
    member_mode: elder ? "elder" : "normal",
    is_active: true,
    created_at: u.created_at || new Date().toISOString(),
  };
}

function mapApiUser(u: {
  id: number | string;
  email: string;
  nickname: string;
  member_mode?: string;
  is_active?: boolean;
  created_at: string;
}): LocalUser {
  return {
    id: String(u.id),
    apiServer: getApiUrl(),
    email: u.email,
    nickname: u.nickname,
    member_mode: u.member_mode || "normal",
    is_active: u.is_active ?? true,
    created_at: u.created_at,
  };
}

/** Supabase 鉴权错误信息翻成中文 */
function translateSupabaseError(msg: string): string {
  const m = msg.toLowerCase();
  if (m.includes("user already registered")) return "该邮箱已注册";
  if (m.includes("invalid login credentials") || m.includes("invalid credentials"))
    return "邮箱或密码错误";
  if (m.includes("email not confirmed")) return "邮箱尚未确认，请先到邮箱点击确认链接";
  if (m.includes("password") && m.includes("weak")) return "密码太弱（至少 6 位）";
  if (m.includes("rate limit")) return "操作过于频繁，请稍后再试";
  return msg;
}

/**
 * 订阅 Supabase 鉴权状态，把当前用户镜像到 cm_user / cm_token，
 * 供各页面同步读取（isLoggedIn / getStoredUser）。AuthProvider 挂载时调用一次。
 */
export function initAuthMirror(): (() => void) | undefined {
  if (!hasSupabase) return undefined;
  let active = true;
  let unsubscribe: (() => void) | undefined;
  void loadSupabaseClient().then((client) => {
    if (!active || !client) return;
    const { data } = client.auth.onAuthStateChange((_event, session) => {
      if (!active || getLLMMode() === "api") return;
      if (session?.user) {
        adoptAccountElderPref(session.user);
        setStoredUser(mapSupabaseUser(session.user));
        setStorageItem(STORAGE_KEYS.TOKEN, session.access_token);
      } else {
        setStoredUser(null);
        removeStorageItem(STORAGE_KEYS.TOKEN);
      }
      emitAuthChange();
    });
    unsubscribe = () => data.subscription.unsubscribe();
  }).catch(() => {});
  return () => { active = false; unsubscribe?.(); };
}

export async function register(data: {
  email: string;
  nickname: string;
  password: string;
}): Promise<{ token: string; user: LocalUser }> {
  if (getLLMMode() === "api") {
    const { apiRegister } = await import("./api-client");
    const address = getApiUrl();
    const res = await apiRegister(data.email.trim().toLowerCase(), data.nickname.trim(), data.password);
    if (getApiUrl() !== address) throw new Error("服务地址已切换，请重新提交。");
    const user = mapApiUser(res.user);
    setStoredUser(user);
    setApiToken(res.access_token);
    setStorageItem(STORAGE_KEYS.TOKEN, res.access_token);
    emitAuthChange();
    return { token: res.access_token, user };
  }

  // ── Supabase 真实账号 ──
  const supabase = await loadSupabaseClient();
  if (supabase) {
    const { data: res, error } = await supabase.auth.signUp({
      email: data.email,
      password: data.password,
      options: { data: { nickname: data.nickname } },
    });
    if (error) throw new Error(translateSupabaseError(error.message));
    // 未返回 session → 多半是开启了「邮箱确认」
    if (!res.session) {
      throw new Error("注册成功，请到邮箱点击确认链接完成激活后再登录");
    }
    const user = mapSupabaseUser(res.user);
    setStoredUser(user);
    setStorageItem(STORAGE_KEYS.TOKEN, res.session.access_token);
    emitAuthChange();
    return { token: res.session.access_token, user };
  }

  // ── 本地兜底 ──
  const users = getStoredUsers();
  const email = data.email.trim().toLowerCase();
  if (users.find((u) => u.email.toLowerCase() === email)) {
    throw new Error("该邮箱已注册");
  }
  const numericId =
    users.length > 0 ? Math.max(...users.map((u) => Number(u.id) || 0)) + 1 : 1;
  const user: LocalUser = {
    id: String(numericId),
    email,
    nickname: data.nickname.trim(),
    member_mode: "normal",
    is_active: true,
    created_at: new Date().toISOString(),
  };
  const userWithPw = { ...user, password: await hashLocalPassword(data.password) };
  users.push(userWithPw);
  saveStoredUsers(users);
  const token = `local-token-${user.id}-${Date.now()}`;
  setStorageItem(STORAGE_KEYS.TOKEN, token);
  setStoredUser(user);
  emitAuthChange();
  return { token, user };
}

export async function login(data: {
  email: string;
  password: string;
}): Promise<{ token: string; user: LocalUser }> {
  if (getLLMMode() === "api") {
    const { apiLogin } = await import("./api-client");
    const address = getApiUrl();
    const res = await apiLogin(data.email.trim().toLowerCase(), data.password);
    if (getApiUrl() !== address) throw new Error("服务地址已切换，请重新登录。");
    const user = mapApiUser(res.user);
    setStoredUser(user);
    setApiToken(res.access_token);
    setStorageItem(STORAGE_KEYS.TOKEN, res.access_token);
    emitAuthChange();
    return { token: res.access_token, user };
  }

  const supabase = await loadSupabaseClient();
  if (supabase) {
    const { data: res, error } = await supabase.auth.signInWithPassword({
      email: data.email,
      password: data.password,
    });
    if (error) throw new Error(translateSupabaseError(error.message));
    const user = mapSupabaseUser(res.user);
    setStoredUser(user);
    setStorageItem(STORAGE_KEYS.TOKEN, res.session.access_token);
    emitAuthChange();
    return { token: res.session.access_token, user };
  }

  // 本地兜底
  const users = getStoredUsers();
  const found = users.find((u) => u.email.toLowerCase() === data.email.trim().toLowerCase());
  if (!found || !(await verifyLocalPassword(data.password, found.password))) {
    throw new Error("邮箱或密码错误");
  }
  if (!found.is_active) throw new Error("账号已被禁用");
  if (found.password.startsWith("h_")) {
    found.password = await hashLocalPassword(data.password);
    saveStoredUsers(users);
  }
  const user: LocalUser = {
    id: found.id,
    email: found.email,
    nickname: found.nickname,
    member_mode: found.member_mode,
    is_active: found.is_active,
    created_at: found.created_at,
  };
  const token = `local-token-${user.id}-${Date.now()}`;
  setStorageItem(STORAGE_KEYS.TOKEN, token);
  setStoredUser(user);
  emitAuthChange();
  return { token, user };
}

export async function logout() {
  try {
    const supabase = await loadSupabaseClient();
    if (supabase) await supabase.auth.signOut({ scope: "local" });
  } catch {}
  setStoredUser(null);
  clearApiSession();
  removeStorageItem(STORAGE_KEYS.TOKEN);
  emitAuthChange();
}

// Internal: 本地兜底用用户表（含密码哈希）
interface StoredUserWithPw extends LocalUser {
  password: string;
}

function getStoredUsers(): StoredUserWithPw[] {
  return getJsonItem<StoredUserWithPw[]>("cm_users_with_pw", []);
}

function saveStoredUsers(users: StoredUserWithPw[]) {
  setJsonItem("cm_users_with_pw", users);
}

// ---- Stats (Dashboard 用) ----

export function getStats(workspace: Workspace) {
  const tasks = workspace.tasks;
  const active = tasks.filter((task) => task.status !== "completed" && task.status !== "archived");
  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  return {
    totalTasks: tasks.length,
    highRiskTasks: active.filter((task) => task.risk_level === "high" || task.risk_level === "critical").length,
    pendingTasks: active.length,
    completedTasks: tasks.filter((task) => task.status === "completed").length,
    totalAnalyses: workspace.analyses.length,
    recentTasks: tasks.filter((task) => Date.parse(task.created_at) >= weekAgo).length,
    nickname: getStoredUser()?.nickname || "本机工作区",
  };
}
