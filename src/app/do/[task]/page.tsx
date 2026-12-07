import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { HashFocus } from "@/components/HashFocus";
import { ToolCard } from "@/components/ToolCard";
import { Empty, Loading, RequireDb } from "@/components/States";
import { getDirectory, getRankings } from "@/lib/queries";

export default function TaskPage({ params }: { params: Promise<{ task: string }> }) {
  return (
    <RequireDb>
      <Suspense fallback={<Loading label="מחפש כלים מתאימים…" />}>
        <Recommendations params={params} />
      </Suspense>
    </RequireDb>
  );
}

async function Recommendations({ params }: { params: Promise<{ task: string }> }) {
  const { task: id } = await params;
  if (!/^[a-z0-9-]+$/.test(id)) notFound();
  const [{ tools, tasks }, rankings] = await Promise.all([getDirectory(), getRankings()]);
  const task = tasks.find((t) => t.id === id);
  if (!task) notFound();
  const ranked = rankings.tasks.find((t) => t.id === id)?.tools ?? [];
  const recs = task.picks.flatMap((p) => {
    const tool = tools.find((t) => t.slug === p.slug);
    return tool ? [{ tool, why: p.why, score: ranked.find((r) => r.slug === p.slug)?.total ?? null }] : [];
  });
  const freeAlt = recs[0]?.tool.free === "no" ? recs.find((r) => r.tool.free !== "no") : undefined;

  return (
    <div className="task-page">
      <HashFocus />
      <nav aria-label="פירורי לחם" className="crumbs">
        <Link href="/">דאשבורד</Link> <span aria-hidden="true">/</span> {task.name}
      </nav>
      <h1>{task.name}</h1>
      {freeAlt && (
        <p className="free-alt" role="note">
          ההמלצה הראשונה בתשלום. חלופה חינמית: <Link href={`#rec-${freeAlt.tool.slug}`}>{freeAlt.tool.name}</Link>
        </p>
      )}
      {recs.length === 0 ? (
        <Empty title="עדיין אין כלים מאומתים למשימה הזו.">
          <p className="muted">
            <Link href="/catalog">לכל הכלים</Link>
          </p>
        </Empty>
      ) : (
        <ol className="top-list">
          {recs.map((r, i) => (
            <li key={r.tool.slug}>
              <span className="top-rank" aria-hidden="true">
                {i + 1}
              </span>
              <ToolCard
                id={`rec-${r.tool.slug}`}
                tool={r.tool}
                reason={r.why}
                task={{ id: task.id, name: task.name }}
                index={i}
                headingLevel={2}
                meta={
                  r.score !== null ? (
                    <Link href={`/rankings#task-${task.id}`} className="score-pill" aria-label={`ציון התאמה ${Math.round(r.score)} מתוך 100, איך חושב`}>
                      {Math.round(r.score)}
                    </Link>
                  ) : (
                    <span className="badge badge-muted">טרם דורג</span>
                  )
                }
              />
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
