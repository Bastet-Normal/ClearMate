import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import type { CaseDraft } from "./workspace-schema";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function caseMaterialTitle({ input, documents, images }: Pick<CaseDraft, "input" | "documents" | "images">) {
  const line = input.trim().split(/\r?\n/, 1)[0] || documents[0]?.name || images[0]?.fileName || "";
  const characters = Array.from(line);
  return characters.length <= 40 ? line : characters.slice(0, 39).join("") + "…";
}

export function getLocalDate() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

/** Date-only values in the journal use the user's calendar, not UTC midnight. */
export function formatCaseDay(value: string) {
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  if (!year || !month || !day) return value;
  return `${year === new Date().getFullYear() ? "" : year + "年"}${month}月${day}日`;
}
