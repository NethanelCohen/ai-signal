import Link from "next/link";
import { Icon } from "./Icon";
import { CAP_CATEGORIES, type CapCategory, type Capability } from "@/lib/capabilities";

export const CAT_ICON: Record<CapCategory, string> = {
  agents: "spark",
  automation: "gear",
  build: "chip",
  create: "play",
  voice: "meeting",
  meetings: "doc",
  dev: "code",
};

export function CatBadge({ category }: { category: CapCategory }) {
  return (
    <span className={`cat cat-${category}`}>
      <Icon name={CAT_ICON[category]} size={16} /> {CAP_CATEGORIES[category]}
    </span>
  );
}

/** One capability tile: the whole tile opens the capability page. */
export function CapTile({ c, fresh, ago, index }: { c: Capability; fresh: boolean; ago: string; index: number }) {
  const free = c.where.some((w) => w.access === "free");
  return (
    <li className={`tile tile-${c.category}`} style={{ animationDelay: `${Math.min(index, 10) * 40}ms` }}>
      <Link href={`/c/${c.slug}`} className="tile-link">
        <span className="tile-top">
          <CatBadge category={c.category} />
          <span className={fresh ? "tile-when is-fresh" : "tile-when"}>{fresh ? `חדש · ${ago}` : ago}</span>
        </span>
        <span className="tile-title">{c.title}</span>
        <span className="tile-hook">{c.hook}</span>
        <span className="tile-foot">
          <span className="tile-where">
            {c.where.slice(0, 2).map((w) => (
              <bdi key={w.name}>{w.name}</bdi>
            ))}
            {free && <span className="tag-free">יש חינם</span>}
          </span>
          <span className="tile-go" aria-hidden="true">
            נסו ←
          </span>
        </span>
      </Link>
    </li>
  );
}
