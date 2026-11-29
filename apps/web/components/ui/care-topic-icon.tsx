import type { ReactNode } from "react";
import { FolderOpen } from "lucide-react";
import type { TaskType } from "@/types";

const receipt = <>
  <path d="M15 7h23l6 6v36l-5-3-5 3-5-3-5 3-5-3-4 3Z" fill="var(--topic-sheet)" />
  <path d="M15 7h23l6 6v36l-5-3-5 3-5-3-5 3-5-3-4 3Z M37 8v7h6" />
  <path d="M22 22h14m-14 7h14m-14 7h8" />
</>;

const marks: Partial<Record<TaskType, ReactNode>> = {
  refund_request: <>
    <path d="m7 18 21-10 21 10v22L28 50 7 40Z" fill="var(--topic-sheet)" />
    <path d="m28 28 21-10v22L28 50Z" fill="currentColor" fillOpacity=".18" stroke="none" />
    <path d="m7 18 21 10 21-10M28 28v22M17 13l21 10v7" />
    <path d="m12.5 32.5 3.5-1.7v3l4.5 2.1" />
  </>,
  subscription_cancel: <>
    <circle cx="28" cy="28" r="14" fill="var(--topic-sheet)" stroke="none" />
    <path d="M9 26a19 19 0 0 1 33-11l4 4m0-9v9h-9M47 30a19 19 0 0 1-33 11l-4-4m0 9v-9h9" />
    <path d="M28 18v10l6 4" />
  </>,
  scam_check: <>
    <path d="M12 10h30a6 6 0 0 1 6 6v18a6 6 0 0 1-6 6H25L13 48v-8h-1a6 6 0 0 1-6-6V16a6 6 0 0 1 6-6Z" fill="var(--topic-sheet)" />
    <path d="M27 18v9" strokeWidth="3.5" />
    <circle cx="27" cy="33" r="1.9" fill="currentColor" stroke="none" />
  </>,
  document_review: receipt,
  bill_check: receipt,
};

export function CareTopicIcon({ type }: { type: TaskType }) {
  const mark = marks[type];
  return mark ? <svg viewBox="0 0 56 56" aria-hidden="true" focusable="false" fill="none" stroke="currentColor"
    strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">{mark}</svg>
    : <FolderOpen aria-hidden="true" strokeWidth={1.7} />;
}
