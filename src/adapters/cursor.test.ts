import { describe, it, expect } from "vitest";
import { normalizeCursorEvent } from "./cursor.js";

describe("normalizeCursorEvent", () => {
  it("maps beforeSubmitPrompt to user_prompt role", () => {
    const result = normalizeCursorEvent("beforeSubmitPrompt", {
      prompt: "refactor this function",
      sessionId: "sess-1",
      turnId: "turn-1",
      model: "gpt-4",
    });
    expect(result.source).toBe("cursor");
    expect(result.role).toBe("user_prompt");
    expect(result.observableText).toBe("refactor this function");
    expect(result.sessionId).toBe("sess-1");
    expect(result.turnId).toBe("turn-1");
    expect(result.model).toBe("gpt-4");
  });

  it("maps afterAgentResponse to assistant_output role", () => {
    const result = normalizeCursorEvent("afterAgentResponse", {
      response: "Here is the refactored code",
    });
    expect(result.role).toBe("assistant_output");
    expect(result.observableText).toBe("Here is the refactored code");
  });

  it("maps afterAgentThought to assistant_output role", () => {
    const result = normalizeCursorEvent("afterAgentThought", {
      response: "thinking step by step",
    });
    expect(result.role).toBe("assistant_output");
  });

  it("maps afterShellExecution to shell_output role", () => {
    const result = normalizeCursorEvent("afterShellExecution", {
      command: "npm test",
      stdout: "all tests passed",
    });
    expect(result.role).toBe("shell_output");
    // Should prefer command, stdout, stderr, output
    // stdout comes before command in priority list
    expect(result.observableText).toBe("all tests passed");
  });

  it("maps afterFileEdit to file_edit role", () => {
    const result = normalizeCursorEvent("afterFileEdit", {
      text: "edited file content",
    });
    expect(result.role).toBe("file_edit");
  });

  it("maps preToolUse to tool_call role", () => {
    const result = normalizeCursorEvent("preToolUse", {
      tool_input: { command: "ls -la", file: "/tmp" },
    });
    expect(result.role).toBe("tool_call");
  });

  it("maps postToolUse to tool_result role", () => {
    const result = normalizeCursorEvent("postToolUse", {
      result: "command output here",
    });
    expect(result.role).toBe("tool_result");
  });

  it("maps postToolUseFailure to tool_failure role", () => {
    const result = normalizeCursorEvent("postToolUseFailure", {
      result: "Error: command failed",
    });
    expect(result.role).toBe("tool_failure");
  });

  it("maps start/sessionStart to session_start role", () => {
    const byStart = normalizeCursorEvent("start", { sessionId: "s-1" });
    const bySessionStart = normalizeCursorEvent("sessionStart", { sessionId: "s-1" });
    expect(byStart.role).toBe("session_start");
    expect(bySessionStart.role).toBe("session_start");
  });

  it("maps stop/sessionEnd to session_stop role", () => {
    const byStop = normalizeCursorEvent("stop", { sessionId: "s-1" });
    const byEnd = normalizeCursorEvent("sessionEnd", { sessionId: "s-1" });
    expect(byStop.role).toBe("session_stop");
    expect(byEnd.role).toBe("session_stop");
  });

  it("maps beforeShellExecution to shell_command role", () => {
    const result = normalizeCursorEvent("beforeShellExecution", {
      command: "npm install",
    });
    expect(result.role).toBe("shell_command");
  });

  it("maps beforeMCPExecution to tool_call role", () => {
    const result = normalizeCursorEvent("beforeMCPExecution", {
      tool_input: { server: "filesystem", tool: "read" },
    });
    expect(result.role).toBe("tool_call");
  });

  it("maps afterMCPExecution to tool_result role", () => {
    const result = normalizeCursorEvent("afterMCPExecution", {
      result: "file contents",
    });
    expect(result.role).toBe("tool_result");
  });

  it("maps beforeReadFile to tool_call role", () => {
    const result = normalizeCursorEvent("beforeReadFile", {
      tool_input: { path: "/file.txt" },
    });
    expect(result.role).toBe("tool_call");
  });

  it("maps preCompact to unknown role", () => {
    const result = normalizeCursorEvent("preCompact", {});
    expect(result.role).toBe("unknown");
  });

  it("maps unknown event names to unknown role", () => {
    const result = normalizeCursorEvent("completelyUnknown", {});
    expect(result.role).toBe("unknown");
  });

  it("handles null/empty payload gracefully", () => {
    const result = normalizeCursorEvent("beforeSubmitPrompt", {});
    expect(result.source).toBe("cursor");
    expect(result.role).toBe("user_prompt");
    expect(result.observableText).toBe("{}");
  });

  it("picks first string from prioritized fields", () => {
    const result = normalizeCursorEvent("beforeSubmitPrompt", {
      response: "should not pick this",
      prompt: "pick this prompt",
      message: "or this",
    });
    expect(result.observableText).toBe("pick this prompt");
  });

  it("handles array/object payload fields", () => {
    const result = normalizeCursorEvent("postToolUse", {
      result: { key: "value", nested: [1, 2, 3] },
    });
    expect(result.role).toBe("tool_result");
    expect(typeof result.observableText).toBe("string");
    expect(result.observableText.length).toBeGreaterThan(0);
  });

  it("extracts repoPath from payload", () => {
    const result = normalizeCursorEvent("start", {
      repoPath: "/home/user/project",
    });
    expect(result.repoPath).toBe("/home/user/project");
  });

  it("falls back to workspacePath for repoPath", () => {
    const result = normalizeCursorEvent("start", {
      workspacePath: "/home/user/other-project",
    });
    expect(result.repoPath).toBe("/home/user/other-project");
  });

  it("sets sourceEvent from event name", () => {
    const result = normalizeCursorEvent("postToolUseFailure", {});
    expect(result.sourceEvent).toBe("postToolUseFailure");
  });

  it("estimates input tokens for user_prompt", () => {
    const result = normalizeCursorEvent("beforeSubmitPrompt", { prompt: "hello" });
    expect(result.estimatedInputTokens).toBeGreaterThan(0);
    expect(result.estimatedOutputTokens).toBe(0);
    expect(result.estimatedTotalTokens).toBe(result.estimatedInputTokens);
  });

  it("estimates output tokens for assistant_output", () => {
    const result = normalizeCursorEvent("afterAgentResponse", {
      response: "a".repeat(100),
    });
    expect(result.estimatedInputTokens).toBe(0);
    expect(result.estimatedOutputTokens).toBeGreaterThan(0);
    expect(result.estimatedTotalTokens).toBe(result.estimatedOutputTokens);
  });

  it("stringifies JSON payload when no text key matches", () => {
    const result = normalizeCursorEvent("preCompact", {
      customField: "custom value",
    });
    expect(typeof result.observableText).toBe("string");
  });
});
