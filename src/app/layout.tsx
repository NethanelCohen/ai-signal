import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { NavLinks } from "@/components/NavLinks";
import { FooterStatus } from "@/components/FooterStatus";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "AI Signal — מדריך העבודה המעשי ל־AI", template: "%s · AI Signal" },
  description: "מה חדש השבוע ב־AI, מדריכים מעשיים מאומתים, דירוג כלים לפי משימה וארכיון מלא — בעברית.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0f172a" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="he" dir="rtl">
      <body>
        <a href="#main" className="skip-link">
          דלגו לתוכן
        </a>
        <header className="site-header">
          <div className="container header-inner">
            <Link href="/" className="brand" aria-label="AI Signal — דף הבית">
              <span className="brand-mark" aria-hidden="true">
                ◉
              </span>
              <span dir="ltr">AI Signal</span>
            </Link>
            <NavLinks />
          </div>
        </header>
        <main id="main" className="container" tabIndex={-1}>
          {children}
        </main>
        <footer className="site-footer">
          <div className="container">
            <Suspense fallback={<p className="muted">טוען סטטוס…</p>}>
              <FooterStatus />
            </Suspense>
            <p className="muted small footer-links">
              <Link href="/week">עדכוני השבוע</Link> · <Link href="/rankings">דירוג</Link> · <Link href="/archive">ארכיון</Link> ·{" "}
              <Link href="/about">איך זה עובד</Link>
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
