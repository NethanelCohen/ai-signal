import Link from "next/link";
import { Suspense } from "react";
import { ContinueList } from "@/components/ContinueList";
import { DashboardSearch } from "@/components/DashboardSearch";
import { ToolCard } from "@/components/ToolCard";
import { Loading, RequireDb } from "@/components/States";
import { getDirectory, getOpenCounts } from "@/lib/queries";
import { pickTopTools } from "@/lib/tools";

export default function Dashboard() {
  return (
    <div className="dashboard">
      <section className="hero" aria-labelledby="q-h">
        <div className="hero-signal" aria-hidden="true" />
        <h1 id="q-h">מה אתה רוצה לעשות עכשיו?</h1>
        <RequireDb>
          <Suspense fallback={<Loading label="טוען…" />}>
            <Search />
          </Suspense>
        </RequireDb>
      </section>

      <RequireDb>
        <Suspense fallback={<Loading label="טוען כלים…" />}>
          <TopTools />
        </Suspense>
      </RequireDb>

      <section className="dash-section" aria-labelledby="cont-h">
        <h2 id="cont-h">המשך מאיפה שעצרת</h2>
        <ContinueList />
      </section>
    </div>
  );
}

async function Search() {
  const { tools, tasks } = await getDirectory();
  return <DashboardSearch tools={tools} tasks={tasks} />;
}

async function TopTools() {
  const [{ tools }, opens] = await Promise.all([getDirectory(), getOpenCounts()]);
  const top = pickTopTools(tools, opens, 5);
  return (
    <section className="dash-section" aria-labelledby="top-h" data-basis={top.basis}>
      <div className="section-head">
        <h2 id="top-h">{top.basis === "opens" ? "הכלים שנפתחו הכי הרבה באתר" : "5 כלים מומלצים להתחלה"}</h2>
        <Link href="/catalog" className="more-link">
          לכל הכלים ←
        </Link>
      </div>
      <ol className="top-list">
        {top.tools.map((t, i) => (
          <li key={t.slug}>
            <span className="top-rank" aria-hidden="true">
              {i + 1}
            </span>
            <ToolCard tool={t} index={i} meta={top.basis === "opens" && "opens" in t ? `${t.opens} פתיחות השבוע` : undefined} />
          </li>
        ))}
      </ol>
    </section>
  );
}
