"use client";

import { useEffect, useRef, useState } from "react";
import { useTheme } from "@/lib/use-theme";
import Link from "next/link";
import { CaseBack } from "@/components/ui/case-back";
import { ChevronRight, Download, Moon, Upload, UserRound } from "lucide-react";
import { useConfirm } from "@/components/ui/confirm";
import { useToast } from "@/components/ui/toast";
import { getStoredProfile, getStoredUser, isApiAuthenticated, isLoggedIn, logout, setStoredProfile, workspaceScope } from "@/lib/local-store";
import { getApiUrl, getGeminiApiKey, getLLMMode, setApiUrl, setGeminiApiKey, setLLMMode, type LLMMode } from "@/lib/llm-mode";
import { getOAuthStatus, isOAuthConfigured, loginWithGoogle, logoutGoogle } from "@/lib/gemini-oauth";
import { checkApiAvailable } from "@/lib/unified-analyze";
import { clearClearMateData, downloadBackup, importClearMateData, MAX_BACKUP_BYTES, parseBackup } from "@/lib/workspace-backup";
import type { Workspace } from "@/lib/workspace-schema";

const ENGINES: { mode: LLMMode; label: string; description: string }[] = [
  { mode: "local", label: "设备端整理", description: "使用内置规则，标题和材料留在本机。" },
  { mode: "gemini-key", label: "Gemini API Key", description: "手动配置的实验功能，整理前会逐次确认发送内容。" },
  { mode: "gemini-oauth", label: "Gemini Google 授权", description: "Google 授权实验功能，需要部署端配置。" },
  { mode: "api", label: "自建 FastAPI", description: "通过自己配置的服务提供模型补充，需要该服务的账号。" },
];

