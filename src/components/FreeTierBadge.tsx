import type { TopicContent } from "@/lib/content-schema";

const LABEL = { yes: "חינמי", limited: "חינמי עם מגבלות", no: "בתשלום" } as const;
const CLS = { yes: "badge-ok", limited: "badge-warn", no: "badge-paid" } as const;

export function FreeTierBadge({ tier }: { tier: TopicContent["free_tier"] }) {
  return (
    <span className={`badge ${CLS[tier.available]}`}>
      {LABEL[tier.available]}
      {tier.status !== "verified" && " · טרם אומת"}
    </span>
  );
}
