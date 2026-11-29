"use client";

import { useEffect } from "react";
import { initAuthMirror } from "@/lib/local-store";

const SESSION_KEYS = new Set(["cm_user", "cm_token", "cm_api_token_url"]);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    const unsubscribe = initAuthMirror();
    const syncTabs = (event: StorageEvent) => {
      if (event.storageArea === localStorage && (!event.key || SESSION_KEYS.has(event.key))) {
        window.dispatchEvent(new CustomEvent("cm:auth-change"));
      }
    };
    window.addEventListener("storage", syncTabs);
    return () => { unsubscribe?.(); window.removeEventListener("storage", syncTabs); };
  }, []);

  return <>{children}</>;
}
