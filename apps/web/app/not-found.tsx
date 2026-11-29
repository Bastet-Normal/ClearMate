"use client";

import Link from "next/link";
import { ArrowLeft, Home } from "lucide-react";

export default function NotFound() {
  return (
    <div className="workspace-page">
      <div className="workspace-shell workspace-narrow workspace-flow">
        <header className="workspace-intro">
          <div>
            <h1>找不到这个页面</h1>
            <p>可以回到首页，重新选择您要办的事。</p>
          </div>
        </header>
        <div className="flex flex-wrap items-center gap-3">
          <Link href="/" className="workspace-primary"><Home className="h-4 w-4" aria-hidden="true" /> 回到首页</Link>
          <button type="button" onClick={() => window.history.back()} className="care-text-button">
            <ArrowLeft aria-hidden="true" /> 返回上一页
          </button>
        </div>
      </div>
    </div>
  );
}
