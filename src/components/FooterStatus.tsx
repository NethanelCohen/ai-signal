import { connection } from "next/server";
import { getSiteStatus } from "@/lib/queries";
import { isDbConfigured } from "@/lib/db";
import { formatHeDateTime } from "@/lib/week";

export async function FooterStatus() {
  await connection();
  if (!isDbConfigured()) return <p className="muted small">מסד הנתונים עדיין לא מחובר.</p>;
  const s = await getSiteStatus().catch(() => null);
  if (!s) return <p className="muted small">הסטטוס אינו זמין כרגע.</p>;
  return (
    <p className="muted small">
      בדיקת המקורות האחרונה:{" "}
      {s.last_source_check_at ? (
        <time dateTime={new Date(s.last_source_check_at).toISOString()}>{formatHeDateTime(s.last_source_check_at)}</time>
      ) : (
        "טרם בוצעה"
      )}
    </p>
  );
}
