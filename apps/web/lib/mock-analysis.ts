import type { AnalysisResult, RiskLevel } from "@/types";
import { assessCaseRisk, extractCaseFacts, referencesFor, renewalNextSteps } from "./case-guidance";

interface ScamCase {
  title: string;
  pattern: string;
  advice: string;
  matchKeywords: string[];
}

const SCAM_CASES: ScamCase[] = [
  {
    title: "刷单返利诈骗",
    pattern: "以'点赞赚钱''做任务返佣'为名，先返小额让你信任，再让你大额投入后失联",
    advice: "所有刷单都是诈骗，不要相信'先垫付后返现'的话术",
    matchKeywords: ["刷单", "做任务", "返现", "点赞赚钱"],
  },
  {
    title: "冒充客服退款诈骗",
    pattern: "冒充淘宝/京东客服，称商品质量问题要给你退款，引导你开通借呗/花呗并转账",
    advice: "平台退款不会要求你转账或开通贷款，直接挂断并在App内核实",
    matchKeywords: ["客服", "退款", "商品质量", "开通借呗", "花呗"],
  },
  {
    title: "杀猪盘诈骗",
    pattern: "通过交友软件建立恋爱关系，再诱导你到虚假投资平台'赚钱'，最后无法提现",
    advice: "对方如果催您到指定平台入金，先停下来，和信任的人核实平台和收款方。",
    matchKeywords: ["杀猪盘", "交友", "投资", "恋爱", "提现"],
  },
  {
    title: "冒充公检法诈骗",
    pattern: "自称警察/检察院，称你涉嫌洗钱/诈骗，要求你把钱转入'安全账户'配合调查",
    advice: "公检法不会通过电话办案，更没有所谓的'安全账户'，直接挂断并拨打110核实",
    matchKeywords: ["公检法", "安全账户", "涉嫌洗钱", "警察", "检察院"],
  },
  {
    title: "贷款解冻诈骗",
    pattern: "声称你贷款额度被冻结，需要交'解冻费'才能放款，交钱后对方消失",
    advice: "正规贷款不会要求先交费，所有'解冻费''工本费'都是诈骗",
    matchKeywords: ["贷款", "解冻", "解冻费", "放款", "额度"],
  },
  {
    title: "中奖诈骗",
    pattern: "通知你中奖（奖品丰厚），但需要先交'手续费''保证金'或提供银行卡信息才能领奖",
    advice: "没有参加过的抽奖都是诈骗，正规中奖不会要求先交费",
    matchKeywords: ["中奖", "免费领", "手续费", "保证金"],
  },
  {
    title: "虚假购物诈骗",
    pattern: "在二手平台或社交软件上低价售物，要求私下加微信转账，付款后不发货或拉黑",
    advice: "不要脱离平台交易，不要私下转账，价格异常低时，先核实商品和卖家",
    matchKeywords: ["加微信", "私下", "低价", "转账", "不发货"],
  },
  {
    title: "冒充熟人诈骗",
    pattern: "冒充你的朋友/家人/领导，以'出事了''急需用钱'为由要求紧急转账",
    advice: "接到熟人借钱电话/信息，务必通过其他渠道核实身份，不要急于转账",
    matchKeywords: ["借钱", "急需", "转账", "出事"],
  },
];

