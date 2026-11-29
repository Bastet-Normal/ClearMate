import type { AnalysisResult, RiskLevel } from "@/types";

interface RiskSignal {
  pattern: RegExp;
  reason: string;
  level: RiskLevel;
  urgent?: boolean;
}

const SIGNALS: RiskSignal[] = [
  {
    pattern: /(?:要[我你]|叫[我你]|让[我你]|要求|请|须|必须|需要).{0,16}(?:验证码|校验码|核验码|动态码|支付密码|银行卡密码|CVV).{0,12}(?:发|给|告诉|提供|回传|截图|报给)|(?:要求.{0,8}|请.{0,8}|索要|(?:对方|来电|电话里).{0,12}要|向我.{0,5}要)(?:发给|告诉|提供|发送|出示|报出)?[\s的]*(?:收到的)?(?:验证码|动态码|支付密码|银行卡密码|CVV)|(?:验证码|动态码).{0,6}(?:发我|发给我|告诉我|给我)/i,
    reason: "有人要求交出验证码或支付凭证，应通过官方应用核实。",
    level: "high",
    urgent: true,
  },
  {
    pattern: /(?:转账|汇款|把钱|转到).{0,22}(?:安全账户|指定账户|私人账户)|(?:安全账户).{0,18}(?:收款|转账|资金)/,
    reason: "有人要求向所谓安全账户或指定个人账户转移资金。",
    level: "critical",
    urgent: true,
  },
  {
    pattern: /(?:交|缴|支付|垫|先付).{0,16}(?:解冻金|解冻费|解冻保证金|验证金|激活费)|(?:退款|提现|放款|领奖).{0,18}(?:交|缴|垫|先付).{0,8}(?:保证金|手续费)|(?:先|须|需).{0,10}(?:交|缴|垫|支付).{0,18}(?:保证金|手续费).{0,14}(?:退款|提现|放款|领奖)/,
    reason: "对方要求先交款才能退款、解冻、提现或领奖。",
    level: "high",
    urgent: true,
  },
  {
    pattern: /(?:私下|脱离平台|平台外|线下|单独).{0,18}(?:转账|汇款|支付|付款)|(?:加.{0,5}(?:微信|QQ)).{0,18}(?:转账|支付|付款)/i,
    reason: "对方要求绕过原平台付款，可能影响交易保障。",
    level: "high",
    urgent: true,
  },
  {
    pattern: /(?:安装|打开|开启|下载).{0,14}(?:屏幕共享|远程控制|远程协助)|(?:屏幕共享|远程控制).{0,14}(?:验证码|银行卡|支付|转账)/,
    reason: "有人要求共享屏幕或远程操作，可能暴露交易和身份信息。",
    level: "high",
    urgent: true,
  },
  {
    pattern: /(?:带单|刷单|返利|返现).{0,14}(?:垫付|交钱|保证金|转账)|(?:垫付|充值).{0,12}(?:刷单|做任务|返利|返现)|(?:高回报|高收益|稳赚不赔).{0,14}(?:保本|无风险|零风险|打款|入金)/,
    reason: "收益承诺同时伴随垫付、入金或保本保证，需要核实。",
    level: "high",
    urgent: true,
  },
  {
    pattern: /(?:点击|打开|访问).{0,32}(?:链接|https?:\/\/).{0,28}(?:身份核验|登录|冻结|认证|付款|领)/i,
    reason: "来历待核实的链接要求登录、核验或支付。",
    level: "medium",
  },
];

const RISK_RANK: Record<RiskLevel, number> = { low: 0, medium: 1, high: 2, critical: 3 };

export function assessCaseRisk(description: string) {
  const text = description.normalize("NFKC");
  const clauses = description.split(/[。！？；;!?\r\n]+|[，,](?![0-9])/).map((part) => part.trim());
  const evidence: NonNullable<AnalysisResult["evidence"]> = [];
  let level: RiskLevel = "low";
  let urgent = false;

  for (const signal of SIGNALS) {
    const quote = clauses.find((clause) => (
      !/(?:不要|切勿|请勿|不应|无需|不必|不需要|不会|不要求|未要求|没要求|别)[\s\S]{0,10}(?:发|给|告知|告诉|点|提供|索要|转|交|缴|安装|共享)/.test(clause)
      && signal.pattern.test(clause.normalize("NFKC"))
    ));
    if (!quote) continue;
    evidence.push({ quote: quote.slice(0, 220), reason: signal.reason });
    if (RISK_RANK[signal.level] > RISK_RANK[level]) level = signal.level;
    if (signal.urgent) urgent = true;
  }

  const alreadyPaid = /(?:已经?|刚刚|此前|后来|先后|刚才|我已|我)(?:给.{0,10})?(?:向.{0,10})?(?:向对方|给对方)?(?:转账|转了|汇款|汇了|付款|付了|支付了|打款|打了|交了)|(?:被骗了|被盗刷|损失了|转账成功)/.test(text);
  if (alreadyPaid) {
    const loss = clauses.find((clause) => /(?:被骗了|被盗刷|转账.{0,14}(?:拉黑|失联))/.test(clause) && !/(?:没|没有|未)(?:有)?(?:被)?(?:骗|盗刷)/.test(clause));
    if (loss) {
      urgent = true;
      evidence.push({ quote: loss.slice(0, 220), reason: "材料提及可能已发生资金损失，需要尽快通过官方渠道处理。" });
    }
    if (urgent) level = "critical";
  }
  const assessment = evidence.length ? "signals" : text.trim().length < 20 ? "insufficient" : "unconfirmed";

  return { level, urgent, alreadyPaid, assessment, evidence } as const;
}

