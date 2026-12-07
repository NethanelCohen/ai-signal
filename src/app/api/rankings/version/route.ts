import { getRankingsVersion } from "@/lib/queries";
import { isDbConfigured } from "@/lib/db";

export async function GET() {
  if (!isDbConfigured()) return Response.json({ version: "none" });
  const version = await getRankingsVersion();
  return Response.json({ version }, { headers: { "cache-control": "no-store" } });
}