// 诈骗套路拆解步骤（比 pattern 更详细）
const SCAM_STEPS: Record<string, string[]> = {
  "刷单返利诈骗": [
    "第1步：在群聊/朋友圈看到'点赞赚钱''做任务返佣'广告",
    "第2步：试做几单小额任务，确实收到几块钱返利",
    "第3步：对方要求下载APP、垫付大额资金做'连单任务'",
    "第4步：投入几千甚至几万后，对方以'操作失误''需要补单'为由不返款",
    "第5步：最终拉黑失联，血本无归",
  ],
  "冒充客服退款诈骗": [
    "第1步：接到自称淘宝/京东客服电话，说你买的商品有质量问题",
    "第2步：对方准确报出你的订单信息，让你信以为真",
    "第3步：说退款需要你'验证信用'，引导开通借呗/花呗",
    "第4步：以'退款通道异常'为由，让你转账到指定账户'激活'",
    "第5步：转完钱后对方消失，你不仅没退款还倒贴了转账",
  ],
  "杀猪盘诈骗": [
    "第1步：在交友软件认识'高富帅''白富美'，对方嘘寒问暖建立感情",
    "第2步：聊了一段时间后，对方'不经意'提到自己在某个平台赚钱",
    "第3步：引导你注册投资平台，先让你小额投入确实能提现",
    "第4步：你加大投入后，平台显示'盈利'但无法提现",
    "第5步：对方以'需要缴税''需要保证金'为由继续骗钱，最终失联",
  ],
  "冒充公检法诈骗": [
    "第1步：接到自称警察/检察院/法院电话，说你涉嫌洗钱/诈骗",
    "第2步：对方报出你的身份证号、姓名，让你恐慌",
    "第3步：要求你配合'资金清查'，把钱转入'安全账户'",
    "第4步：同时要求你不准告诉任何人（'案件保密'）",
    "第5步：一旦转出资金，立即报警，并联系银行或支付平台",
  ],
  "贷款解冻诈骗": [
    "第1步：在网上搜索贷款，填写个人信息申请",
    "第2步：收到'贷款已批复'的短信/APP通知，但额度被'冻结'",
    "第3步：客服说需要交'解冻费'才能放款，几百到几千不等",
    "第4步：交完解冻费，又说需要'工本费''验证费'",
    "第5步：费用越交越多，贷款始终不放款，最终失联",
  ],
  "中奖诈骗": [
    "第1步：收到短信/邮件/电话通知你中奖（手机/电脑/大额现金）",
    "第2步：你从没参加过这个活动，但奖品很诱人",
    "第3步：对方要求先交'手续费''公证费''保证金'才能领奖",
    "第4步：或者要求提供银行卡号、身份证号'登记信息'",
    "第5步：交完费/提供信息后，要么失联，要么盗刷你的银行卡",
  ],
  "虚假购物诈骗": [
    "第1步：在闲鱼/转转/微信群看到低价商品（远低于市场价）",
    "第2步：卖家要求加微信/QQ私下沟通，'避开平台手续费'",
    "第3步：要求直接微信/支付宝转账，不支持平台担保交易",
    "第4步：付款后要么不发货，要么发假货/空包裹",
    "第5步：因为脱离平台交易，无法申请退款，对方拉黑",
  ],
  "冒充熟人诈骗": [
    "第1步：收到'朋友''家人''领导'的微信/QQ/短信",
    "第2步：对方说'出事了''急需用钱'，语气紧急",
    "第3步：可能借口：出车祸需要医药费、被拘留需要保释金",
    "第4步：要求你立刻转账，'来不及解释了'",
    "第5步：转完钱后联系真人发现根本没这回事",
  ],
};

function findSimilarCases(text: string): ScamCase[] {
  return SCAM_CASES.filter((c) =>
    c.matchKeywords.some((kw) => text.includes(kw))
  ).slice(0, 3); // 最多返回3个
}

// ============ 维权材料模板库 ============

interface Template {
  title: string;
  content: string;
}

