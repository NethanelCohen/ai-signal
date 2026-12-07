import type { ContentBundle } from "@/pipeline/content-sync";
import sources from "./sources.json";
import tasks from "./tasks.json";
import scoring from "./scoring.json";
import evaluations from "./evaluations.json";
import claudeCode from "./topics/claude-code.json";
import codexCli from "./topics/codex-cli.json";
import copilotCloudAgent from "./topics/copilot-cloud-agent.json";
import githubCopilot from "./topics/github-copilot.json";
import ollama from "./topics/ollama.json";
import mcp from "./topics/mcp.json";
import structuredOutputs from "./topics/structured-outputs.json";
import aiPrReview from "./topics/ai-pr-review.json";
import claudeApp from "./topics/claude-app.json";
import chatgpt from "./topics/chatgpt.json";
import geminiNotebook from "./topics/gemini-notebook.json";
import meetingActionItems from "./topics/meeting-action-items.json";

/** Repository content, synced into the database by every pipeline run (validated before publishing). */
export const contentBundle: ContentBundle = {
  sources,
  tasks,
  scoring,
  topics: [
    claudeApp,
    chatgpt,
    geminiNotebook,
    meetingActionItems,
    githubCopilot,
    claudeCode,
    codexCli,
    copilotCloudAgent,
    ollama,
    mcp,
    structuredOutputs,
    aiPrReview,
  ],
  evaluations,
};