export function extractCaseFacts(text: string): NonNullable<AnalysisResult["extracted_facts"]> {
  const facts: NonNullable<AnalysisResult["extracted_facts"]> = [];
  const matches = text.matchAll(/(?:人民币\s*|[¥￥]\s*)?(?:\d{1,3}(?:[,，]\d{3})+|\d+)(?:[.．]\d+)?\s*[万萬]?[元块塊]|(?:人民币\s*|[¥￥]\s*)(?:\d{1,3}(?:[,，]\d{3})+|\d+)(?:[.．]\d+)?|\d+(?:[.．]\d+)?\s*[万萬](?=\s|[，。；、元]|$)/g);
  for (const match of matches) {
    const quote = match[0].trim();
    const unit = /[万萬]/.test(quote) ? "万元" : "元";
    const amount = quote.replace(/[,，]/g, "").replace("．", ".").match(/\d+(?:\.\d+)?/)?.[0];
    if (!amount || !Number.isFinite(Number(amount))) continue;
    const value = Number(amount).toLocaleString("zh-CN", { maximumFractionDigits: 8 }) + unit;
    if (!facts.some((fact) => fact.value === value)) facts.push({ label: "金额", value, quote });
    if (facts.length >= 6) break;
  }
  const dates = text.match(/(?:\d{4}[年/-])?\d{1,2}月\d{1,2}[日号]?|\d{4}[-/]\d{1,2}[-/]\d{1,2}|今天|昨天|前天|上周|上个月/g) ?? [];
  for (const date of Array.from(new Set(dates)).slice(0, 5)) facts.push({ label: "时间", value: date, quote: date });
  const platforms = ["淘宝", "天猫", "京东", "拼多多", "闲鱼", "抖音", "快手", "小红书", "微信", "支付宝", "美团", "携程", "苹果", "App Store"];
  for (const platform of platforms) {
    if (text.includes(platform)) facts.push({ label: "平台或支付方式", value: platform, quote: platform });
  }
  return facts.slice(0, 12);
}

const CONSUMER_LAW = {
  title: "《消费者权益保护法》第二十五条",
  url: "https://www.samr.gov.cn/zt/ndzt/2019n/bjspjsqjxcjwljxyjsckpxc/zcfg/art/2023/art_5004b2b0f4154c76acfca499fe9c737a.html",
  effectiveDate: "2014-03-15",
  note: "网络等方式购买商品时，核对签收日期、商品完好程度、定制等例外及商家另行承诺。",
};

const COMPLAINT_RULE = {
  title: "《市场监督管理投诉举报处理办法》",
  url: "https://www.samr.gov.cn/zw/zfxxgk/fdzdgknr/fgs/art/2026/art_e4d03a20c0fd49769e408c7bf3791ff5.html",
  effectiveDate: "2026-04-15",
  note: "投诉需准备投诉人联系方式、被投诉方名称与地址、具体请求和事实依据。举报用于反映涉嫌违法线索。",
};

const RENEWAL_RULE = {
  title: "《消费者权益保护法实施条例》第十条",
  url: "https://app.www.gov.cn/govdata/gov/202403/19/513111/article.html",
  effectiveDate: "2024-07-01",
  note: "核对接受服务前、自动续费前的显著提示。分别整理关闭续费和已扣费用的处理诉求。",
};

export function referencesFor(taskType: string): NonNullable<AnalysisResult["references"]> {
  if (taskType === "refund_request") return [CONSUMER_LAW, COMPLAINT_RULE];
  if (taskType === "complaint") return [COMPLAINT_RULE];
  if (taskType === "subscription_cancel") return [RENEWAL_RULE, COMPLAINT_RULE];
  return [];
}

export function renewalNextSteps(text: string): string[] {
  const lower = text.toLowerCase();
  const steps = lower.includes("app store") || /苹果订阅|apple id|苹果扣款/i.test(text)
    ? ["在 iPhone 或 iPad 上，打开「设置」，点您的姓名，再点「订阅」。找到对应项目后取消。"]
    : text.includes("支付宝") ? ["打开支付宝的「我的」，进「设置」和「支付设置」。在「免密支付／自动扣款」里找到这项服务并关闭。"]
    : text.includes("微信") ? ["在微信支付的支付管理中核对自动续费或扣费服务，找到对应项目后关闭。"]
    : ["打开这笔扣款的账单详情，记下收款方、服务名称和交易单号。认不出收款方时，把单号提供给支付平台的官方客服，请他们帮忙查询。", "在收款商家或支付应用里找到自动续费，选中那项服务并关闭。"];
  return [
    ...steps,
    "保存关闭成功的页面，再打开这项服务，确认是否还显示下一次扣款。",
    "如果还想退回已经扣的钱，打开那笔扣款记录，联系服务商说明原因，留好答复和工单号。",
  ];
}
