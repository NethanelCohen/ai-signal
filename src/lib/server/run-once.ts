import { getSql } from "@/lib/db";
import { runPipeline, type RunTrigger } from "@/pipeline/run";
import { defaultDeps } from "@/pipeline/deps";
import { contentBundle } from "../../../content";

export async function runOnce(trigger: RunTrigger, sourceIds?: string[]) {
  return runPipeline(getSql(), defaultDeps(), { trigger, content: contentBundle, sourceIds });
}
