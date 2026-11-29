"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ToastMessage } from "@/types";

const STYLES = {
  success: { icon: CheckCircle2, color: "bg-emerald-50 border-emerald-200 text-emerald-900 dark:bg-emerald-950 dark:border-emerald-800 dark:text-emerald-200" },
  error: { icon: XCircle, color: "bg-red-50 border-red-200 text-red-900 dark:bg-red-950 dark:border-red-800 dark:text-red-200" },
  warning: { icon: AlertTriangle, color: "bg-amber-50 border-amber-200 text-amber-900 dark:bg-amber-950 dark:border-amber-800 dark:text-amber-200" },
  info: { icon: Info, color: "bg-surface-0 border-border text-fg-primary" },
};

type Notify = (title: string, message?: string, duration?: number) => void;
const ToastContext = createContext<Record<ToastMessage["type"], Notify> | null>(null);

function ToastItem({ message, onDismiss }: { message: ToastMessage; onDismiss: (id: string) => void }) {
  const { id, type, duration } = message;
  const { icon: Icon, color } = STYLES[type];

  useEffect(() => {
    const timer = window.setTimeout(() => onDismiss(id), duration ?? (type === "error" ? 6500 : 4500));
    return () => window.clearTimeout(timer);
  }, [duration, id, onDismiss, type]);

  return (
    <div role={type === "error" ? "alert" : "status"}
      className={cn("pointer-events-auto flex items-start gap-3 rounded-xl border p-3 shadow-lg animate-fade-in", color)}>
      <Icon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1 break-words">
        <p className="text-sm font-bold">{message.title}</p>
        {message.message && <p className="mt-1 text-sm">{message.message}</p>}
      </div>
      <button type="button" onClick={() => onDismiss(id)} aria-label="关闭通知"
        className="grid h-9 w-9 shrink-0 place-items-center rounded-lg hover:bg-black/5">
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [messages, setMessages] = useState<ToastMessage[]>([]);
  const dismiss = useCallback((id: string) => setMessages((items) => items.filter((item) => item.id !== id)), []);
  const toast = useMemo(() => {
    const notify = (type: ToastMessage["type"]): Notify => (title, message, duration) => {
      const entry = { id: crypto.randomUUID(), title, message, duration, type };
      setMessages((items) => [...items.slice(-3), entry]);
    };
    return { success: notify("success"), error: notify("error"), warning: notify("warning"), info: notify("info") };
  }, []);

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div className="site-notifications pointer-events-none fixed inset-x-3 z-[9999] ml-auto flex max-w-sm flex-col gap-2" aria-label="通知">
        {messages.map((message) => <ToastItem key={message.id} message={message} onDismiss={dismiss} />)}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const toast = useContext(ToastContext);
  if (!toast) throw new Error("ToastProvider is required");
  return { toast };
}
