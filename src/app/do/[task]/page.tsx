import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Icon } from "@/components/Icon";
import { RecommendationCard } from "@/components/RecommendationCard";
import { Empty, Loading, RequireDb } from "@/components/States";
import { getTaskRecommendations } from "@/lib/queries";

export default function TaskPage({ params }: { params: Promise<{ task: string }> }) {
  return (
    <RequireDb>
      <Suspense fallback={<Loading label="מחפש את הכלים המתאימים…" />}>
        <Recommendations params={params} />
      </Suspense>
    </RequireDb>
  );
}

async function Recommendations({ params }: { params: Promise<{ task: string }> }) {
  const { task: id } = await params;
  if (!/^[a-z0-9-]+$/.test(id)) notFound();
  const data = await getTaskRecommendations(id);
  if (!data) notFound();
  const { task, recs, method } = data;
  const top = recs[0];
  const freeAlt = top && top.free_tier.available === "no" ? recs.find((r) => r.free_tier.available !== "no") : undefined;

  return (
    <div className="task-page">
      <nav aria-label="פירורי לחם" className="crumbs">
        <Link href="/">משימות</Link> <span aria-hidden="true">/</span> {task.name}
      </nav>
      <header className="task-head">
        <span className="task-icon big">
          <Icon name={task.icon} size={30} />
        </span>
        <div>
          <h1>{task.name}</h1>
          <p className="lead">{task.description}</p>
        </div>
      </header>
      <p className="muted small">
        {recs.length} המלצות, מסודרות לפי ציון התאמה למשימה (שיטה <span dir="ltr">{method}</span>).{" "}
        <Link href={`/rankings#task-${task.id}`}>איך חושב הציון?</Link>
      </p>
      {freeAlt && (
        <p className="free-alt" role="note">
          <Icon name="check" size={18} /> ההמלצה הראשונה בתשלום. החלופה החינמית: <Link href={`#rec-${freeAlt.slug}`}>{freeAlt.name}</Link>
        </p>
      )}
      {recs.length === 0 ? (
        <Empty title="עדיין אין המלצות מאומתות למשימה הזו.">
          <p className="muted">
            <Link href="/catalog">לקטלוג המלא</Link>
          </p>
        </Empty>
      ) : (
        <div className="rec-list">
          {recs.map((r, i) => (
            <RecommendationCard key={r.slug} rec={r} index={i} />
          ))}
        </div>
      )}
    </div>
  );
}
