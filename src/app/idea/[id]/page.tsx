import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { HashFocus } from "@/components/HashFocus";
import { IdeaView } from "@/components/IdeaView";
import { Loading, RequireDb } from "@/components/States";
import { getDirectory } from "@/lib/queries";

export const metadata: Metadata = { title: "תוכנית אישית", robots: { index: false } };

export default function SavedIdeaPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <div className="task-page">
      <HashFocus />
      <nav aria-label="פירורי לחם" className="crumbs">
        <Link href="/idea">תוכנית אישית</Link>
      </nav>
      <RequireDb>
        <Suspense fallback={<Loading label="טוען את התוכנית…" />}>
          <Saved params={params} />
        </Suspense>
      </RequireDb>
    </div>
  );
}

async function Saved({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[a-z0-9]{6,16}$/.test(id)) notFound();
  const { tools } = await getDirectory();
  return <IdeaView id={id} tools={tools} />;
}
