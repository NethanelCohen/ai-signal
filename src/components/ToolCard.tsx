import Link from "next/link";
import { ToolAction } from "./ToolAction";
import { Icon } from "./Icon";
import { primaryAction, type ToolLite } from "@/lib/tools";

/** Short tool card: name, one sentence, one primary action, what's needed to start. */
export function ToolCard({
  tool,
  reason,
  task,
  meta,
  index = 0,
  headingLevel = 3,
  id,
}: {
  tool: ToolLite;
  reason?: string;
  task?: { id: string; name: string } | null;
  meta?: React.ReactNode;
  index?: number;
  headingLevel?: 2 | 3;
  id?: string;
}) {
  const H = headingLevel === 2 ? "h2" : "h3";
  const a = primaryAction(tool);
  return (
    <article className="tool-card" id={id} style={{ animationDelay: `${index * 50}ms` }}>
      <div className="tool-main">
        <H className="tool-name">
          <Link href={`/topics/${tool.slug}`}>
            <bdi>{tool.name}</bdi>
          </Link>
        </H>
        {meta && <span className="tool-meta">{meta}</span>}
        <p className="tool-line">{reason ?? tool.goal}</p>
      </div>
      <div className="tool-act">
        <ToolAction tool={tool} task={task} />
        <p className="tool-needs">
          {tool.start_line}
          {a.kind !== "quickstart" && (
            <>
              {" · "}
              <Link href={`/topics/${tool.slug}#quickstart`}>התחלה מהירה</Link>
            </>
          )}
        </p>
        {tool.data_notice && (
          <details className="tool-data">
            <summary>
              <Icon name="shield" size={14} /> נשלח אל <bdi>{tool.data_notice.service}</bdi>
            </summary>
            <p>{tool.data_notice.sends}</p>
          </details>
        )}
      </div>
    </article>
  );
}
