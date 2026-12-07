import { Suspense } from "react";
import { connection } from "next/server";
import { CapabilityBoard } from "@/components/CapabilityBoard";
import { Loading } from "@/components/States";
import { CAP_CATEGORIES, liveCapabilities, nowMs, type CapFilter } from "@/lib/capabilities";

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || "";

export default function Dashboard({ searchParams }: { searchParams: SP }) {
  return (
    <>
      <div className="page-intro">
        <h1>מה אפשר לנסות היום</h1>
      </div>
      <Suspense fallback={<Loading label="טוען…" />}>
        <Board searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Board({ searchParams }: { searchParams: SP }) {
  await connection();
  const sp = await searchParams;
  const caps = liveCapabilities();
  const f = one(sp.filter);
  const category = one(sp.category);
  return (
    <CapabilityBoard
      caps={caps}
      now={nowMs()}
      initial={{
        q: one(sp.q).slice(0, 100),
        filter: (["new", "free"].includes(f) ? f : "all") as CapFilter,
        category: category in CAP_CATEGORIES ? category : "",
      }}
    />
  );
}
