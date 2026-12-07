import type { Metadata } from "next";
import { Suspense } from "react";
import { IdeaPlanner } from "@/components/IdeaPlanner";
import { Loading, RequireDb } from "@/components/States";
import { getDirectory } from "@/lib/queries";

export const metadata: Metadata = { title: "תוכנית אישית" };

export default function IdeaPage() {
  return (
    <div className="idea-page">
      <h1>תוכנית אישית לרעיון שלכם</h1>
      <RequireDb>
        <Suspense fallback={<Loading label="טוען…" />}>
          <Planner />
        </Suspense>
      </RequireDb>
    </div>
  );
}

async function Planner() {
  const { tools, tasks } = await getDirectory();
  return <IdeaPlanner tools={tools} tasks={tasks} />;
}
