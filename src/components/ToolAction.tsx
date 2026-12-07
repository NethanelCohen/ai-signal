"use client";

import Link from "next/link";
import { CopyButton } from "./CopyButton";
import { Icon } from "./Icon";
import { primaryAction, type ToolLite } from "@/lib/tools";
import { recordActivity, trackOpen } from "@/lib/client-store";

type Ctx = { task?: { id: string; name: string } | null };

/** The single primary action of a tool. Records local history and the anonymous open count. */
export function ToolAction({ tool, task, record = true }: { tool: Pick<ToolLite, "slug" | "name" | "cta" | "prompt">; record?: boolean } & Ctx) {
  const a = primaryAction(tool);
  const done = () => {
    trackOpen(tool.slug);
    if (!record) return;
    recordActivity(
      task
        ? { slug: tool.slug, tool: tool.name, kind: "pick", title: task.name, href: `/do/${task.id}#rec-${tool.slug}` }
        : {
            slug: tool.slug,
            tool: tool.name,
            kind: "opened",
            title: a.kind === "copy" ? "העתקת פרומפט" : a.kind === "open" ? "פתחת את הכלי" : "התחלת הגדרה",
            href: `/topics/${tool.slug}#quickstart`,
          },
    );
  };
  if (a.kind === "copy") return <CopyButton text={tool.prompt!} className="btn btn-glow" onCopied={done} />;
  if (a.kind === "open")
    return (
      <a href={a.href} target="_blank" rel="noopener noreferrer" className="btn btn-glow" onClick={done}>
        <Icon name="external" size={18} /> {a.label}
        <span className="sr-only"> (נפתח בלשונית חדשה)</span>
      </a>
    );
  return (
    <Link href={a.href} className="btn btn-glow" onClick={done}>
      <Icon name="gear" size={18} /> {a.label}
    </Link>
  );
}
