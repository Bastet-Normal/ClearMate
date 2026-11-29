import type { CaseFacts } from "@/types";
import type { LocalProfile } from "./workspace-schema";

export function fillTemplate(content: string, facts?: CaseFacts, profile?: LocalProfile): string {
  const values: Record<string, string | undefined> = {
    "你的姓名": profile?.real_name,
    "手机号": profile?.phone,
    "商家名称/平台名称": [facts?.merchant, facts?.platform].filter(Boolean).join(" / "),
    "商家名称": facts?.merchant,
    "服务名称": facts?.merchant,
    "支付方式/服务商": [facts?.platform, facts?.merchant].filter(Boolean).join(" / "),
    "金额": facts?.amount,
    "日期": facts?.date,
    "订单号": facts?.order,
    "请填写确认过的事实": facts?.description,
    "按时间整理购买、收货与协商事实": facts?.description,
    "退款、换货、补发或其他具体要求": facts?.request,
    "填写希望解决的问题和金额（如有）": facts?.request,
    "确认关闭续费。如需退款，请写明希望处理的扣款和原因": facts?.request,
  };
  return content.replace(/\[([^\]]+)\]/g, (placeholder, label: string) => values[label]?.trim() || placeholder);
}
