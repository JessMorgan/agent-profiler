import { describe, it, expect } from "vitest";
import { normalizeOpenCodeEvent } from "./opencode.js";

describe("normalizeOpenCodeEvent", () => {
  it("handles session_start event", () => {
    const result = normalizeOpenCodeEvent("session_start", {
      sessionId: "sess-001",
      model: "qwen3-coder:30b-64k",
      cwd: "/projects/test",
    });
    expect(result.source).toBe("opencode");
    expect(result.sourceEvent).toBe("session_start");
    expect(result.role).toBe("session_start");
    expect(result.sessionId).toBe("sess-001");
    expect(result.model).toBe("qwen3-coder:30b-64k");
    expect(result.repoPath).toBe("/projects/test");
  });

  it("handles user_prompt event", () => {
    const result = normalizeOpenCodeEvent("user_prompt", {
      prompt: "Add error handling to the database module",
      sessionId: "sess-001",
    });
    expect(result.role).toBe("user_prompt");
    expect(result.observableText).toBe("Add error handling to the database module");
    expect(result.estimatedInputTokens).toBeGreaterThan(0);
    expect(result.estimatedOutputTokens).toBe(0);
  });

  it("handles pre_tool_use event", () => {
    const result = normalizeOpenCodeEvent("pre_tool_use", {
      tool_name: "read_file",
      tool_input: { path: "src/db.ts" },
      tool_use_id: "call-1",
    });
    expect(result.role).toBe("tool_call");
    expect(result.observableText).toContain("read_file");
    expect(result.observableText).toContain("src/db.ts");
  });

  it("handles post_tool_use event", () => {
    const result = normalizeOpenCodeEvent("post_tool_use", {
      tool_name: "read_file",
      tool_response: "file contents here",
      tool_use_id: "call-1",
    });
    expect(result.role).toBe("tool_result");
    expect(result.observableText).toBe("read_file: file contents here");
  });

  it("handles tool_failure event", () => {
    const result = normalizeOpenCodeEvent("tool_failure", {
      tool_name: "edit_file",
      tool_response: "permission denied",
      tool_use_id: "call-2",
    });
    expect(result.role).toBe("tool_failure");
    expect(result.observableText).toContain("edit_file");
    expect(result.observableText).toContain("permission denied");
  });

  it("handles assistant_response event", () => {
    const result = normalizeOpenCodeEvent("assistant_response", {
      response: "I have updated the module with error handling.",
      model: "qwen3-coder:30b-64k",
    });
    expect(result.role).toBe("assistant_output");
    expect(result.observableText).toBe("I have updated the module with error handling.");
    expect(result.estimatedOutputTokens).toBeGreaterThan(0);
  });

  it("handles shell_command event", () => {
    const result = normalizeOpenCodeEvent("shell_command", {
      command: "npm test",
      sessionId: "sess-001",
    });
    expect(result.role).toBe("shell_command");
    expect(result.observableText).toBe("npm test");
  });

  it("handles shell_output event", () => {
    const result = normalizeOpenCodeEvent("shell_output", {
      stdout: "PASS  src/core/tokens.test.ts",
      stderr: "",
      command: "npm test",
    });
    expect(result.role).toBe("shell_output");
    // stdout comes before command in OPENCODE_TEXT_FIELDS priority
    expect(result.observableText).toBe("PASS  src/core/tokens.test.ts");
  });

  it("handles file_edit event", () => {
    const result = normalizeOpenCodeEvent("file_edit", {
      file_path: "src/core/db.ts",
      content: "new content",
    });
    expect(result.role).toBe("file_edit");
    expect(result.observableText).toBe("src/core/db.ts");
  });

  it("handles session_stop event", () => {
    const result = normalizeOpenCodeEvent("session_stop", {
      sessionId: "sess-001",
      turnCount: 15,
      totalTokens: 5000,
    });
    expect(result.role).toBe("session_stop");
    expect(result.sessionId).toBe("sess-001");
  });

  it("returns unknown role for unrecognised event names", () => {
    const result = normalizeOpenCodeEvent("custom_event", {});
    expect(result.role).toBe("unknown");
    expect(result.source).toBe("opencode");
  });

  it("handles empty payload gracefully", () => {
    const result = normalizeOpenCodeEvent("session_start", {});
    expect(result.observableText).toBe("");
    expect(result.estimatedTotalTokens).toBe(0);
  });

  it("handles payload with string rawPayload", () => {
    const result = normalizeOpenCodeEvent("session_start", "raw string payload");
    expect(result.source).toBe("opencode");
  });
});
