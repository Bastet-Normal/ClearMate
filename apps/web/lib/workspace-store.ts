import { isAnalysis, isChecklist, isProfile, isTask, record, type Workspace } from "./workspace-schema";

const DATABASE = "clearmate";
const STORE = "workspaces";
export const GUEST_WORKSPACE = "device";
export const emptyWorkspace = (): Workspace => ({ tasks: [], analyses: [], self_checks: [], case_drafts: [], profile: { real_name: "", phone: "" } });

let opening: Promise<IDBDatabase> | undefined;

function openDatabase(): Promise<IDBDatabase> {
  if (!opening) {
    opening = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(DATABASE, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE);
      request.onsuccess = () => {
        const database = request.result;
        database.onversionchange = () => {
          database.close();
          opening = undefined;
        };
        resolve(database);
      };
      request.onerror = request.onblocked = () => reject(new Error("无法打开设备端工作区，请检查浏览器存储或关闭旧页面后重试。"));
    }).catch((error) => {
      opening = undefined;
      throw error;
    });
  }
  return opening;
}

function readLegacy(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}

function migrateWorkspace(scope: string): Workspace {
  const workspace = emptyWorkspace();
  const candidates = readLegacy("cm_tasks");
  const owner = scope.startsWith("account:") ? scope.slice("account:".length) : null;
  if (owner && Array.isArray(candidates)) {
    for (const row of candidates) {
      if (!record(row) || row.user_id !== owner || !isTask(row)) continue;
      const { user_id: _owner, ...task } = row;
      workspace.tasks.push(task);
    }
    const ids = new Set(workspace.tasks.map((task) => task.id));
    const analyses = readLegacy("cm_analyses");
    if (Array.isArray(analyses)) {
      workspace.analyses = analyses.filter((entry) => isAnalysis(entry) && ids.has(entry.task_id));
    }
  }
  if (scope === GUEST_WORKSPACE) {
    const profile = readLegacy("cm_user_profile");
    if (isProfile(profile)) workspace.profile = profile;
    const legacyChecks = readLegacy("cm_self_check_results");
    if (Array.isArray(legacyChecks)) workspace.self_checks = legacyChecks.filter(isChecklist).slice(0, 3);
  }
  return workspace;
}

export async function changeWorkspace<T>(scope: string, change: (workspace: Workspace) => T): Promise<T> {
  const database = await openDatabase();
  return new Promise<T>((resolve, reject) => {
    const transaction = database.transaction(STORE, "readwrite");
    const store = transaction.objectStore(STORE);
    const request = store.get(scope);
    let output: T;
    let problem: unknown;
    request.onsuccess = () => {
      try {
        const workspace: Workspace = request.result ?? migrateWorkspace(scope);
        output = change(workspace);
        store.put(workspace, scope);
      } catch (error) {
        problem = error;
        transaction.abort();
      }
    };
    transaction.oncomplete = () => resolve(output);
    transaction.onabort = () => reject(problem ?? new Error("设备存储写入失败，之前的记录已保留。"));
  });
}

export async function readWorkspace(scope: string): Promise<Workspace> {
  const db = await openDatabase();
  const current = await new Promise<Workspace | undefined>((resolve, reject) => {
    const request = db.transaction(STORE, "readonly").objectStore(STORE).get(scope);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error("无法读取设备端工作区。"));
  });
  return current ?? changeWorkspace(scope, (workspace) => workspace);
}