export default function SettingsPage() {
  const { resolvedTheme, toggleTheme } = useTheme();
  const [signedIn, setSignedIn] = useState(false);
  const confirm = useConfirm();
  const { toast } = useToast();
  const [profile, setProfile] = useState({ real_name: "", phone: "" });
  const [nickname, setNickname] = useState("");
  const [mode, setMode] = useState<LLMMode>("local");
  const [apiUrl, setApiUrlInput] = useState("");
  const [keyInput, setKeyInput] = useState("");
  const [oauthEmail, setOauthEmail] = useState<string>();
  const [oauthActive, setOauthActive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<{ data: Workspace; name: string; scope: string }>();
  const backupInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let version = 0;
    const load = () => {
      const request = ++version;
      setSignedIn(isLoggedIn());
      setNickname(getStoredUser()?.nickname ?? "");
      setMode(getLLMMode());
      setApiUrlInput(getApiUrl());
      setKeyInput(getGeminiApiKey());
      setPreview(undefined);
      getStoredProfile().then((data) => { if (request === version) setProfile(data); }).catch(() => {});
    };
    load();
    const oauth = getOAuthStatus();
    setOauthEmail(oauth.email);
    setOauthActive(oauth.active);
    window.addEventListener("cm:auth-change", load);
    return () => { version += 1; window.removeEventListener("cm:auth-change", load); };
  }, []);

  async function exportBackup() {
    setBusy(true);
    try {
      await downloadBackup();
      toast.success("已准备备份文件");
    } catch (error) {
      toast.error("无法导出工作区", error instanceof Error ? error.message : undefined);
    } finally {
      setBusy(false);
    }
  }

  async function inspectBackup(file: File) {
    setPreview(undefined);
    if (file.size > MAX_BACKUP_BYTES) { toast.error("备份文件超过 128 MB"); return; }
    const scope = workspaceScope();
    setBusy(true);
    try {
      const data = parseBackup(JSON.parse(await file.text()), scope);
      if (scope !== workspaceScope()) throw new Error("工作区已切换，请重新选择备份。");
      setPreview({ data, name: file.name, scope });
    } catch (error) {
      toast.error("无法打开备份", error instanceof Error ? error.message : "请检查文件格式。");
    } finally {
      setBusy(false);
    }
  }

  async function applyBackup(replace: boolean) {
    if (!preview) return;
    if (replace && !await confirm({
      title: "替换当前工作区？", message: "现有事项和资料将由备份内容替换。建议先下载当前备份。",
      confirmText: "替换工作区", danger: true,
    })) return;
    if (preview.scope !== workspaceScope()) { setPreview(undefined); return; }
    setBusy(true);
    try {
      const count = await importClearMateData(preview.data, replace, preview.scope);
      setProfile(await getStoredProfile().catch(() => profile));
      setPreview(undefined);
      toast.success("备份已恢复", `已导入 ${count} 件事项。`);
    } catch (error) {
      toast.error("恢复未完成", error instanceof Error ? error.message : "现有记录已保留。");
    } finally {
      setBusy(false);
    }
  }

  async function clearWorkspace() {
    const scope = workspaceScope();
    if (!await confirm({
      title: "清空设备工作区？", message: "会删除当前工作区的事项、分析、证据和模板预填资料。",
      confirmText: "确认清空", danger: true,
    }) || scope !== workspaceScope()) return;
    setBusy(true);
    try {
      await clearClearMateData();
      setProfile({ real_name: "", phone: "" });
      setPreview(undefined);
      toast.success("已清空当前工作区");
    } catch {
      toast.error("清空未完成");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="workspace-page">
      <div className="workspace-shell account-shell workspace-flow">
        <div>
          <CaseBack href="/">返回首页</CaseBack>
          <header className="workspace-intro"><div><h1>设置与账户</h1></div></header>
        </div>
        <div className="preferences">
          <section className="preference-group" aria-labelledby="display-heading">
            <h2 id="display-heading" className="workspace-section-title">显示与账户</h2>
            <div className="preference-body">
              <div className="settings-display-actions">
                <button type="button" role="switch" aria-checked={resolvedTheme === "dark"} onClick={toggleTheme}>
                  <Moon aria-hidden="true" /> 深色模式 <span className="settings-switch" aria-hidden="true" />
                </button>
                {signedIn
                  ? <button type="button" onClick={async () => {
                    await logout(); setSignedIn(isLoggedIn());
                  }}><UserRound aria-hidden="true" /> 退出账户 <ChevronRight aria-hidden="true" /></button>
                  : <Link href="/login"><UserRound aria-hidden="true" /> 登录账户 <ChevronRight aria-hidden="true" /></Link>}
              </div>
            </div>
          </section>
          <section className="preference-group" aria-labelledby="privacy-heading">
            <h2 id="privacy-heading" className="workspace-section-title">我的资料</h2>
            <div className="preference-body">
              <p className="workspace-copy">{nickname ? `当前账户工作区 · ${nickname}` : "当前使用此设备的访客工作区。"} 事项和资料保存在当前浏览器。</p>
              <p className="workspace-copy">姓名和电话可按需填入沟通材料，且不会加入模型请求。请仅在自己信任的设备上保存此类资料。</p>
              <form className="grid gap-3 sm:grid-cols-2" onSubmit={async (event) => {
                event.preventDefault();
                try {
                  await setStoredProfile({ real_name: profile.real_name.trim(), phone: profile.phone.trim() });
                  toast.success("本机资料已保存");
                } catch { toast.error("资料未保存"); }
              }}>
                <label className="font-semibold">姓名
                  <input className="workspace-input mt-1.5" autoComplete="name" maxLength={100} value={profile.real_name}
                    onChange={(event) => setProfile({ ...profile, real_name: event.target.value })} />
                </label>
                <label className="font-semibold">联系电话
                  <input type="tel" className="workspace-input mt-1.5" autoComplete="tel" maxLength={60} value={profile.phone}
                    onChange={(event) => setProfile({ ...profile, phone: event.target.value })} />
                </label>
                <div className="sm:col-span-2"><button type="submit" className="workspace-primary">保存资料</button></div>
              </form>
            </div>
          </section>

          <section className="preference-group" aria-labelledby="backup-heading">
            <h2 id="backup-heading" className="workspace-section-title">备份与恢复</h2>
            <div className="preference-body">
              <p className="workspace-copy">备份只包含当前工作区的内容。它可能含有私密材料，请妥善保存。</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={exportBackup} disabled={busy} className="btn btn-md btn-secondary"><Download className="h-4 w-4" /> 下载备份文件</button>
                <button type="button" onClick={() => backupInput.current?.click()} disabled={busy} className="btn btn-md btn-secondary"><Upload className="h-4 w-4" /> 选择备份</button>
                <input ref={backupInput} tabIndex={-1} aria-label="选择 ClearMate 备份文件" type="file" className="sr-only" accept=".json,application/json"
                  onChange={(event) => {
                    const file = event.currentTarget.files?.[0];
                    event.currentTarget.value = "";
                    if (file) void inspectBackup(file);
                  }} />
              </div>
              {preview && (
                <div className="space-y-3 rounded-xl border border-border p-4" role="status">
                  <strong className="break-all">{preview.name}</strong>
                  <p className="workspace-copy">备份含 {preview.data.tasks.length} 件事项、{preview.data.analyses.length} 次整理记录{preview.data.case_drafts?.length ? `、${preview.data.case_drafts.length} 份草稿` : ""}。</p>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" disabled={busy} onClick={() => applyBackup(false)} className="workspace-primary">合并到当前工作区</button>
                    <button type="button" disabled={busy} onClick={() => applyBackup(true)} className="btn btn-md btn-secondary">替换现有记录</button>
                    <button type="button" disabled={busy} onClick={() => setPreview(undefined)} className="btn btn-md btn-ghost">取消</button>
                  </div>
                </div>
              )}
              <button type="button" disabled={busy} onClick={clearWorkspace} className="settings-clear text-red-700 dark:text-red-300">清空当前工作区</button>
            </div>
          </section>

          <section className="preference-group" aria-labelledby="engine-heading">
            <h2 id="engine-heading" className="workspace-section-title">整理方式</h2>
            <div className="preference-body">
              <p className="workspace-copy">当前使用 {ENGINES.find((entry) => entry.mode === mode)?.label}。</p>
              <details className="rounded-xl border border-border p-4" open={mode !== "local" || undefined}>
                <summary className="cursor-pointer font-semibold">引擎选择与实验功能</summary>
                <fieldset className="mt-4 space-y-2">
                  <legend className="sr-only">整理方式</legend>
                  {ENGINES.map((entry) => (
                    <label key={entry.mode} className="flex items-start gap-3 rounded-lg border border-border p-3 text-sm">
                      <input type="radio" name="engine" value={entry.mode} checked={mode === entry.mode} className="mt-1"
                        onChange={() => { setLLMMode(entry.mode); setMode(entry.mode); }} />
                      <span><strong className="block">{entry.label}</strong><span className="mt-1 block text-fg-muted">{entry.description}</span></span>
                    </label>
                  ))}
                </fieldset>
                {mode === "gemini-key" && <form className="mt-4 space-y-3" onSubmit={(event) => {
                  event.preventDefault(); setGeminiApiKey(keyInput.trim()); toast.success(keyInput.trim() ? "已保存本机 API Key" : "已清除 API Key");
                }}>
                  <label className="block text-sm font-semibold">Gemini API Key <input type="password" autoComplete="off" value={keyInput}
                    onChange={(event) => setKeyInput(event.target.value)} className="workspace-input mt-1.5" /></label>
                  <button type="submit" className="btn btn-sm btn-secondary">保存 Key</button>
                </form>}
                {mode === "gemini-oauth" && <div className="mt-4 space-y-2 text-sm">
                  {!isOAuthConfigured() ? <p>当前站点尚未设置 Google 授权。</p>
                    : oauthActive ? <><p>已连接 {oauthEmail || "Google 账号"}</p><button type="button" className="btn btn-sm btn-secondary" onClick={() => {
                      logoutGoogle(); setOauthActive(false); setOauthEmail(undefined);
                    }}>断开授权</button></>
                      : <button type="button" disabled={busy} className="btn btn-sm btn-secondary" onClick={async () => {
                        setBusy(true);
                        try { await loginWithGoogle(); const status = getOAuthStatus(); setOauthActive(status.active); setOauthEmail(status.email); }
                        catch { toast.error("Google 授权未完成"); }
                        finally { setBusy(false); }
                      }}>连接 Google</button>}
                </div>}
                {mode === "api" && <form className="mt-4 space-y-3" onSubmit={async (event) => {
                  event.preventDefault();
                  setBusy(true);
                  try {
                    setApiUrl(apiUrl);
                    setApiUrlInput(getApiUrl());
                    if (await checkApiAvailable()) toast.success("自建服务可以访问");
                    else toast.error("自建服务暂时无法访问");
                  } catch (error) { toast.error("地址无法保存", error instanceof Error ? error.message : undefined); }
                  finally { setBusy(false); }
                }}>
                  <label className="block text-sm font-semibold">自建服务地址 <input value={apiUrl}
                    onChange={(event) => setApiUrlInput(event.target.value)} className="workspace-input mt-1.5" /></label>
                  <div className="flex flex-wrap items-center gap-3">
                    <button type="submit" className="btn btn-sm btn-secondary" disabled={busy}>保存并测试地址</button>
                    {!isApiAuthenticated() && <Link href="/login" className="care-text-button">登录自建服务</Link>}
                  </div>
                </form>}
              </details>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
