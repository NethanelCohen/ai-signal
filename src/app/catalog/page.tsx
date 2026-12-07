import type { Metadata } from "next";
import { Suspense } from "react";
import { ToolList } from "@/components/ToolList";
import { Loading, RequireDb } from "@/components/States";
import { getDirectory } from "@/lib/queries";
import { CATEGORY_LABEL } from "@/lib/content-schema";

export const metadata: Metadata = { title: "כל הכלים" };

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || "";

export default function AllToolsPage({ searchParams }: { searchParams: SP }) {
  return (
    <>
      <h1>כל הכלים</h1>
      <RequireDb>
        <Suspense fallback={<Loading label="טוען כלים…" />}>
          <List searchParams={searchParams} />
        </Suspense>
      </RequireDb>
    </>
  );
}

async function List({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const { tools, tasks } = await getDirectory();
  // older links used ?tag=; treat it as a search term
  const q = (one(sp.q) || one(sp.tag)).slice(0, 100);
  const category = one(sp.category);
  return (
    <ToolList
      tools={tools}
      tasks={tasks}
      categoryLabels={CATEGORY_LABEL}
      initialQ={q}
      initialCategory={tools.some((t) => t.category === category) ? category : ""}
    />
  );
}
