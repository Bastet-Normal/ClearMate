import type { Metadata } from "next";
import { ThemeProvider } from "@/lib/use-theme";
import { Header } from "@/components/layout/header";
import { ElderModeProvider } from "@/components/layout/elder-mode-provider";
import { AuthProvider } from "@/components/layout/auth-provider";
import { ConfirmProvider } from "@/components/ui/confirm";
import { ToastProvider } from "@/components/ui/toast";
import "./globals.css";
import "./care.css";

export const metadata: Metadata = {
  title: "ClearMate",
  description: "整理网购售后、自动续费和可疑消息的材料，核对证据，准备下一步行动。",
  keywords: "消费维权, AI助手, 防诈骗, 退款投诉, 合同分析, 风险自检",
  openGraph: {
    title: "ClearMate",
    description: "在设备上整理消费事项、沟通材料和处理进展。",
    type: "website",
  },
};

// Theme init script — runs before React hydration to avoid flash
const themeScript = `
  (function() {
    try {
      var theme = localStorage.getItem('cm_theme') || 'system';
      var resolved = theme === 'system'
        ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
        : theme;
      if (resolved === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
    } catch(e) {}
  })();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN" className="scroll-smooth" suppressHydrationWarning data-scroll-behavior="smooth">
      <head>
        {/* Inline theme script to prevent FOUC */}
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-screen flex flex-col font-sans transition-colors duration-300" style={{ background: "rgb(var(--bg-0))", color: "rgb(var(--fg-primary))" }}>
        <ThemeProvider>
          <ElderModeProvider>
            <AuthProvider>
              <ToastProvider>
                <ConfirmProvider>
                  <div className="app-shell">
                    <a className="site-skip" href="#main-content">跳到主要内容</a>
                    <Header />
                    <main id="main-content" tabIndex={-1}>{children}</main>
                  </div>
                </ConfirmProvider>
              </ToastProvider>
            </AuthProvider>
          </ElderModeProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
