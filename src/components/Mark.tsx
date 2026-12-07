import type { ToolLite } from "@/lib/tools";

const HUES: Record<string, number> = { coding: 190, "local-models": 150, integration: 265, automation: 30, models: 300, research: 210, "dev-tools": 170, productivity: 330 };

/** Visual tile for a tool (monogram on a category colour) until real images exist. */
export function Mark({ tool, size }: { tool: Pick<ToolLite, "name" | "category">; size: "lg" | "sm" }) {
  const words = tool.name.replace(/\(.*?\)/g, " ").replace(/[^A-Za-z0-9א-ת ]/g, " ").split(" ").filter(Boolean);
  const latin = words.filter((w) => /^[A-Za-z0-9]/.test(w));
  const letters = (latin.length ? latin : words).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  return (
    <span className={`mark mark-${size}`} style={{ "--h": HUES[tool.category] ?? 220 } as React.CSSProperties} aria-hidden="true">
      {letters}
    </span>
  );
}

