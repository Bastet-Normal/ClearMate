"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, FolderOpen, Home, Type } from "lucide-react";
import { getStoredUser, syncElderModeToAccount } from "@/lib/local-store";
import { safeGetItem, safeSetItem } from "@/lib/client-storage";
import { UtilityMenu } from "./utility-menu";

const brandIconSrc = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/icon.svg?v=ribbon`;
const destinations = [
  { href: "/", label: "处理问题", icon: Home },
  { href: "/tasks", label: "我的事情", icon: FolderOpen },
  { href: "/dashboard", label: "跟进日期", icon: CalendarDays },
];

export function Header() {
  const pathname = usePathname()?.replace(/\/$/, "") || "/";
  const section = pathname === "/tasks/new" ? "/" : pathname === "/tasks/detail" ? "/tasks" : pathname;
  const [elder, setElder] = useState(false);
  useEffect(() => {
    const refresh = () => {
      const preference = safeGetItem("cm_elder_mode");
      setElder(preference ? preference === "elder" : getStoredUser()?.member_mode === "elder");
    };
    refresh();
    window.addEventListener("cm:auth-change", refresh);
    window.addEventListener("cm:elder-mode-change", refresh);
    return () => {
      window.removeEventListener("cm:auth-change", refresh);
      window.removeEventListener("cm:elder-mode-change", refresh);
    };
  }, []);

  function toggleElderMode() {
    const next = !elder;
    safeSetItem("cm_elder_mode", next ? "elder" : "normal");
    setElder(next);
    syncElderModeToAccount(next);
    window.dispatchEvent(new CustomEvent("cm:elder-mode-change", { detail: { isElder: next } }));
  }

  function openHome(event: { preventDefault: () => void }) {
    if (pathname === "/") {
      event.preventDefault();
      window.dispatchEvent(new Event("cm:show-choices"));
    }
  }

  const navigation = destinations.map(({ href, label, icon: Icon }) => (
    <Link key={href} href={href} className="site-text-action" onNavigate={href === "/" ? openHome : undefined}
      aria-current={section === href ? "page" : undefined}>
      <Icon aria-hidden="true" /><span>{label}</span>
    </Link>
  ));

  return <>
    <header className="site-header">
      <div className="site-header-inner">
        <Link href="/" className="site-wordmark" aria-label="ClearMate 首页" onNavigate={openHome}>
          <Image src={brandIconSrc} alt="" width={64} height={64} className="site-brand-icon" loading="eager" />
          <span>ClearMate</span>
        </Link>
        <nav className="site-destinations" aria-label="主要导航">{navigation}</nav>
        <div className="site-preferences">
          <button type="button" className="site-text-action site-font-toggle" aria-label="大字模式" aria-pressed={elder} onClick={toggleElderMode}>
            <Type aria-hidden="true" /><span>大字</span>
          </button>
          <UtilityMenu pathname={pathname} />
        </div>
      </div>
    </header>
    <nav className="site-mobile-tabs" aria-label="主要导航">{navigation}</nav>
  </>;
}
