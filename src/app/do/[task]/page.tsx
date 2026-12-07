import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { HashFocus } from "@/components/HashFocus";
import { PlanRunner } from "@/components/PlanRunner";
import { ToolCard } from "@/components/ToolCard";
import { Loading, RequireDb } from "@/components/States";
import { getDirectory } from "@/lib/queries";

export const metadata: Metadata = { title: "מסלול משימה" };

export default function TaskPage({ params }: { params: Promise<{ task: string }> }) {
  return (
    <RequireDb>
      <Suspense fallback={<Loading label="מכין את המסלול…" />}>
        <Task params={params} />
      </Suspense>
    </RequireDb>
  );
}

async function Task({ params }: { params: Promise<{ task: string }> }) {
  const { task: id } = await params;
  if (!/^[a-z0-9-]+$/.test(id)) notFound();
  const { tools, tasks } = await getDirectory();
  const task = tasks.find((t) => t.id === id);
  if (!task) notFound();
  const plan = task.plan;

  return (
    <div className="task-page">
      <HashFocus />
      <nav aria-label="פירורי לחם" className="crumbs">
        <Link href="/">משימה</Link> <span aria-hidden="true">/</span> {task.name}
      </nav>
      <h1>{task.name}</h1>
      {plan ? (
        <PlanRunner task={{ ...task, plan }} tools={tools} />
      ) : (
        <div className="tool-grid">
          {task.picks.map((p, i) => {
            const tool = tools.find((t) => t.slug === p.slug);
            return tool ? <ToolCard key={p.slug} id={`rec-${p.slug}`} tool={tool} reason={p.why} task={{ id: task.id, name: task.name }} index={i} headingLevel={2} /> : null;
          })}
        </div>
      )}
    </div>
  );
}
