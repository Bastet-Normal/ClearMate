"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Eye, EyeOff, Mail, Lock, AlertCircle, ArrowRight } from "lucide-react";
import { login } from "@/lib/local-store";
import { CaseBack } from "@/components/ui/case-back";
import { FormField, Input } from "@/components/ui/form";

export default function LoginPage() {
  const router = useRouter();
  const [email,    setEmail]    = useState("");
  const [password, setPassword] = useState("");
  const [showPwd,  setShowPwd]  = useState(false);
  const [error,    setError]    = useState("");
  const [loading,  setLoading]  = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await login({ email, password });
      router.push("/dashboard");
    } catch (err: any) {
      setError(err.message || "邮箱或密码不正确");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="workspace-page">
      <div className="workspace-shell account-shell">
        <CaseBack href="/settings">返回设置</CaseBack>
        <div className="workspace-flow workspace-auth">
          <header className="workspace-intro"><h1>登录账户</h1></header>
          <div className="workspace-panel workspace-section space-y-4">
            {error && (
              <div role="alert" className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 dark:bg-red-950/40 dark:border-red-800 p-3.5 animate-shake">
                <AlertCircle className="h-4 w-4 text-red-500 shrink-0 mt-0.5" />
                <p className="text-sm text-red-700 dark:text-red-400">{error}</p>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <FormField label="邮箱地址" htmlFor="email">
                <Input
                  id="email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="your@email.com"
                  leftIcon={<Mail className="h-4 w-4" />}
                />
              </FormField>

              <FormField label="密码" htmlFor="password">
                <Input
                  id="password"
                  type={showPwd ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="请输入密码"
                  leftIcon={<Lock className="h-4 w-4" />}
                  rightSlot={
                    <button
                      type="button"
                      onClick={() => setShowPwd(v => !v)}
                      aria-label={showPwd ? "隐藏密码" : "显示密码"}
                      className="auth-password-button pointer-events-auto"
                    >
                      {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  }
                />
              </FormField>

              {/* Submit */}
              <button
                type="submit"
                disabled={loading}
                className="workspace-primary w-full mt-2"
              >
                {loading ? (
                  <>
                    <span className="h-4 w-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                    登录中...
                  </>
                ) : (
                  <>
                    登录
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>

            <p className="workspace-copy auth-links">
              第一次使用？ <Link href="/register">创建账号</Link>
            </p>
          </div>

          {/* Privacy note */}
          <p className="workspace-copy">
            也可以直接从首页开始，事情会保存在当前浏览器。
          </p>
        </div>
      </div>
    </div>
  );
}
