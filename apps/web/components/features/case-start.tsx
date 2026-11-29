import {
  BookOpen, Camera, ChevronRight, CircleHelp, CreditCard, FileText, MessageCircle,
  KeyRound, MessagesSquare, PackageCheck, PencilLine, Phone, ShieldAlert, Truck, Wallet,
} from "lucide-react";
import { renewalNextSteps } from "@/lib/case-guidance";
import type { AnalysisResult, TaskType } from "@/types";

export type QuickGuide = Partial<Pick<AnalysisResult, "suggested_actions" | "summary" | "risk_level" | "assessment" | "help_channels" | "counter_scripts" | "evidence_checklist" | "templates">> & {
  name?: string;
};

interface Props {
  type: TaskType;
  disabled: boolean;
  photoDisabled: boolean;
  onGuide: (guide: QuickGuide) => void;
  onPhoto: () => void;
  onFile: () => void;
  onWrite: () => void;
}

const REFUND = [
  {
    label: "我还没申请",
    description: "在订单里申请退货",
    icon: PackageCheck,
    guide: {
      name: "退货退款 · 还没申请",
      counter_scripts: ["您好，我想给这笔订单申请退货。请告诉我在哪里提交申请、需要哪些照片，以及退回商品的方式。"],
      evidence_checklist: ["订单详情和签收日期", "商品有问题的部位，可以拍一张近照", "提交售后申请后的页面"],
      suggested_actions: [
        "打开购物平台，在订单里找到这件商品，点「申请售后」或「退货退款」。",
        "看看签收日期和退货条件。写清楚为什么要退，需要时附上商品照片。",
        "保留订单和售后记录，按平台给出的地址及方式寄回。",
      ],
    },
  },
  {
    label: "商家不同意退",
    description: "留好回复，找平台",
    icon: MessagesSquare,
    guide: {
      name: "退货退款 · 商家不同意退",
      counter_scripts: ["平台客服您好，商家拒绝了这笔订单的退货申请。我可以提供订单和双方的聊天记录，请帮我核实拒绝的理由，并告诉我处理结果在哪里看。"],
      evidence_checklist: ["这笔订单的详情页", "商家拒绝退货的完整回复", "您向平台反映后收到的工单编号"],
      suggested_actions: [
        "先截下商家拒绝退款的回复，再打开这笔订单，在售后页面找平台客服。",
        "把订单、商品问题和商家拒绝的理由发给平台客服，说清楚您想退货退款。",
        "把平台的处理答复也存下来。协商仍无结果时，可以查看下方求助渠道。",
      ],
    },
  },
  {
    label: "已经寄回，等退款",
    description: "查退件签收和退款进度",
    icon: Truck,
    guide: {
      name: "退货退款 · 已经寄回",
      suggested_actions: [
        "打开退货订单，核对退件单号，看物流是否显示签收。",
        "回到售后详情，查看退款状态和预计处理时间。如果已退款，再到原支付账户核对到账记录。",
        "退件已签收，超过页面提示的时间仍没退款，可以把单号和签收记录发给平台客服，请对方查进度。",
      ],
      counter_scripts: ["您好，这笔订单我已寄回，退件单号可以提供。请帮我查一下退件是否签收、退款办到哪一步，以及我该在什么时候再来查看。"],
      evidence_checklist: ["退件单号和物流签收记录", "售后页面的退款状态和预计时间", "原支付账户的退款记录（如已到账）"],
    },
  },
];

