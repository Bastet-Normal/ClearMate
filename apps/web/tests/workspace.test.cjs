const assert = require("node:assert/strict");
const fs = require("node:fs");
const { test } = require("node:test");
const ts = require("typescript");

require.extensions[".ts"] = (module, filename) => {
  const source = fs.readFileSync(filename, "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  module._compile(outputText, filename);
};

const { analyzeTask } = require("../lib/mock-analysis.ts");
const { fillTemplate } = require("../lib/template-filler.ts");
const { isWorkspace } = require("../lib/workspace-schema.ts");
const { parseBackup } = require("../lib/workspace-backup.ts");
const { redactPrivateDetails, unifiedAnalyze } = require("../lib/unified-analyze.ts");

test("requires action when a third party asks for a verification code", () => {
  const quote = "对方要我把验证码发给他";
  const result = analyzeTask("scam_check", "可疑消息", quote);
  assert.equal(result.risk_level, "high");
  assert.equal(result.evidence[0].quote, quote);
  assert.match(result.suggested_actions[0], /暂停转账/);
  assert.equal(analyzeTask("scam_check", "疑似索码", "对方刚给我打电话要验证码。").risk_level, "high");
  assert.notEqual(analyzeTask("scam_check", "提醒", "客服告诉我验证码有变化。").assessment, "signals");
});

test("a normal security warning and a routine contract deposit have no urgent signals", () => {
  for (const [type, input] of [
    ["scam_check", "平台提醒不要告诉任何人验证码，也不要点击链接。"],
    ["document_review", "合同约定押金和预付款，已经取得商家的收据。"],
  ]) {
    const result = analyzeTask(type, "用户提供的材料", input);
    assert.notEqual(result.assessment, "signals");
    assert.equal(result.evidence.length, 0);
    assert.ok(!result.help_channels.some((entry) => entry.contact === "110"));
  }
});

test("post-payment fraud prioritizes contact with the payment institution and police", () => {
  const result = analyzeTask("scam_check", "疑似损失", "客服要求我先缴纳解冻金。我已经付款，对方后来失联。");
  assert.equal(result.risk_level, "critical");
  assert.equal(result.help_channels[0].contact, "110");
  assert.match(result.suggested_actions[1], /银行或支付平台/);
});

test("keeps thousands separators and matches the corresponding input quotation", () => {
  const result = analyzeTask("document_review", "核对费用", "两笔交易分别是 5,000 元及 12,800.50 元。");
  assert.deepEqual(result.extracted_facts.map((item) => item.value), ["5,000元", "12,800.5元"]);
  assert.equal(result.extracted_facts[0].quote, "5,000 元");
});

test("refund guidance avoids asserting unconditional seven-day rights", () => {
  const result = analyzeTask("refund_request", "退款咨询", "买了定制商品，希望申请退款。");
  assert.ok(result.references.some((source) => source.note.includes("定制")));
  assert.doesNotMatch([...result.counter_scripts, ...result.templates.map((row) => row.content)].join("\n"), /我有权.*(?:七日|7天)/);
});

test("only confirmed facts and explicitly selected profile values fill the draft", () => {
  const draft = "[商家名称] [你的姓名] [金额] [日期]";
  const facts = { merchant: "示例商家", amount: "5,000 元", date: "", order: "", request: "", description: "" };
  assert.equal(fillTemplate(draft, facts), "示例商家 [你的姓名] 5,000 元 [日期]");
  assert.equal(fillTemplate(draft, facts, { real_name: "示例姓名", phone: "" }), "示例商家 示例姓名 5,000 元 [日期]");
});

test("backup validates version and schema before exposing records", () => {
  const invalid = { format: "clearmate-workspace", version: 1, workspace: { tasks: {}, analyses: [], profile: {} } };
  assert.throws(() => parseBackup(invalid, "device"), /备份版本或记录格式有误/);
  assert.equal(isWorkspace({ tasks: [], analyses: [], profile: { real_name: "", phone: "" } }), true);
  assert.equal(isWorkspace({ tasks: [], analyses: [{ task_id: "missing" }], profile: { real_name: "", phone: "" } }), false);
});

test("remote analysis text is redacted; without per-call approval it stays local", async () => {
  const sanitized = redactPrivateDetails("姓名：合成姓名，手机号 13800000000，验证码 123456，https://example.com/?order=34");
  assert.doesNotMatch(sanitized, /合成姓名|13800000000|123456|order=34/);
  assert.equal((await unifiedAnalyze("refund_request", "退款", "合成订单描述"))._provider, "client-mock");
});

test("task previews use the current advice and skip finished or stale steps", () => {
  const { getTaskPreviews } = require("../lib/local-store.ts");
  const tasks = ["ongoing", "older", "finished", "stale", "done"].map(id => ({
    id, updated_at: "2026-11-29", status: id === "finished" ? "completed" : "in_progress",
    analysis_stale: id === "stale", completed_actions: id === "older" ? undefined : id === "done" ? ["A", "B"] : ["A"],
  }));
  const analyses = [...tasks.map(task => ({ task_id: task.id, result_json: { suggested_actions: ["old"] } })),
    ...tasks.map(task => ({ task_id: task.id, result_json: { suggested_actions: ["A", "B"] } }))];
  const rows = getTaskPreviews({ tasks, analyses });
  assert.deepEqual(rows.map(task => task.nextAction), ["B", "A", undefined, undefined, undefined]);
});

test("workspace backups preserve unfinished cases and dated attachments", () => {
  const document = { id: "reply", name: "售后回复.txt", text: "退件已签收", type: "document" };
  const date = "2026-11-29";
  const task = {
    id: "refund", title: "退货", task_type: "refund_request", status: "in_progress", description: "",
    risk_level: null, deadline_at: null, reminder_at: date, created_at: date, updated_at: date,
    evidence: [document], timeline: [{ id: "event", note: "收到答复", date, evidence_ids: [document.id] }],
  };
  const draft = { type: "document_review", revision: "revision", images: [], input: "我想核对账单", documents: [document] };
  const workspace = { profile: { real_name: "", phone: "" }, tasks: [task], analyses: [], case_drafts: [draft] };
  assert.deepEqual(parseBackup({ format: "clearmate-workspace", version: 1, workspace }, "device"), workspace);
  assert.equal(isWorkspace({ ...workspace, case_drafts: [draft, draft] }), false);
  assert.equal(isWorkspace({ ...workspace, case_drafts: [{ ...draft, images: ["invalid"] }] }), false);
});

test("editing, merging and filing same-type drafts each target a single item", async t => {
  const store = require("../lib/workspace-store.ts");
  const { caseDraftId } = require("../lib/workspace-schema.ts");
  const { createTask, saveCaseDraft } = require("../lib/local-store.ts");
  const { importClearMateData } = require("../lib/workspace-backup.ts");
  const old = { type: "refund_request", revision: "old", input: "耳机", images: [], documents: [] };
  let workspace = { ...store.emptyWorkspace(), case_drafts: [old] };
  t.mock.method(store, "changeWorkspace", async (_scope, change) => {
    const working = structuredClone(workspace);
    const value = change(working);
    workspace = working;
    return value;
  });

  const id = caseDraftId(old);
  const edited = { ...old, id, revision: "edited" };
  await saveCaseDraft("device", id, edited, old.revision);
  const other = { ...old, id: "second", revision: "second-edit", input: "外套" };
  const backup = { ...store.emptyWorkspace(), case_drafts: [other] };
  await importClearMateData(backup, false, "device");
  await importClearMateData(backup, false, "device");
  assert.deepEqual(workspace.case_drafts, [edited, other]);
  await assert.rejects(saveCaseDraft("device", id, undefined, old.revision));
  const data = { title: "耳机退货", task_type: old.type, draftId: id, draftRevision: edited.revision };
  const task = await createTask(data, undefined, "device");
  assert.equal((await createTask(data, undefined, "device")).id, task.id);
  assert.deepEqual(workspace.case_drafts, [other]);
  assert.ok(isWorkspace(workspace));
  await saveCaseDraft("device", other.id, undefined, other.revision);
  assert.equal(workspace.case_drafts.length, 0);
  assert.equal(workspace.tasks.length, 1);
});

test("calendar reminders use local 9am and handle long Chinese titles and punctuation", () => {
  const { calendarEvent } = require("../lib/follow-up-calendar.ts");
  const input = { id: "refund-1", title: "退款跟进".repeat(24) + "\n新行;备注,详情", reminder_at: "2027-01-02", updated_at: "2026-12-31T15:00:00.000Z" };
  const ics = calendarEvent(input);
  assert.ok(ics.split("\r\n").every(line => Buffer.byteLength(line) <= 75));
  const unfolded = ics.replace(/\r\n /g, "");
  assert.ok(unfolded.includes("DTSTART:20270102T090000\r\n"));
  assert.ok(unfolded.includes("BEGIN:VALARM\r\nTRIGGER:PT0M"));
  assert.ok(unfolded.includes("UID:refund-1@clearmate"));
  assert.ok(unfolded.includes("\\n新行\\;备注\\,详情"));
  assert.throws(() => calendarEvent({ ...input, reminder_at: null }), /跟进日期/);
});
