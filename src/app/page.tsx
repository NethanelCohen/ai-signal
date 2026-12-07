import { Suspense } from "react";
import { connection } from "next/server";
import { CapabilityBoard } from "@/components/CapabilityBoard";
import { Loading } from "@/components/States";
import { liveCapabilities, nowMs } from "@/lib/capabilities";

export default function Dashboard() {
  return (
    <Suspense fallback={<Loading label="טוען…" />}>
      <Board />
    </Suspense>
  );
}

async function Board() {
  await connection();
  return <CapabilityBoard caps={liveCapabilities()} now={nowMs()} />;
}
