import type { ContentBundle } from "@/pipeline/content-sync";
import sources from "./sources.json";
import tasks from "./tasks.json";
import scoring from "./scoring.json";
import evaluations from "./evaluations.json";
import claudeCode from "./topics/claude-code.json";
import codexCli from "./topics/codex-cli.json";
import copilotCloudAgent from "./topics/copilot-cloud-agent.json";
import ollama from "./topics/ollama.json";
import mcp from "./topics/mcp.json";
import structuredOutputs from "./topics/structured-outputs.json";
import aiPrReview from "./topics/ai-pr-review.json";

/** Repository content, synced into the database by every pipeline run (validated before publishing). */
export const contentBundle: ContentBundle = {
  sources,
  tasks,
  scoring,
  topics: [claudeCode, codexCli, copilotCloudAgent, ollama, mcp, structuredOutputs, aiPrReview],
  evaluations,
};