function getTemplates(taskType: string, description: string, urgent: boolean): Template[] {
  const templates: Template[] = [];

  // 通用模板
  if (taskType === "refund_request" || taskType === "complaint") {
    templates.push({
      title: "平台客服沟通稿",
      content: `客服您好，我希望处理以下订单的售后问题。
商家及平台：[商家名称/平台名称]
订单号：[订单号]
购买或签收时间：[日期]
情况说明：[请填写确认过的事实]
我的诉求：[退款、换货、补发或其他具体要求]
随附材料：[订单、付款、商品照片、沟通记录]
请告知处理方式，并提供工单编号或书面答复。`,
    }, {
      title: "消费投诉材料草稿",
      content: `投诉人：[你的姓名]
联系方式：[手机号]
通讯地址：[通讯地址]
被投诉方：[商家名称]
被投诉方地址：[商家地址]
消费经过：[按时间整理购买、收货与协商事实]
具体诉求：[填写希望解决的问题和金额（如有）]
证据目录：[付款凭证、订单详情、照片、平台工单等]
请核实以上内容并协助处理。`,
    });
  }

  if (taskType === "scam_check" && urgent) {
    templates.push({
      title: "核实与报案材料草稿",
      content: `事发时间：[日期]
报警人：[你的姓名]
联系电话：[手机号]

事件经过：[填写已经确认的事实与时间]

损失金额：[仅填写已核实的实际损失]
对方账号：[对方银行卡/支付宝/微信账号]
对方联系方式：[对方手机号/QQ/微信]

证据材料：
1. 聊天记录截图
2. 转账凭证
3. 对方账号信息

请协助核实上述情况。`,
    });
  }

  if (taskType === "subscription_cancel") {
    templates.push({
      title: "取消续费与扣款处理草稿",
      content: `您好，我希望核对并关闭 [服务名称] 的自动续费。
支付方式与扣款方：[支付方式/服务商]
扣款日期和金额：[日期] / [金额]
订单或工单编号：[订单号]
续费提醒情况：[填写收到的提醒或尚待核实]
我的诉求：[确认关闭续费。如需退款，请写明希望处理的扣款和原因]
请确认关闭状态，并提供书面答复。`,
    });
  }

  if (taskType === "document_review" || taskType === "bill_check") {
    templates.push({
      title: "费用或条款询问稿",
      content: `您好，我想核对这份账单或合同。
有疑问的地方：[页码、条款或费用名称]
原文写的是：[贴上相关一行]
我想确认：[填写想问的问题]

请指出对应的收费明细或约定，并把解释用文字发给我，方便核对。`,
    });
  }

  // 通用：如果没匹配到，给一个通用模板
  if (templates.length === 0) {
    templates.push({
      title: "情况说明模板",
      content: `说明人：[你的姓名]
联系方式：[手机号]
日期：${new Date().toLocaleDateString("zh-CN")}

情况说明：
${description || "[详细描述你遇到的问题]"}

我的诉求：
1. [诉求1]
2. [诉求2]

希望相关部门/机构能协助处理。`,
    });
  }

  return templates;
}

// ============ 求助渠道 ============

function getHelpChannels(taskType: string, urgent: boolean, alreadyPaid: boolean) {
  const channels: Array<{ name: string; contact: string; desc: string; url?: string }> = [];

  if (urgent) {
    const police = { name: "报警", contact: "110", desc: "已经发生疑似诈骗或资金损失时，尽快联系警方。" };
    const warning = { name: "反诈咨询", contact: "96110", desc: "通过当地反诈渠道核实可疑来电或消息。" };
    channels.push(...(alreadyPaid ? [police, warning] : [warning, police]));
  }

  // 根据任务类型追加专业渠道
  switch (taskType) {
    case "refund_request":
    case "complaint":
    case "shopping_risk":
      channels.push(
        { name: "全国 12315 平台", contact: "12315", desc: "按具体消费纠纷准备投诉材料；涉嫌违法线索可按平台指引举报。", url: "https://www.12315.cn" }
      );
      break;
    case "subscription_cancel":
      channels.push(
        { name: "消费者投诉热线", contact: "12315", desc: "消费纠纷投诉", url: "https://www.12315.cn" }
      );
      break;
    case "document_review":
      channels.push(
        { name: "12348 法律援助", contact: "12348", desc: "免费法律咨询，符合条件的可申请法律援助" },
        { name: "中国法律服务网", contact: "www.12348.gov.cn", desc: "在线法律咨询、律师查询", url: "https://www.12348.gov.cn" }
      );
      break;
    case "bill_check":
      channels.push(
        { name: "工信部申诉", contact: "12300", desc: "运营商乱扣费投诉", url: "https://yhssglxt.miit.gov.cn" },
        { name: "银行信用卡中心", contact: "卡片背面电话", desc: "信用卡盗刷、不明扣款可申请拒付" }
      );
      break;
    case "general_life_issue":
      channels.push(
        { name: "消费者投诉热线", contact: "12315", desc: "消费纠纷投诉", url: "https://www.12315.cn" },
        { name: "12348 法律援助", contact: "12348", desc: "免费法律咨询" }
      );
      break;
  }

  // 去重
  const seen = new Set<string>();
  return channels.filter((c) => {
    if (seen.has(c.name)) return false;
    seen.add(c.name);
    return true;
  });
}

// ============ 动态生成待核实问题 ============