const PAYMENT_SOURCES = [
  { label: "微信支付", icon: MessageCircle, query: "微信" },
  { label: "支付宝", icon: Wallet, query: "支付宝", help: {
    name: "支付宝服务中心", contact: "", desc: "查看关闭免密支付或自动扣款的图文步骤。",
    url: "https://cschannel.alipay.com/mobile/helpDetail.htm?help_id=201602052261",
  } },
  { label: "苹果订阅", icon: CreditCard, query: "苹果订阅", help: {
    name: "Apple 官方支持", contact: "", desc: "按设备查看怎么取消，也可以查找退款入口。",
    url: "https://support.apple.com/zh-cn/billing",
  } },
  { label: "不清楚", icon: CircleHelp, query: "" },
].map(({ label, icon, query, help }) => ({
  label, icon,
  guide: {
    name: `自动续费 · ${query ? label : "扣款来源不清楚"}`,
    suggested_actions: renewalNextSteps(query),
    help_channels: help ? [help] : undefined,
    counter_scripts: query ? undefined : ["您好，我在账单里看到一笔扣款。请帮我核对收款方、服务名称和订单号，我想先弄清是哪项服务扣的钱。"],
  },
}));

const FRAUD_HARM: QuickGuide = {
  name: "可疑消息 · 已经转过钱",
  summary: "请从平时使用的银行或支付应用联系官方客服。",
  risk_level: "critical", assessment: "signals",
  suggested_actions: [
    "马上停止转账和联系对方。在中国大陆，如果怀疑自己被骗，请立即拨打 110 报警。",
    "联系银行或支付平台，说明转账时间、金额和收款账户，请客服协助紧急止付。",
    "留好转账回执、聊天记录和对方账号，按警方指引提交。",
  ],
  counter_scripts: ["联系银行或支付平台时可以说：“我刚转了一笔钱，怀疑遇到诈骗。我能提供转账时间、金额和交易单号，请帮我核查这笔交易能否紧急止付。”"],
  evidence_checklist: ["转账回执上的时间、金额、交易单号", "对方账号和聊天记录", "银行或支付平台的受理记录"],
  templates: [{
    title: "向银行或警方说明经过",
    content: "联系我的人自称：[对方身份]\n转账时间：[日期]\n转账金额：[金额]\n交易单号：[订单号]\n事情经过：[请填写确认过的事实]\n我可以提供转账回执和聊天记录。",
  }],
  help_channels: [
    { name: "报警", contact: "110", desc: "在中国大陆，遇到疑似诈骗并已转账，可拨打 110。" },
    { name: "警方处置指引", contact: "", desc: "上海警方说明被骗后的报案和留证步骤。", url: "https://www.shanghai.gov.cn/nw31406/20250527/ab65c2b8613447a9bcd8535363369efd.html" },
  ],
};

const FRAUD_CODE: QuickGuide = {
  name: "可疑消息 · 给过验证码",
  summary: "从验证码短信上确认是哪家机构，通过它的官方应用或客服电话处理。",
  risk_level: "high", assessment: "signals",
  suggested_actions: [
    "停止与对方联系。自己打开相关机构的官方应用，告诉客服验证码已经泄露，请协助保护账户。",
    "核对最近的登录和交易记录。发现陌生交易，立即联系银行或支付平台。在中国大陆，怀疑被骗可拨打 110。",
    "留好短信时间、发送方和客服受理记录。给家人看截图时遮住验证码。",
  ],
  counter_scripts: ["联系官方客服时可以说：“我把刚收到的验证码告诉了别人。请帮我查一下账户有没有异常登录或交易，以及现在需要采取哪些保护措施。”"],
  evidence_checklist: ["收到短信的时间和发送方", "陌生登录或交易的记录（如有）", "官方客服的回复或受理编号"],
  help_channels: [{ name: "报警", contact: "110", desc: "在中国大陆，发现疑似诈骗或资金损失时可报警。" }],
};

const FRAUD_VERIFY: QuickGuide = {
  name: "可疑消息 · 核实来源",
  counter_scripts: ["自己打开官方应用，问客服：“有人以你们的名义联系我。请帮我查一下，我的账户里有没有这项通知或订单？”"],
  suggested_actions: [
    "先不要点击对方发的链接。自己打开官方应用，或用平时保存的号码联系对方核实。",
    "留好聊天记录，也可以把可疑消息贴进来，看看哪些地方需要核实。",
  ],
};

