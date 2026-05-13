import type { AgentEventSource, AgentEventRole, NormalizedAgentEvent } from "../core/normalize.js";
import { estimateTokens } from "../core/tokens.js";

/**
 * Normalize an OpenCode event payload into a NormalizedAgentEvent.
 *
 * OpenCode is a CLI-based AI coding agent (like Codex).
 * Observed event names:
 *   session_start, user_prompt, pre_tool_use, post_tool_use,
 *   tool_failure, assistant_response, shell_command, shell_output,
 *   file_edit, session_stop
 */
export function normalizeOpenCodeEvent(
  eventName: string,
  rawPayload: unknown,
): NormalizedAgentEvent {
  const payload = typeof rawPayload === "object" && rawPayload !== null ? (rawPayload as Record<string, unknown>) : {};

  // Determine role from event name
  const role = getOpenCodeRole(eventName);

  // Extract observable text: try fields in priority order
  const observableText = extractOpenCodeText(eventName, role, payload);

  // Estimate tokens - currently input tokens for user prompts, output for everything else
  let estimatedInputTokens = 0;
  let estimatedOutputTokens = 0;

  if (role === "user_prompt") {
    estimatedInputTokens = estimateTokens(observableText);
  } else {
    estimatedOutputTokens = estimateTokens(observableText);
  }

  // Get the raw payload string
  const rawPayloadString =
    typeof rawPayload === "string"
      ? rawPayload
      : JSON.stringify(rawPayload ?? {});

  return {
    source: "opencode",
    sourceEvent: eventName,
    repoPath: extractOpenCodeRepoPath(payload),
    sessionId: payload.sessionId as string | undefined,
    turnId: payload.turnId as string | undefined,
    model: payload.model as string | undefined,
    role,
    observableText,
    estimatedInputTokens,
    estimatedOutputTokens,
    estimatedTotalTokens: estimatedInputTokens + estimatedOutputTokens,
    rawPayload: rawPayloadString,
  };
}

function getOpenCodeRole(eventName: string): AgentEventRole {
  switch (eventName) {
    case "session_start":
      return "session_start";
    case "user_prompt":
      return "user_prompt";
    case "pre_tool_use":
      return "tool_call";
    case "post_tool_use":
      return "tool_result";
    case "tool_failure":
      return "tool_failure";
    case "assistant_response":
      return "assistant_output";
    case "shell_command":
      return "shell_command";
    case "shell_output":
      return "shell_output";
    case "file_edit":
      return "file_edit";
    case "session_stop":
      return "session_stop";
    default:
      return "unknown";
  }
}

const OPENCODE_TEXT_FIELDS = [
  "prompt",
  "response",
  "output",
  "stdout",
  "stderr",
  "command",
  "result",
  "tool_input",
  "tool_response",
  "file_path",
] as const;

function extractOpenCodeText(
  eventName: string,
  role: AgentEventRole,
  payload: Record<string, unknown>,
): string {
  // For pre_tool_use, format tool name + input
  if (role === "tool_call" && eventName === "pre_tool_use") {
    return stringifyToolPayload(payload.tool_name as string | undefined, payload.tool_input as Record<string, unknown> | undefined);
  }

  // For post_tool_use / tool_failure, format tool name + response
  if ((role === "tool_result" || role === "tool_failure") && (eventName === "post_tool_use" || eventName === "tool_failure")) {
    const toolName = (payload.tool_name as string) ?? "";
    const response = payload.tool_response as string | Record<string, unknown> | undefined;
    if (typeof response === "string") return `${toolName}: ${response}`;
    if (response) return `${toolName}: ${JSON.stringify(response)}`;
    return toolName;
  }

  // Try known text fields in priority order
  for (const field of OPENCODE_TEXT_FIELDS) {
    const val = payload[field];
    if (typeof val === "string" && val.length > 0) return val;
    if (typeof val === "object" && val !== null) {
      return JSON.stringify(val);
    }
  }

  // Fallback: JSON stringify the whole payload
  if (Object.keys(payload).length > 0) {
    return JSON.stringify(payload);
  }

  return "";
}

function stringifyToolPayload(
  toolName: string | undefined,
  toolInput: Record<string, unknown> | undefined,
): string {
  if (toolName && toolInput) {
    return `${toolName}: ${JSON.stringify(toolInput)}`;
  }
  if (toolName) return toolName;
  if (toolInput) return JSON.stringify(toolInput);
  return "";
}

function extractOpenCodeRepoPath(payload: Record<string, unknown>): string | undefined {
  return (payload.cwd ?? payload.repoPath ?? payload.workspacePath) as string | undefined;
}