function generateQuestions(taskType: string, description: string): string[] {
  const questions: string[] = [];
  const text = description || "";

  // 通用问题
  if (!text.includes("订单号") && (taskType === "refund_request" || taskType === "complaint")) {
    questions.push("是否保留了订单号和支付凭证？");
  }
  if (!text.includes("聊天记录") && (taskType === "scam_check" || taskType === "refund_request")) {
    questions.push("是否保留了聊天记录截图？");
  }

  // 根据任务类型生成
  switch (taskType) {
    case "scam_check":
      questions.push("对方身份是否可核实？", "是否要求提前付款或提供敏感信息？");
      break;
    case "refund_request":
      questions.push("在哪个平台购买，何时签收？", "是质量、履约还是无理由退货？商品是否属于定制等例外？");
      break;
    case "subscription_cancel":
      questions.push("扣款方、支付方式与扣款日期分别是什么？", "是否收到签约和续费提醒？是否已有取消确认？");
      break;
    case "document_review":
      questions.push("有疑问的是哪笔费用，或哪一条约定？", "账单上的金额、日期或合同约定，与当时说好的一致吗？");
      break;
    case "bill_check":
      questions.push("是否有重复扣款？", "是否有自动续费项目？");
      break;
  }

  return questions;
}

// ============ 取证清单 ============

function generateEvidenceChecklist(taskType: string, description: string): string[] {
  const checklist: string[] = [];
  const text = description || "";

  // 通用


  switch (taskType) {
    case "scam_check":
      checklist.push("保存可疑短信/邮件原文截图（含发件人号码/地址）");
      checklist.push("如有来电，记下对方号码和来电时间");
      if (text.includes("转账") || text.includes("付款")) checklist.push("保留转账记录和对方收款账户信息");
      break;
    case "refund_request":
    case "complaint":
      checklist.push("截图订单详情页（含订单号、商品信息、金额）");
      checklist.push("保留商品实物照片（如收到货）");
      checklist.push("保存与商家的聊天记录（含承诺内容）");
      if (text.includes("假") || text.includes("不符")) checklist.push("对比截图：商品详情页 vs 收到实物");
      break;
    case "document_review":
      checklist.push("保存完整账单或合同，同时标出想问的那一行");
      checklist.push("留好相关报价、订单约定和对方的书面解释");
      break;
    case "subscription_cancel":
      checklist.push("截图订阅开通页面和扣费记录");
      checklist.push("保留取消操作的截图和确认信息");
      break;
    case "bill_check":
      checklist.push("逐月截图账单明细");
      checklist.push("标记不明扣款项并截图");
      break;
  }
  return checklist.length ? checklist : ["能说明经过的订单、付款记录或双方的回复"];
}

// ============ 反套路话术 ============

function generateCounterScripts(taskType: string, riskLevel: RiskLevel, description: string): string[] {
  const scripts: string[] = [];
  const text = description || "";

  switch (taskType) {
    case "scam_check":
      if (riskLevel === "high" || riskLevel === "critical") {
        scripts.push("联系官方客服时可以说：“有人以你们的名义联系我，请帮我查一下账户里有没有这项业务。”");
      }
      scripts.push("给家人说明时可以说：“有人催我处理一件事。你能陪我一起，从平常用的官方应用里核实一下吗？”");
      break;
    case "refund_request":
    case "complaint":
      scripts.push("您好，我想处理这笔订单的售后。请告诉我接下来怎么申请，需要提供什么。");
      scripts.push("请告知预计回复时间和工单编号，我会保留相关处理记录。");
      scripts.push("如订单描述与实物不一致，我会附上对比材料，请核对后提供售后方案。");
      if (text.includes("不退") || text.includes("拒绝")) scripts.push("请说明拒绝售后的理由和对应规则，我会一并记录。");
      break;
    case "document_review":
    case "bill_check":
      scripts.push("您好，我想核对这份材料里的一项费用或约定。请帮我指出对应的明细，并把计算方式或条款含义写给我。");
      scripts.push("我还有一个地方没看明白，可以用具体的金额或日期举个例子吗？");
      break;
    case "subscription_cancel":
      scripts.push("您好，我想关闭自动续费。请告诉我在哪里取消，取消后还会不会扣钱。");
      scripts.push("请提供本次续费提醒和扣款记录，并说明可否申请退款。");
      break;
    default:
      scripts.push("我需要时间考虑，请不要催促");
      scripts.push("我已保留相关证据，如不妥善处理我将通过官方渠道维权");
  }
  return scripts;
}

// ============ 主分析函数 ============

