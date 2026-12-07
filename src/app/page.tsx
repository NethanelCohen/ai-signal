import { Suspense } from "react";
import { CapabilityBoard } from "@/components/CapabilityBoard";
import { Loading, RequireDb } from "@/components/States";
import { CATEGORY_LABEL } from "@/lib/content-schema";
import { getDirectory } from "@/lib/queries";
import type { BoardFilter } from "@/lib/tools";

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || "";

export default function Dashboard({ searchParams }: { searchParams: SP }) {
  return (
    <>
      <h1 className="sr-only">דאשבורד</h1>
      <RequireDb>
        <Suspense fallback={<Loading label="טוען…" />}>
          <Board searchParams={searchParams} />
        </Suspense>
      </RequireDb>
    </>
  );
}

async function Board({ searchParams }: { searchParams: SP }) {
  const [sp, { tools }] = await Promise.all([searchParams, getDirectory()]);
  const f = one(sp.filter);
  const category = one(sp.category);
  return (
    <CapabilityBoard
      tools={tools}
      categoryLabels={CATEGORY_LABEL}
      initial={{
        q: one(sp.q).slice(0, 100),
        filter: (["new", "free"].includes(f) ? f : "all") as BoardFilter,
        category: tools.some((t) => t.category === category) ? category : "",
      }}
    />
  );
}
