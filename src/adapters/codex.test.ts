import { describe, it, expect } from "vitest";
import { normalizeCodexEvent } from "./codex.js";

describe("normalizeCodexEvent", () => {
  it("handles SessionStart event", () => {
    const result = normalizeCodexEvent("SessionStart", {
      source: "terminal",
      session_id: "sess-abc",
    });
    expect(result.source).toBe("codex");
    expect(result.role).toBe("session_start");
    expect(result.sessionId).toBe("sess-abc");
    expect(result.observableText).toBe("terminal");
  });

  it("handles UserPromptSubmit event", () => {
    const result = normalizeCodexEvent("UserPromptSubmit", {
      prompt: "implement feature X",
      session_id: "sess-abc",
      turn_id: "turn-1",
      model: "claude-3.5",
    });
    expect(result.role).toBe("user_prompt");
    expect(result.observableText).toBe("implement feature X");
    expect(result.turnId).toBe("turn-1");
    expect(result.model).toBe("claude-3.5");
  });

  it("handles PreToolUse event", () => {
    const result = normalizeCodexEvent("PreToolUse", {
      tool_name: "Bash",
      tool_input: { command: "npm test" },
      session_id: "sess-abc",
    });
    expect(result.role).toBe("tool_call");
    expect(result.observableText).toContain("Bash");
    expect(result.observableText).toContain("npm test");
  });

  it("handles PostToolUse with Bash as shell_output", () => {
    const result = normalizeCodexEvent("PostToolUse", {
      tool_name: "Bash",
      tool_response: { stdout: "test output" },
    });
    expect(result.role).toBe("shell_output");
    expect(result.observableText).toContain("Bash");
  });

  it("handles PostToolUse with apply_patch as file_edit", () => {
    const result = normalizeCodexEvent("PostToolUse", {
      tool_name: "apply_patch",
      tool_response: { patch: "diff content" },
    });
    expect(result.role).toBe("file_edit");
  });

  it("handles PostToolUse with Edit as file_edit", () => {
    const result = normalizeCodexEvent("PostToolUse", {
      tool_name: "Edit",
      tool_response: { content: "edited text" },
    });
    expect(result.role).toBe("file_edit");
  });

  it("handles PostToolUse with Write as file_edit", () => {
    const result = normalizeCodexEvent("PostToolUse", {
      tool_name: "Write",
      tool_response: { path: "/file.txt" },
    });
    expect(result.role).toBe("file_edit");
  });

  it("handles PostToolUse with other tool as tool_result", () => {
    const result = normalizeCodexEvent("PostToolUse", {
      tool_name: "Read",
      tool_response: { content: "file content" },
    });
    expect(result.role).toBe("tool_result");
  });

  it("handles PostToolUse with lowercase bash tool_name", () => {
    const result = normalizeCodexEvent("PostToolUse", {
      tool_name: "bash",
      tool_response: { stdout: "output" },
    });
    expect(result.role).toBe("shell_output");
  });

  it("handles Stop event", () => {
    const result = normalizeCodexEvent("Stop", {
      last_assistant_message: "Task complete",
    });
    expect(result.role).toBe("session_stop");
    expect(result.observableText).toBe("Task complete");
  });

  it("handles unknown event names", () => {
    const result = normalizeCodexEvent("UnknownEvent", {
      someField: "value",
    });
    expect(result.role).toBe("unknown");
  });

  it("handles null/empty payload gracefully", () => {
    const result = normalizeCodexEvent("UserPromptSubmit", {});
    expect(result.role).toBe("user_prompt");
    expect(result.observableText).toBe("");
  });

  it("estimates input tokens for user_prompt", () => {
    const result = normalizeCodexEvent("UserPromptSubmit", {
      prompt: "hello world",
      session_id: "s-1",
    });
    expect(result.estimatedInputTokens).toBeGreaterThan(0);
    expect(result.estimatedOutputTokens).toBe(0);
  });

  it("estimates output tokens for shell_output", () => {
    const result = normalizeCodexEvent("PostToolUse", {
      tool_name: "Bash",
      tool_response: { stdout: "a".repeat(100) },
    });
    expect(result.estimatedInputTokens).toBe(0);
    expect(result.estimatedOutputTokens).toBeGreaterThan(0);
  });

  it("session_stop role estimates output tokens for Stop", () => {
    const result = normalizeCodexEvent("Stop", {
      last_assistant_message: "Done",
    });
    expect(result.estimatedOutputTokens).toBeGreaterThan(0);
  });

  it("sets sourceEvent correctly", () => {
    const result = normalizeCodexEvent("PreToolUse", {});
    expect(result.sourceEvent).toBe("PreToolUse");
  });

  it("extracts cwd as repoPath", () => {
    const result = normalizeCodexEvent("SessionStart", {
      cwd: "/home/user/project",
    });
    expect(result.repoPath).toBe("/home/user/project");
  });

  it("handles stringifyToolPayload for null/undefined tool_input", () => {
    const result = normalizeCodexEvent("PreToolUse", {
      tool_name: "Read",
    });
    // null or undefined tool_input should produce just the tool name
    expect(result.observableText).toBe("Read");
  });
});
