"use client";

import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export function ThinkingSteps({ currentStep, className }: { currentStep: string; className?: string }) {
  return (
    <div role="status" className={cn("flex items-center gap-3 text-sm text-fg-secondary", className)}>
      <Loader2 aria-hidden="true" className="h-5 w-5 shrink-0 animate-spin text-brand-600" />
      <span>{currentStep || "正在整理您提供的内容…"}</span>
    </div>
  );
}
