"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { ArrowUpRight, BookOpen, Ellipsis, Settings, ShieldCheck } from "lucide-react";

const tools = [
  { href: "/self-check", label: "风险自检", icon: ShieldCheck },
  { href: "/avoid-pit", label: "消费避坑指南", icon: BookOpen },
  { href: "/settings", label: "设置与账户", icon: Settings },
];

export function UtilityMenu({ pathname }: { pathname: string }) {
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const element = menu.current;
    if (!element) return;
    element.open = false;
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !element?.contains(event.target) && element?.open) element.open = false;
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [pathname]);

  return (
    <details className="site-utility" ref={menu}
      onKeyDown={event => {
        if (event.key === "Escape" && event.currentTarget.open) {
          event.preventDefault();
          event.currentTarget.open = false;
          event.currentTarget.querySelector("summary")?.focus();
        }
      }}
      onBlur={event => {
        if (event.relatedTarget instanceof Node && !event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
      }}>
      <summary className="site-text-action" aria-label="更多工具"><Ellipsis aria-hidden="true" /> 更多</summary>
      <nav aria-label="更多工具" onClick={event => {
        if (event.target instanceof Element && event.target.closest("a") && menu.current) menu.current.open = false;
      }}>
        {tools.map(({ href, label, icon: Icon }) => <Link key={href} href={href}
          aria-current={pathname === href ? "page" : undefined}><Icon aria-hidden="true" />{label}</Link>)}
        <div className="site-utility-external">
          <a href="https://www.12315.cn" target="_blank" rel="noreferrer">全国 12315 平台 <ArrowUpRight aria-hidden="true" /></a>
          <a href="https://github.com/Bastet-Normal/ClearMate" target="_blank" rel="noreferrer">GitHub <ArrowUpRight aria-hidden="true" /></a>
        </div>
      </nav>
    </details>
  );
}
