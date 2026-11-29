import type { Task } from "@/types";

function escapeText(value: string) {
  return value.replace(/\\/g, "\\\\").replace(/\r\n|\r|\n/g, "\\n").replace(/[,;]/g, "\\$&");
}

function fold(line: string) {
  const encoder = new TextEncoder();
  let length = 0;
  let output = "";
  for (const character of line) {
    const bytes = encoder.encode(character).length;
    if (length + bytes > 75) {
      output += "\r\n ";
      length = 1;
    }
    output += character;
    length += bytes;
  }
  return output;
}

export function calendarEvent(task: Pick<Task, "id" | "title" | "reminder_at" | "updated_at">) {
  const day = task.reminder_at?.slice(0, 10);
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error("请先选择跟进日期。");
  const date = day.replace(/-/g, "");
  const stamp = new Date(task.updated_at).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//ClearMate//Follow-up//ZH", "BEGIN:VEVENT",
    `UID:${encodeURIComponent(task.id)}@clearmate`, `DTSTAMP:${stamp}`, `DTSTART:${date}T090000`,
    `DTEND:${date}T091500`, `SUMMARY:${escapeText("跟进：" + task.title)}`,
    "BEGIN:VALARM", "TRIGGER:PT0M", "ACTION:DISPLAY", "DESCRIPTION:该跟进这件事了",
    "END:VALARM", "END:VEVENT", "END:VCALENDAR",
  ].map(fold).join("\r\n") + "\r\n";
}

export function downloadFollowUp(task: Task) {
  const url = URL.createObjectURL(new Blob([calendarEvent(task)], { type: "text/calendar;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `ClearMate-跟进-${task.reminder_at?.slice(0, 10)}.ics`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
