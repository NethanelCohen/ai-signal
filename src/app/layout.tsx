import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "AI Signal — מדריך העבודה המעשי ל־AI", template: "%s · AI Signal" },
  description: "מה חדש השבוע ב־AI, מדריכים מעשיים מאומתים, דירוג כלים לפי משימה וארכיון מלא — בעברית.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#faf9f6" };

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
          </div>
        </header>
        <main id="main" className="container" tabIndex={-1}>
          {children}
        </main>
      </body>
    </html>
  );
}
