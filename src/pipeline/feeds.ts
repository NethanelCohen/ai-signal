import { XMLParser } from "fast-xml-parser";
import { parseFeedDate, toPlainText } from "./normalize";

export type FeedItem = {
  externalId: string | null;
  url: string | null;
  title: string;
  summary: string;
  publishedAt: Date | null;
  rawDate: string | null;
};

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  textNodeName: "#text",
  processEntities: false, // we decode a safe subset ourselves; avoids entity-expansion tricks
  trimValues: true,
  isArray: (name) => ["item", "entry", "link", "category"].includes(name),
});

function text(v: unknown): string {
  if (v === undefined || v === null) return "";
  if (typeof v === "string" || typeof v === "number") return String(v);
  if (typeof v === "object" && v && "#text" in v) return String((v as Record<string, unknown>)["#text"] ?? "");
  return "";
}

function atomLink(links: unknown): string | null {
  if (!Array.isArray(links)) return null;
  const alt =
    links.find((l) => typeof l === "object" && l && ((l as Record<string, string>)["@_rel"] ?? "alternate") === "alternate") ??
    links[0];
  if (typeof alt === "string") return alt;
  return (alt as Record<string, string>)?.["@_href"] ?? null;
}

/** Parse RSS 2.0 or Atom. Throws on non-feed input. */
export function parseFeed(xml: string): FeedItem[] {
  if (xml.length > 5_000_000) throw new Error("feed too large");
  const doc = parser.parse(xml) as Record<string, unknown>;
  const rss = doc.rss as Record<string, unknown> | undefined;
  if (rss?.channel) {
    const channel = rss.channel as Record<string, unknown>;
    const items = (channel.item as Record<string, unknown>[] | undefined) ?? [];
    return items.map((it) => {
      const linkVal = Array.isArray(it.link) ? text(it.link[0]) : text(it.link);
      const rawDate = text(it.pubDate) || text(it["dc:date"]) || null;
      return {
        externalId: text(it.guid) || null,
        url: linkVal || null,
        title: toPlainText(text(it.title), 300),
        summary: toPlainText(text(it.description) || text(it["content:encoded"])),
        publishedAt: parseFeedDate(rawDate),
        rawDate,
      };
    });
  }
  const feed = doc.feed as Record<string, unknown> | undefined;
  if (feed) {
    const entries = (feed.entry as Record<string, unknown>[] | undefined) ?? [];
    return entries.map((e) => {
      const rawDate = text(e.published) || text(e.updated) || null;
      return {
        externalId: text(e.id) || null,
        url: atomLink(e.link),
        title: toPlainText(text(e.title), 300),
        summary: toPlainText(text(e.summary) || text(e.content)),
        publishedAt: parseFeedDate(rawDate),
        rawDate,
      };
    });
  }
  throw new Error("not an RSS or Atom document");
}
