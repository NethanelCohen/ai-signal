import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CapGuide } from "@/components/CapGuide";
import { CatBadge } from "@/components/CapTile";
import { Icon } from "@/components/Icon";
import { getCapability, liveCapabilities } from "@/lib/capabilities";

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

      <CapGuide slug={c.slug} title={c.title} guide={c.guide} />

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


    </article>
  );
}
