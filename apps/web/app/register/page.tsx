"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Eye, EyeOff, Mail, Lock, User, AlertCircle, ArrowRight } from "lucide-react";
import { register } from "@/lib/local-store";
import { CaseBack } from "@/components/ui/case-back";
import { FormField, Input } from "@/components/ui/form";
import { cn } from "@/lib/utils";

function PasswordStrength({ password }: { password: string }) {
  const checks = [
    { label: "6位以上",    pass: password.length >= 6 },
    { label: "含数字",     pass: /\d/.test(password) },
    { label: "含字母",     pass: /[a-zA-Z]/.test(password) },
    { label: "含特殊字符", pass: /[^a-zA-Z0-9]/.test(password) },
  ];
  const score = checks.filter(c => c.pass).length;
  const colors = ["bg-red-400", "bg-orange-400", "bg-amber-400", "bg-emerald-500"];
  const labels = ["弱", "一般", "中等", "强"];

  if (!password) return null;

  return (
    <div className="space-y-2 animate-fade-in">
      <div className="flex gap-1">
        {[0,1,2,3].map(i => (
          <div
            key={i}
            className={cn(
              "h-1.5 flex-1 rounded-full transition-all duration-300",
              i < score ? colors[score - 1] : "bg-surface-3"
            )}
          />
        ))}
      </div>
      <div className="flex items-center justify-between">
        <div className="flex flex-wrap gap-x-3 gap-y-0.5">
          {checks.map(({ label, pass }) => (
            <span key={label} className={cn(
              "text-xs transition-colors",
              pass ? "text-emerald-600 dark:text-emerald-400 font-medium" : "text-fg-faint"
            )}>
              {pass ? "✓" : "○"} {label}
            </span>
          ))}
        </div>
        {score > 0 && (
          <span className={cn("text-xs font-bold shrink-0 ml-2", colors[score - 1].replace("bg-", "text-"))}>
            {labels[score - 1]}
          </span>
        )}
      </div>
    </div>
  );
}

export default function RegisterPage() {
  const router = useRouter();
  const [form,    setForm]    = useState({ email: "", nickname: "", password: "" });
  const [showPwd, setShowPwd] = useState(false);
  const [error,   setError]   = useState("");
  const [loading, setLoading] = useState(false);

  function updateField(key: string, value: string) {
    setForm(prev => ({ ...prev, [key]: value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (form.password.length < 6) { setError("密码长度至少 6 位"); return; }
    setLoading(true);
    try {
      await register(form);
      router.push("/dashboard");
    } catch (err: any) {
      setError(err.message || "注册失败，请重试");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="workspace-page">
      <div className="workspace-shell account-shell">
        <CaseBack href="/login">返回登录</CaseBack>
        <div className="workspace-flow workspace-auth">
          <header className="workspace-intro"><h1>创建账号</h1></header>
          <div className="workspace-panel workspace-section space-y-4">
            {error && (
              <div role="alert" className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 dark:bg-red-950/40 dark:border-red-800 p-3.5 animate-shake">
                <AlertCircle className="h-4 w-4 text-red-500 shrink-0 mt-0.5" />
                <p className="text-sm text-red-700 dark:text-red-400">{error}</p>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <FormField label="昵称" htmlFor="nickname">
                <Input
                  id="nickname"
                  type="text"
                  required
                  value={form.nickname}
                  onChange={e => updateField("nickname", e.target.value)}
                  placeholder="怎么称呼您？"
                  leftIcon={<User className="h-4 w-4" />}
                />
              </FormField>

              <FormField label="邮箱地址" htmlFor="email">
                <Input
                  id="email"
                  type="email"
                  required
                  autoComplete="email"
                  value={form.email}
                  onChange={e => updateField("email", e.target.value)}
                  placeholder="your@email.com"
                  leftIcon={<Mail className="h-4 w-4" />}
                />
              </FormField>

              <FormField label="密码" htmlFor="password">
                <Input
                  id="password"
                  type={showPwd ? "text" : "password"}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={form.password}
                  onChange={e => updateField("password", e.target.value)}
                  placeholder="至少 6 位"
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
                <PasswordStrength password={form.password} />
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
                    注册中...
                  </>
                ) : (
                  <>
                    免费注册
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>

            {/* Login link */}
            <p className="workspace-copy auth-links">
              已有账号？{" "}
              <Link href="/login">
                去登录
              </Link>
            </p>
          </div>

          <p className="workspace-copy">
            事项和草稿保存在当前设备。更换浏览器或设备前，可在设置里下载备份。
          </p>
        </div>
      </div>
    </div>
  );
}
