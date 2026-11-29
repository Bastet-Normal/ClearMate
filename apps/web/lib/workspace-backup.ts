import { workspaceScope } from "./local-store";
import { caseDraftId, isAnalysis, isChecklist, isProfile, isTask, isWorkspace, record, type Workspace } from "./workspace-schema";
import { changeWorkspace, emptyWorkspace, GUEST_WORKSPACE, readWorkspace } from "./workspace-store";

const FORMAT = "clearmate-workspace";
export const MAX_BACKUP_BYTES = 128 * 1024 * 1024;

export function parseBackup(value: unknown, scope = workspaceScope()): Workspace {
  if (!record(value)) throw new Error("备份必须是一个 ClearMate JSON 文件。");
  if (value.format === FORMAT) {
    if (value.version !== 1 || !isWorkspace(value.workspace)) throw new Error("备份版本或记录格式有误。");
    return value.workspace;
  }

  const recognized = ["cm_tasks", "cm_analyses", "cm_user_profile", "cm_self_check_results"];
  if (!recognized.some((key) => Object.hasOwn(value, key))) {
    throw new Error("文件中没有可识别的 ClearMate 工作区。");
  }
  const taskRows: unknown = typeof value.cm_tasks === "string" ? JSON.parse(value.cm_tasks) : value.cm_tasks ?? [];
  const analysisRows: unknown = typeof value.cm_analyses === "string" ? JSON.parse(value.cm_analyses) : value.cm_analyses ?? [];
  if (!Array.isArray(taskRows) || !Array.isArray(analysisRows) ||
      !taskRows.every((row) => record(row) && typeof row.user_id === "string" && isTask(row)) ||
      !analysisRows.every(isAnalysis)) {
    throw new Error("旧版备份包含无效记录。现有工作区已保留。");
  }
  const owners = new Set(taskRows.map((row) => String(row.user_id)));
  if (scope === GUEST_WORKSPACE && owners.size > 1) {
    throw new Error("该旧版备份包含多个账户。请登录对应账户后再恢复。");
  }

  const owner = scope === GUEST_WORKSPACE ? owners.values().next().value : scope.startsWith("api:") ? scope.split(":").at(-1) : scope.slice("account:".length);
  const tasks = taskRows.filter((row) => row.user_id === owner).map(({ user_id: _owner, ...task }) => task);
  if (taskRows.length > 0 && tasks.length === 0) throw new Error("该旧版备份没有当前账户的任务。");
  const taskIds = new Set(tasks.map((task) => task.id));
  const profile = typeof value.cm_user_profile === "string" && scope === GUEST_WORKSPACE
    ? JSON.parse(value.cm_user_profile) : null;
  const legacyChecks = typeof value.cm_self_check_results === "string" && scope === GUEST_WORKSPACE
    ? JSON.parse(value.cm_self_check_results) : [];
  const candidate = {
    tasks,
    self_checks: Array.isArray(legacyChecks) ? legacyChecks.filter(isChecklist).slice(0, 3) : [],
    analyses: analysisRows.filter((entry) => taskIds.has(entry.task_id)),
    profile: isProfile(profile) ? profile : emptyWorkspace().profile,
  };
  if (!isWorkspace(candidate)) throw new Error("旧版备份结构不完整或存在重复记录。");
  return candidate;
}

export async function exportClearMateData(taskId?: string) {
  const data = await readWorkspace(workspaceScope());
  const workspace = taskId === undefined ? data : {
    ...emptyWorkspace(),
    tasks: data.tasks.filter((task) => task.id === taskId),
    analyses: data.analyses.filter((entry) => entry.task_id === taskId),
  };
  return { format: FORMAT, version: 1, exported_at: new Date().toISOString(), workspace };
}

export async function downloadBackup(taskId?: string) {
  const data = await exportClearMateData(taskId);
  const file = new Blob([JSON.stringify(data)], { type: "application/json" });
  if (file.size > MAX_BACKUP_BYTES) throw new Error("工作区超过单个备份容量。可以从事项详情分别下载备份。");
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = `clearmate${taskId ? "-case" : ""}-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function importClearMateData(backup: Workspace, replace: boolean, scope = workspaceScope()) {
  if (!isWorkspace(backup)) throw new Error("备份结构无效。");
  return changeWorkspace(scope, (working) => {
    if (replace) {
      Object.assign(working, { ...emptyWorkspace(), ...backup });
      return backup.tasks.length;
    }
    const existing = new Set(working.tasks.map((task) => task.id));
    const mapping = new Map<string, string>();
    for (const task of backup.tasks) {
      const id = existing.has(task.id) ? crypto.randomUUID() : task.id;
      mapping.set(task.id, id);
      working.tasks.push({ ...task, id });
    }
    let analysisId = working.analyses.reduce((maximum, row) => Math.max(maximum, row.id), 0);
    for (const row of backup.analyses) {
      working.analyses.push({ ...row, id: ++analysisId, task_id: mapping.get(row.task_id)! });
    }
    const checks = new Map((working.self_checks ?? []).map((item) => [item.listIndex, item]));
    for (const item of backup.self_checks ?? []) {
      if (item.timestamp > (checks.get(item.listIndex)?.timestamp ?? "")) checks.set(item.listIndex, item);
    }
    working.self_checks = [...checks.values()];
    const drafts = new Map((working.case_drafts ?? []).map(draft => [caseDraftId(draft), draft]));
    for (const draft of backup.case_drafts ?? []) {
      const id = caseDraftId(draft);
      const existing = drafts.get(id);
      if (existing && existing.revision !== draft.revision) throw new Error("这份草稿在备份和本机各有一版。请先把本机版本存为事项，再合并备份。");
      drafts.set(id, draft);
    }
    working.case_drafts = [...drafts.values()];
    if (!working.profile.real_name && !working.profile.phone) working.profile = backup.profile;
    if (!isWorkspace(working)) throw new Error("合并后的工作区超出容量，现有数据已保留。");
    return backup.tasks.length;
  });
}

export function clearClearMateData() {
  return changeWorkspace(workspaceScope(), (workspace) => { Object.assign(workspace, emptyWorkspace()); });
}
