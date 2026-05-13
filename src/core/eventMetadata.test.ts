import { describe, it, expect } from "vitest";
import { parseMcpToolName, deriveIngestFields } from "./eventMetadata.js";
import type { NormalizedAgentEvent } from "./normalize.js";

describe("parseMcpToolName", () => {
  it("parses mcp__server__tool format", () => {
    const result = parseMcpToolName("mcp__filesystem__read_file");
    expect(result.mcpServer).toBe("filesystem");
    expect(result.mcpTool).toBe("read_file");
  });

  it("parses mcp__server__tool__subtool format", () => {
    const result = parseMcpToolName("mcp__github__search__code");
    expect(result.mcpServer).toBe("github");
    expect(result.mcpTool).toBe("search__code");
  });

  it("parses MCP: server:tool format", () => {
    const result = parseMcpToolName("MCP: filesystem:read_file");
    expect(result.mcpServer).toBe("filesystem");
    expect(result.mcpTool).toBe("read_file");
  });

  it("returns nulls for non-MCP tool names", () => {
    const result = parseMcpToolName("Bash");
    expect(result.mcpServer).toBeNull();
    expect(result.mcpTool).toBeNull();
  });

  it("returns nulls for empty string", () => {
    const result = parseMcpToolName("");
    expect(result.mcpServer).toBeNull();
    expect(result.mcpTool).toBeNull();
  });

  it("returns nulls for whitespace-only strings", () => {
    const result = parseMcpToolName("   ");
    expect(result.mcpServer).toBeNull();
    expect(result.mcpTool).toBeNull();
  });

  it("handles mcp__ prefix with only two parts", () => {
    const result = parseMcpToolName("mcp__tool");
    expect(result.mcpServer).toBeNull();
    expect(result.mcpTool).toBeNull();
  });

  it("handles MCP: prefix with no separator", () => {
    const result = parseMcpToolName("MCP: filesystem");
    expect(result.mcpServer).toBeNull();
    expect(result.mcpTool).toBeNull();
  });
});

