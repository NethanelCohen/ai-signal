import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CapGuide } from "@/components/CapGuide";
import { CatBadge } from "@/components/CapTile";
import { Icon } from "@/components/Icon";
import { RequireDb } from "@/components/States";
import { getCapability, liveCapabilities } from "@/lib/capabilities";
import { getNewsFor } from "@/lib/queries";
import { formatHeDate } from "@/lib/week";

type Params = Promise<{ slug: string }>;

export function generateStaticParams() {
  return liveCapabilities().map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const c = getCapability((await params).slug);
  return c ? { title: c.title, description: c.hook } : {};
}

const ACCESS = { free: "חינם", paid: "בתשלום", beta: "בטא" } as const;

export default async function CapabilityPage({ params }: { params: Params }) {
  const c = getCapability((await params).slug);
  if (!c) notFound();
  const main = c.where[0];

  return (
    <article className={`cap-page tile-${c.category}`}>
      <Link href="/" className="back-link">
        → כל היכולות
      </Link>

      <header className="cap-hero">
        <CatBadge category={c.category} />
        <h1>{c.title}</h1>
        <p className="lead">{c.hook}</p>
        <div className="cap-cta">
          <a href="#try" className="btn btn-glow">
            <Icon name="play" size={18} /> בואו ננסה · {c.guide.time}
          </a>
          <a href={main.url} target="_blank" rel="noopener noreferrer" className="btn btn-ghost">
            <Icon name="external" size={18} /> פתח את <bdi>{main.name}</bdi>
            <span className="sr-only"> (נפתח בלשונית חדשה)</span>
          </a>
        </div>
        <p className="why-now">
          <span className="dot" aria-hidden="true" /> {c.why_now}{" "}
          <a href={c.sources[0].url} target="_blank" rel="noopener noreferrer">
            מקור
          </a>
        </p>
      </header>

      <section aria-labelledby="uses-h">
        <h2 id="uses-h">למה זה טוב</h2>
        <ul className="uses">
          {c.uses.map((u) => (
            <li key={u.title}>
              <strong>{u.title}</strong>
              <span>{u.example}</span>
            </li>
          ))}
        </ul>
      </section>

      <div className="pros-cons">
        <section aria-labelledby="ben-h">
          <h2 id="ben-h">יתרונות</h2>
          <ul className="ticks">
            {c.benefits.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="lim-h">
          <h2 id="lim-h">שימו לב</h2>
          <ul className="warns">
            {c.limits.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        </section>
      </div>

      <section id="try" className="try" aria-labelledby="try-h">
        <div className="try-head">
          <h2 id="try-h">ננסה יחד</h2>
          <span className="small muted">
            {c.guide.time} · {c.guide.basis === "docs" ? "לפי התיעוד הרשמי" : "לפי דיווחים, טרם אומת בתיעוד"}
          </span>
        </div>
        <CapGuide slug={c.slug} guide={c.guide} />
      </section>

      <section aria-labelledby="where-h">
        <h2 id="where-h">איפה זה זמין</h2>
        <ul className="where">
          {c.where.map((w) => (
            <li key={w.name}>
              <a href={w.url} target="_blank" rel="noopener noreferrer">
                <bdi>{w.name}</bdi>
              </a>
              <span className={`acc acc-${w.access}`}>{ACCESS[w.access]}</span>
              {w.note && <span className="small muted">{w.note}</span>}
            </li>
          ))}
        </ul>
        <p className="small muted">{c.availability}</p>
      </section>

      <RequireDb>
        <Suspense fallback={null}>
          <News keywords={c.keywords} />
        </Suspense>
      </RequireDb>

      <footer className="cap-sources small muted">
        מקורות:{" "}
        {c.sources.map((s, i) => (
          <span key={s.url}>
            {i > 0 && " · "}
            <a href={s.url} target="_blank" rel="noopener noreferrer">
              {s.title}
            </a>{" "}
            (נבדק {formatHeDate(new Date(`${s.checked}T12:00:00Z`))})
          </span>
        ))}
      </footer>
    </article>
  );
}

async function News({ keywords }: { keywords: string[] }) {
  // news is a bonus: never let a DB hiccup break the capability page
  const news = await getNewsFor(keywords, 3).catch(() => []);
  if (!news.length) return null;
  return (
    <section aria-labelledby="news-h">
      <h2 id="news-h">מדברים על זה</h2>
      <ul className="news">
        {news.map((n) => (
          <li key={n.id}>
            <a href={n.canonical_url} target="_blank" rel="noopener noreferrer" dir="auto">
              {n.title_he ?? n.title_original}
            </a>
            <span className="small muted">
              {" "}
              · {n.publisher} · {formatHeDate(n.published_at)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
