"use client";

import { useState, useEffect, useRef } from "react";
import { Volume2, VolumeX, ChevronRight, ChevronDown, Search, Copy, AlertTriangle, Drama, Camera, MessageSquare, Phone } from "lucide-react";
import Link from "next/link";
import { searchCategoryRisks, type CategoryRisk } from "@/lib/category-risks";
import { safeGetItem } from "@/lib/client-storage";
import { useToast } from "@/components/ui/toast";
import { SectionCard } from "@/components/ui/section-card";
import { CaseBack } from "@/components/ui/case-back";

const HOT_KEYWORDS = ["一口价黄金", "网购退款", "租房押金", "网贷解冻", "医美贷款", "投资理财", "外卖赔付", "跟团旅游", "网络培训"];

export default function AvoidPitPage() {
  const [query, setQuery]               = useState("");
  const [results, setResults]           = useState<CategoryRisk[]>([]);
  const [topicsOpen, setTopicsOpen] = useState(true);
  const guideHeading = useRef<HTMLHeadingElement>(null);
  const [searched, setSearched]         = useState(false);
  const [playingTitle, setPlayingTitle] = useState<string | null>(null);
  const { toast } = useToast();

  useEffect(() => {
    document.title = "消费避坑指南 - ClearMate";
    return () => { window.speechSynthesis?.cancel(); };
  }, []);

  useEffect(() => {
    window.speechSynthesis?.cancel(); setPlayingTitle(null);
  }, [query]);

  function speak(cat: CategoryRisk) {
    if (!window.speechSynthesis) { toast.error("当前浏览器不支持朗读"); return; }
    if (playingTitle === cat.title) { window.speechSynthesis.cancel(); setPlayingTitle(null); return; }
    window.speechSynthesis.cancel();

    const isElder = safeGetItem("cm_elder_mode") === "elder";
    const text = `${cat.title}避坑指南。高频风险点：${cat.riskPoints.join("，")}。常见套路：${cat.commonTricks.join("，")}。建议应对：${cat.counterScripts.join("，")}`;
    const utt = new SpeechSynthesisUtterance(text);
    utt.lang = "zh-CN"; utt.rate = isElder ? 0.85 : 1.0;
    utt.onend = utt.onerror = () => setPlayingTitle(null);
    window.speechSynthesis.speak(utt); setPlayingTitle(cat.title);
  }

  function findGuide(term: string) {
    if (!term.trim()) return;
    setQuery(term);
    setResults(searchCategoryRisks(term));
    setTopicsOpen(false);
    setSearched(true);
    requestAnimationFrame(() => guideHeading.current?.focus());
  }

  async function copy(scripts: string[]) {
    try {
      await navigator.clipboard.writeText(scripts.join("\n"));
      toast.success("已复制沟通用语");
    } catch { toast.error("暂时无法复制，可以长按选中文字。"); }
  }

  const guideList = (items: string[]) => (
    <ul className="guide-reading-list">
      {items.map(item => <li key={item}>{item}</li>)}
    </ul>
  );

  return (
    <div className="workspace-page">
      <div className="workspace-shell guide-shell">
        <CaseBack href="/">返回首页</CaseBack>
        <div className="workspace-flow">
          <header className="workspace-intro"><div>
            <h1>消费避坑指南</h1>
            <p>选个话题，或搜索您关心的商品和服务</p>
          </div></header>

          <section className="guide-picker" aria-label="查找消费话题">
            <form className="guide-search" role="search" onSubmit={event => { event.preventDefault(); findGuide(query); }}>
              <label className="guide-search-field">
                <Search aria-hidden="true" />
                <input type="search" aria-label="搜索消费话题" placeholder="搜索商品或服务" value={query}
                  onChange={event => setQuery(event.target.value)} />
              </label>
              <button type="submit" disabled={!query.trim()} className="workspace-primary">查一查</button>
            </form>
            {searched ? <button type="button" className="guide-picker-toggle" aria-expanded={topicsOpen} aria-controls="guide-topics"
              onClick={() => setTopicsOpen(!topicsOpen)}>换个话题 <ChevronDown aria-hidden="true" /></button>
              : <h2 className="journal-section-heading">常见话题</h2>}
            <div id="guide-topics" className="guide-topics" hidden={!topicsOpen}>
              {HOT_KEYWORDS.map(kw => (
                <button type="button" key={kw} onClick={() => findGuide(kw)}>{kw}<ChevronRight aria-hidden="true" /></button>
              ))}
            </div>
          </section>

          {/* No results */}
          {searched && results.length === 0 && (
            <div className="workspace-panel case-list-empty">
              <Search aria-hidden="true" />
              <div className="space-y-1">
                <h2 ref={guideHeading} tabIndex={-1} className="workspace-section-title">没找到这个话题</h2>
                <p className="text-sm text-fg-muted">可以换个短一些的词，或说说您遇到的事。</p>
              </div>
              <Link href="/tasks/new?type=scam_check" className="workspace-primary inline-flex">
                说说我的情况
              </Link>
            </div>
          )}

          {/* Results */}
          {results.map((cat, index) => (
            <article key={cat.title} className="guide-article">
              <header className="guide-article-header">
                <h2 tabIndex={-1} ref={index === 0 ? guideHeading : undefined} className="workspace-section-title">{cat.title}</h2>
                <button type="button" onClick={() => speak(cat)} className="care-text-button" aria-pressed={playingTitle === cat.title}>
                  {playingTitle === cat.title ? <VolumeX aria-hidden="true" /> : <Volume2 aria-hidden="true" />}
                  {playingTitle === cat.title ? "停止播放" : "读给我听"}
                </button>
              </header>

              <div className="guide-sections">
                <SectionCard title="先留意这些情况" icon={AlertTriangle} color="amber">
                  {guideList(cat.riskPoints)}
                </SectionCard>

                <SectionCard title="常见套路" icon={Drama} defaultOpen={false}>
                  {guideList(cat.commonTricks)}
                </SectionCard>

                <SectionCard title="哪些记录要留好" icon={Camera} color="slate" defaultOpen={false}>
                  {guideList(cat.evidenceTips)}
                </SectionCard>

                <SectionCard title="可以这样说" icon={MessageSquare}
                  headerExtra={
                    <button onClick={() => copy(cat.counterScripts)} className="care-text-button guide-copy">
                      <Copy className="h-3 w-3" /> 复制这些话
                    </button>
                  }
                >
                  {guideList(cat.counterScripts)}
                </SectionCard>
              </div>

              {/* Channels */}
              {cat.relatedHelp.length > 0 && (
                <section className="guide-contacts" aria-label="求助渠道">
                  <h3 className="journal-section-heading">可以找谁帮忙</h3>
                  <ul>
                    {cat.relatedHelp.map(h => (
                      <li key={h.name}>
                        <span>{h.name}</span>
                        {/^\d+$/.test(h.contact) ? (
                          <a href={`tel:${h.contact}`} className="care-text-button" aria-label={`拨打${h.name} ${h.contact}`}>
                            <Phone aria-hidden="true" /> {h.contact}
                          </a>
                        ) : <span>{h.contact}</span>}
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              <Link href="/tasks/new?type=scam_check" className="workspace-primary">
                说说我的情况 <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
}
