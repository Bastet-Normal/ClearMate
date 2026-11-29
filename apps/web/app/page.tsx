import Link from "next/link";
import { BookOpen, ShieldCheck } from "lucide-react";
import { AnalysisWorkbench } from "@/components/features/analysis-workbench";

export default function HomePage() {
  return (
    <div className="workspace-page care-page">
      <AnalysisWorkbench resources={
        <nav className="care-resources" aria-label="更多消费帮助">
          <Link href="/self-check"><ShieldCheck aria-hidden="true" /> 风险自检</Link>
          <Link href="/avoid-pit"><BookOpen aria-hidden="true" /> 消费避坑指南</Link>
        </nav>
      } />
    </div>
  );
}