describe("deriveIngestFields", () => {
  const baseNormalized: NormalizedAgentEvent = {
    source: "cursor",
    sourceEvent: "beforeSubmitPrompt",
    role: "user_prompt",
    observableText: "hello",
    estimatedInputTokens: 1,
    estimatedOutputTokens: 0,
    estimatedTotalTokens: 1,
    rawPayload: { prompt: "hello" },
  };

  it("derives user_prompt_submit kind for cursor beforeSubmitPrompt", () => {
    const result = deriveIngestFields(
      "cursor",
      "beforeSubmitPrompt",
      { prompt: "hello" },
      '{"prompt":"hello"}',
      baseNormalized,
    );
    expect(result.interactionKind).toBe("user_prompt_submit");
    expect(result.toolPhase).toBeNull();
    expect(result.promptFingerprint).toBeTruthy();
    expect(result.payloadByteLength).toBeGreaterThan(0);
  });

  it("derives tool_request with pre phase for preToolUse", () => {
    const result = deriveIngestFields(
      "cursor",
      "preToolUse",
      { tool_use_id: "call-1", tool_name: "Bash" },
      '{"tool_use_id":"call-1","tool_name":"Bash"}',
      { ...baseNormalized, sourceEvent: "preToolUse", role: "tool_call" },
    );
    expect(result.interactionKind).toBe("tool_request");
    expect(result.toolPhase).toBe("pre");
    expect(result.correlationId).toBe("call-1");
    expect(result.toolCanonicalName).toBe("Bash");
  });

  it("derives tool_result_event with post phase for postToolUse", () => {
    const result = deriveIngestFields(
      "cursor",
      "postToolUse",
      { tool_use_id: "call-1", tool_name: "Read" },
      '{"tool_use_id":"call-1","tool_name":"Read"}',
      { ...baseNormalized, sourceEvent: "postToolUse", role: "tool_result" },
    );
    expect(result.interactionKind).toBe("tool_result_event");
    expect(result.toolPhase).toBe("post");
  });

  it("derives tool_failure_event for postToolUseFailure", () => {
    const result = deriveIngestFields(
      "cursor",
      "postToolUseFailure",
      { tool_use_id: "call-1" },
      '{"tool_use_id":"call-1"}',
      { ...baseNormalized, sourceEvent: "postToolUseFailure", role: "tool_failure" },
    );
    expect(result.interactionKind).toBe("tool_failure_event");
    expect(result.toolPhase).toBe("failure");
  });

  it("derives session_start for cursor start event", () => {
    const result = deriveIngestFields(
      "cursor",
      "start",
      {},
      "{}",
      { ...baseNormalized, sourceEvent: "start", role: "session_start" },
    );
    expect(result.interactionKind).toBe("session_start");
  });

  it("derives session_stop for cursor stop event", () => {
    const result = deriveIngestFields(
      "cursor",
      "stop",
      {},
      "{}",
      { ...baseNormalized, sourceEvent: "stop", role: "session_stop" },
    );
    expect(result.interactionKind).toBe("session_stop");
  });

  it("extracts correlationId from various field names", () => {
    const tests = [
      { payload: { tool_use_id: "tid-1" }, expected: "tid-1" },
      { payload: { toolUseId: "tid-2" }, expected: "tid-2" },
      { payload: { toolCallId: "tid-3" }, expected: "tid-3" },
      { payload: { callId: "tid-4" }, expected: "tid-4" },
      { payload: { id: "tid-5" }, expected: "tid-5" },
      { payload: { invocationId: "tid-6" }, expected: "tid-6" },
    ];
    for (const { payload, expected } of tests) {
      const result = deriveIngestFields(
        "cursor",
        "preToolUse",
        payload,
        JSON.stringify(payload),
        { ...baseNormalized, sourceEvent: "preToolUse", role: "tool_call" },
      );
      expect(result.correlationId).toBe(expected);
    }
  });

  it("extracts toolCanonicalName from payload fields", () => {
    const payload = { tool_name: "Bash", tool_use_id: "call-1" };
    const result = deriveIngestFields(
      "cursor",
      "preToolUse",
      payload,
      JSON.stringify(payload),
      { ...baseNormalized, sourceEvent: "preToolUse", role: "tool_call" },
    );
    expect(result.toolCanonicalName).toBe("Bash");
  });

  it("extracts toolCanonicalName from tool_input when not in top-level", () => {
    const payload = {
      tool_use_id: "call-1",
      tool_input: { command: "Bash", args: ["ls"] },
    };
    const result = deriveIngestFields(
      "cursor",
      "preToolUse",
      payload,
      JSON.stringify(payload),
      { ...baseNormalized, sourceEvent: "preToolUse", role: "tool_call" },
    );
    expect(result.toolCanonicalName).toBe("Bash");
  });

  it("derives reason for unhandled event names", () => {
    const result = deriveIngestFields(
      "cursor",
      "randomEvent",
      {},
      "{}",
      { ...baseNormalized, sourceEvent: "randomEvent", role: "unknown" },
    );
    expect(result.interactionKind).toBe("other:randomEvent");
  });

  it("handles Codex session_start kind", () => {
    const result = deriveIngestFields(
      "codex",
      "SessionStart",
      {},
      "{}",
      { ...baseNormalized, sourceEvent: "SessionStart", role: "session_start" },
    );
    expect(result.interactionKind).toBe("session_start");
  });

  it("handles Codex UserPromptSubmit kind", () => {
    const result = deriveIngestFields(
      "codex",
      "UserPromptSubmit",
      { prompt: "hello" },
      '{"prompt":"hello"}',
      { ...baseNormalized, sourceEvent: "UserPromptSubmit", role: "user_prompt" },
    );
    expect(result.interactionKind).toBe("user_prompt_submit");
    expect(result.promptFingerprint).toBeTruthy();
  });

  it("generates fingerprint for prompt text", () => {
    const result = deriveIngestFields(
      "cursor",
      "beforeSubmitPrompt",
      { prompt: "unique prompt text" },
      '{"prompt":"unique prompt text"}',
      { ...baseNormalized, sourceEvent: "beforeSubmitPrompt", role: "user_prompt" },
    );
    expect(result.promptFingerprint).toBeTruthy();
    expect(result.promptFingerprint!.length).toBe(64); // SHA-256 hex
  });

  it("handles MCP tool names correctly", () => {
    const payload = {
      tool_use_id: "mcp-1",
      tool_name: "mcp__filesystem__read_file",
    };
    const result = deriveIngestFields(
      "cursor",
      "preToolUse",
      payload,
      JSON.stringify(payload),
      { ...baseNormalized, sourceEvent: "preToolUse", role: "tool_call" },
    );
    expect(result.mcpServer).toBe("filesystem");
    expect(result.mcpTool).toBe("read_file");
  });
});
