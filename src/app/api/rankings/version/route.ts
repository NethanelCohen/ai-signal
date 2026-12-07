import { getRankingsVersion } from "@/lib/queries";
import { connection } from "next/server";
import { isDbConfigured } from "@/lib/db";

export async function GET() {
  await connection();
  if (!isDbConfigured()) return Response.json({ version: "none" }, { headers: { "cache-control": "no-store" } });
  const version = await getRankingsVersion();
  return Response.json({ version }, { headers: { "cache-control": "no-store" } });
}
