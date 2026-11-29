"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

interface ConfirmOptions {
  title: string;
  message: ReactNode;
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
}

const ConfirmContext = createContext<(options: ConfirmOptions) => Promise<boolean>>(async () => false);

export function useConfirm() {
  return useContext(ConfirmContext);
}

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [options, setOptions] = useState<ConfirmOptions | null>(null);
  const resolver = useRef<((value: boolean) => void) | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  const confirm = useCallback((next: ConfirmOptions) => new Promise<boolean>((resolve) => {
    resolver.current?.(false);
    resolver.current = resolve;
    setOptions(next);
  }), []);

  const close = useCallback((value: boolean) => {
    dialog.current?.close();
    const resolve = resolver.current;
    resolver.current = null;
    setOptions(null);
    resolve?.(value);
  }, []);

  useEffect(() => {
    if (!options) return;
    if (!dialog.current?.open) dialog.current?.showModal();
    heading.current?.focus({ preventScroll: true });
  }, [options]);

  useEffect(() => () => resolver.current?.(false), []);

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <dialog
        ref={dialog}
        aria-labelledby="confirmation-title"
        aria-describedby="confirmation-message"
        className="confirm-dialog"
        onCancel={(event) => { event.preventDefault(); close(false); }}
      >
        {options && (
          <>
            <h2 id="confirmation-title" tabIndex={-1} ref={heading}>{options.title}</h2>
            <div id="confirmation-message">{options.message}</div>
            <div className="confirm-actions">
              <button type="button" onClick={() => close(false)} className="btn btn-md btn-secondary">
                {options.cancelText || "取消"}
              </button>
              <button type="button" onClick={() => close(true)} className={cn("btn btn-md", options.danger ? "btn-danger" : "btn-primary")}>
                {options.confirmText || "确定"}
              </button>
            </div>
          </>
        )}
      </dialog>
    </ConfirmContext.Provider>
  );
}