export function analyzeTask(
  taskType: string,
  title: string,
  description: string
): AnalysisResult {
  const text = `${title} ${description}`;
  const assessment = assessCaseRisk(description);
  const riskLevel = assessment.level;
  const riskPoints = assessment.evidence.map((entry) => entry.reason);
  const extractedFacts = extractCaseFacts(description);
  const keyFacts = extractedFacts.map((entry) => `${entry.label}：${entry.value}`);

  const actions: string[] = [];
  if (assessment.urgent) {
    if (assessment.alreadyPaid) {
      actions.push("停止与对方联系。在中国大陆，如怀疑已转账被骗，请立即拨打 110 报警。");
      actions.push("通过官方客服立即联系银行或支付平台，说明转账时间和交易单号，请求协助止付。");
    } else {
      actions.push("先暂停转账、付款和提供验证码，用原平台的官方入口核实对方身份。");
    }
  } else if (riskLevel === "medium") {
    actions.push("先通过原平台或官方应用核实消息来源，核实前暂停相关操作。");
  }

  // 根据任务类型追加具体建议
  const taskSpecificActions: Record<string, string[]> = {
    scam_check: assessment.urgent
      ? ["保存聊天记录、对方账号和已有的付款凭证。"]
      : ["先停下来，打开您平时用的官方应用核实消息。", "保存聊天记录。有转账的话，也存下付款凭证。"],
    refund_request: ["打开购物平台，找到您想退的那笔订单。", "看一眼签收日期，在订单里点售后，写清楚为什么想退。", "保存订单和商家回复。协商未果时，再核对受理条件并准备投诉材料。"],
    complaint: ["整理事件经过和时间线", "收集相关证据（截图、录音、合同等）"],
    subscription_cancel: renewalNextSteps(description),
    document_review: ["先圈出账单或合同里看不懂的那一行。", "核对金额、日期和违约条款。请对方把解释写下来，留一份记录。"],
    bill_check: ["逐项核对账单明细", "标记不明扣款项并联系扣款方"],
    shopping_risk: ["查看商品评价是否真实", "对比其他平台价格"],
    general_life_issue: ["明确问题的核心诉求", "评估可行的解决渠道"],
  };
  actions.push(...(taskSpecificActions[taskType] || []));

  // 待核实问题
  const questionsToVerify = generateQuestions(taskType, description);

  // 取证清单
  const evidenceChecklist = generateEvidenceChecklist(taskType, description);

  // 反套路话术
  const counterScripts = generateCounterScripts(taskType, riskLevel, description);

  // 求助渠道
  const helpChannels = getHelpChannels(taskType, assessment.urgent, assessment.alreadyPaid);

  // 维权材料模板
  const templates = getTemplates(taskType, description, assessment.urgent);

  // 相似案例
  const similarCases = taskType === "scam_check" && assessment.evidence.length ? findSimilarCases(text) : [];

  const summary = assessment.urgent
    ? (assessment.alreadyPaid ? "可能已经发生资金损失，请尽快联系支付机构和警方。" : "先暂停操作，核实对方身份和要求。")
    : riskPoints.length
      ? "发现需要核实的风险信号。"
      : assessment.assessment === "insufficient"
        ? "需要补充事件经过，才能判断应如何处理。"
        : "已整理待核实信息与下一步行动。";

  return {
    summary,
    risk_level: riskLevel,
    risk_points: riskPoints,
    assessment: assessment.assessment,
    evidence: assessment.evidence,
    extracted_facts: extractedFacts,
    references: referencesFor(taskType),
    key_facts: keyFacts,
    assumptions: ["假设用户提交的内容真实完整", "假设未涉及未提及的关联交易"],
    suggested_actions: actions,
    questions_to_verify: questionsToVerify,
    evidence_checklist: evidenceChecklist,
    counter_scripts: counterScripts,
    help_channels: helpChannels,
    templates: templates,
    scam_steps: similarCases.length > 0 && SCAM_STEPS[similarCases[0].title]
      ? SCAM_STEPS[similarCases[0].title].map((s) => ({ step: s.split("：")[0] || s, explanation: s.split("：")[1] || s }))
      : undefined,
    similar_cases: similarCases.map((c) => ({
      title: c.title,
      pattern: c.pattern,
      advice: c.advice,
      steps: SCAM_STEPS[c.title] || [],
    })),
    disclaimer:
      "本地规则建议仅供参考。请核对原始材料与渠道要求，再决定是否提交。",
  };
}
