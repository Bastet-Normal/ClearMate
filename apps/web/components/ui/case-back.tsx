import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

type Props = { children: ReactNode } & (
  | { href: string; onClick?: never; disabled?: never }
  | { href?: never; onClick: () => void; disabled?: boolean }
);

export function CaseBack({ children, href, onClick, disabled }: Props) {
  const content = <><ArrowLeft aria-hidden="true" />{children}</>;

  return href !== undefined ? (
    <Link href={href} className="case-back">{content}</Link>
  ) : (
    <button type="button" className="case-back" onClick={onClick} disabled={disabled}>{content}</button>
  );
}