const DOCUMENT_GUIDE = {
  suggested_actions: [
    "先标出看不懂的那一笔，核对金额、收费方和扣款或付款日期。",
    "看看有没有重复收费、自动续费或额外费用。合同还可以核对取消、退款和违约条款。",
    "把有疑问的地方发给收费方，要求对方把解释写下来，留一份记录。",
  ],
};

export function CaseStart({ type, disabled, photoDisabled, onGuide, onPhoto, onFile, onWrite }: Props) {
  switch (type) {
    case "refund_request":
      return (
        <div className="case-start-options refund-start">
          {REFUND.map(({ label, description, icon: Icon, guide }) => (
            <button type="button" className="refund-option" key={label} disabled={disabled} onClick={() => onGuide(guide)}>
              <span className="start-icon"><Icon aria-hidden="true" /></span>
              <span><strong>{label}</strong><small>{description}</small></span>
              <ChevronRight className="start-caret" aria-hidden="true" />
            </button>
          ))}
        </div>
      );

    case "subscription_cancel":
      return (
        <div className="case-start-options renewal-start">
          {PAYMENT_SOURCES.map(({ label, icon: Icon, guide }) => (
            <button type="button" className="renewal-option" key={label} disabled={disabled} onClick={() => onGuide(guide)}>
              <span className="start-icon"><Icon aria-hidden="true" /></span>
              <strong>{label}</strong>
              <ChevronRight className="start-caret" aria-hidden="true" />
            </button>
          ))}
        </div>
      );

    case "scam_check":
      return (
        <div className="case-start-options fraud-start">
          <button type="button" className="fraud-urgent" disabled={disabled} onClick={() => onGuide(FRAUD_HARM)}>
            <span className="start-icon"><Phone aria-hidden="true" /></span>
            <span><strong>已经转过钱</strong><small>现在就处理</small></span>
            <ChevronRight className="start-caret" aria-hidden="true" />
          </button>
          <button type="button" className="fraud-verify" disabled={disabled} onClick={() => onGuide(FRAUD_CODE)}>
            <span className="start-icon"><KeyRound aria-hidden="true" /></span>
            <span><strong>给过验证码</strong><small>联系官方客服保护账户</small></span>
            <ChevronRight className="start-caret" aria-hidden="true" />
          </button>
          <button type="button" className="fraud-verify" disabled={disabled} onClick={() => onGuide(FRAUD_VERIFY)}>
            <span className="start-icon"><ShieldAlert aria-hidden="true" /></span>
            <strong>看看怎么核实消息</strong>
            <ChevronRight className="start-caret" aria-hidden="true" />
          </button>
        </div>
      );

    case "document_review":
    case "bill_check":
      return (
        <div className="case-start-options document-start">
          <button type="button" className="document-option" disabled={disabled} onClick={onFile}>
            <span className="start-icon"><FileText aria-hidden="true" /></span>
            <span><strong>选文件</strong><small>PDF 或文字文件</small></span>
          </button>
          <button type="button" className="document-option" disabled={photoDisabled} onClick={onPhoto}>
            <span className="start-icon"><Camera aria-hidden="true" /></span>
            <span><strong>拍照或选截图</strong><small>拍有疑问的那一页</small></span>
          </button>
          <button type="button" className="care-text-button" disabled={disabled} onClick={() => onGuide(DOCUMENT_GUIDE)}>
            <BookOpen aria-hidden="true" /> 看看应该核对哪里
          </button>
        </div>
      );

    default:
      return (
        <div className="case-start-options generic-start">
          <button type="button" className="workspace-primary care-primary" disabled={disabled} onClick={onWrite}>
            <PencilLine aria-hidden="true" /> 说说事情经过
          </button>
          <button type="button" className="care-text-button" disabled={disabled} onClick={() => onGuide({})}>
            看看可以怎么做
          </button>
        </div>
      );
  }
}
