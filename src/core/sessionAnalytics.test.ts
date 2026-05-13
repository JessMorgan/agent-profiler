import { describe, it, expect } from "vitest";
import { analyzeSession, formatTokens } from "./sessionAnalytics.js";
import type { StoredEvent } from "./db.js";

// Mock a StoredEvent with required fields
function mockEvent(overrides: Partial<StoredEvent> & { createdAt?: Date }): StoredEvent {
  const now = overrides.createdAt ?? new Date("2025-01-01T00:00:00Z");
  return {
    id: 1,
    createdAt: now.toISOString(),
    source: "cursor",
    sourceEvent: "beforeSubmitPrompt",
    repoPath: "/home/user/project",
    sessionId: "sess-1",
    turnId: "turn-1",
    model: "gpt-4",
    role: "user_prompt",
    observableText: "hello",
    estimatedInputTokens: 10,
    estimatedOutputTokens: 0,
    estimatedTotalTokens: 10,
    rawPayload: '{"prompt":"hello"}',
    workspacePath: "/home/user/project",
    workspaceHomeRelPath: "user/project",
    workspaceDisplayPath: "~/user/project",
    gitRepoRoot: "/home/user/project",
    gitRepoRootHomeRelPath: "user/project",
    gitRepoRootDisplayPath: "~/user/project",
    gitRepoName: "project",
    gitBranch: "main",
    interactionKind: "user_prompt_submit",
    correlationId: null,
    toolCanonicalName: null,
    mcpServer: null,
    mcpTool: null,
    payloadByteLength: 20,
    promptFingerprint: "abc123",
    ...overrides,
  } as StoredEvent;
}

describe("analyzeSession", () => {
  it("returns null for empty events array", () => {
    expect(analyzeSession([], { contextAuditRoot: "/tmp" })).toBeNull();
  });

  it("returns a report for a single event", () => {
    const events = [mockEvent({ id: 1 })];
    const report = analyzeSession(events, { contextAuditRoot: "/tmp" });
    expect(report).not.toBeNull();
    expect(report!.source).toBe("cursor");
    expect(report!.sessionShape.turns).toBe(1);
    expect(report!.usage.total).toBe(10);
    expect(report!.efficiencyScore).toBe(100);
  });

  it("calculates duration from first to last event", () => {
    const t1 = new Date("2025-01-01T00:00:00Z");
    const t2 = new Date("2025-01-01T01:30:00Z"); // 90 minutes later
    const events = [
      mockEvent({ id: 1, createdAt: t1, role: "session_start" }),
      mockEvent({ id: 2, createdAt: t2, role: "session_stop" }),
    ];
    const report = analyzeSession(events, { contextAuditRoot: "/tmp" });
    expect(report!.durationMinutes).toBe(90);
  });

  it("calculates input/output/shell/tool usage correctly", () => {
    const events = [
      mockEvent({ id: 1, role: "user_prompt", estimatedInputTokens: 50, estimatedOutputTokens: 0, estimatedTotalTokens: 50 }),
      mockEvent({ id: 2, role: "assistant_output", estimatedInputTokens: 0, estimatedOutputTokens: 100, estimatedTotalTokens: 100 }),
      mockEvent({ id: 3, role: "shell_output", estimatedInputTokens: 0, estimatedOutputTokens: 200, estimatedTotalTokens: 200 }),
      mockEvent({ id: 4, role: "tool_result", estimatedInputTokens: 0, estimatedOutputTokens: 150, estimatedTotalTokens: 150 }),
    ];
    const report = analyzeSession(events, { contextAuditRoot: "/tmp" });
    expect(report!.usage.input).toBe(50);
    expect(report!.usage.output).toBe(450); // 100 + 200 + 150
    expect(report!.usage.shellOutput).toBe(200);
    expect(report!.usage.toolResults).toBe(150);
    expect(report!.usage.total).toBe(500); // 50 + 100 + 200 + 150
  });

  it("detects same-file churn red flag", () => {
    const events = [
      mockEvent({
        id: 1,
        role: "file_edit",
        rawPayload: JSON.stringify({ filePath: "/home/user/project/src/main.ts" }),
        estimatedInputTokens: 0, estimatedOutputTokens: 10, estimatedTotalTokens: 10,
      }),
      mockEvent({
        id: 2,
        role: "file_edit",
        rawPayload: JSON.stringify({ filePath: "/home/user/project/src/main.ts" }),
        estimatedInputTokens: 0, estimatedOutputTokens: 10, estimatedTotalTokens: 10,
      }),
      mockEvent({
        id: 3,
        role: "file_edit",
        rawPayload: JSON.stringify({ filePath: "/home/user/project/src/main.ts" }),
        estimatedInputTokens: 0, estimatedOutputTokens: 10, estimatedTotalTokens: 10,
      }),
      mockEvent({
        id: 4,
        role: "file_edit",
        rawPayload: JSON.stringify({ filePath: "/home/user/project/src/main.ts" }),
        estimatedInputTokens: 0, estimatedOutputTokens: 10, estimatedTotalTokens: 10,
      }),
      mockEvent({
        id: 5,
        role: "file_edit",
        rawPayload: JSON.stringify({ filePath: "/home/user/project/src/main.ts" }),
        estimatedInputTokens: 0, estimatedOutputTokens: 10, estimatedTotalTokens: 10,
      }),
    ];
    const report = analyzeSession(events, { contextAuditRoot: "/tmp" });
    const churnFlag = report!.redFlags.find((f) => f.title === "same-file churn");
    expect(churnFlag).toBeDefined();
    expect(churnFlag!.severity).toBe("HIGH");
    expect(report!.efficiencyScore).toBeLessThan(100);
  });

  it("detects shell output noise red flag", () => {
    const events = [
      mockEvent({
        id: 1,
        role: "shell_output",
        rawPayload: JSON.stringify({ command: "npm test" }),
        estimatedInputTokens: 0, estimatedOutputTokens: 5000, estimatedTotalTokens: 5000,
      }),
    ];
    const report = analyzeSession(events, { contextAuditRoot: "/tmp" });
    const shellFlag = report!.redFlags.find((f) => f.title === "shell output noise");
    expect(shellFlag).toBeDefined();
    expect(shellFlag!.severity).toBe("HIGH");
  });

  it("detects large tool result red flag", () => {
    const events = [
      mockEvent({
        id: 1,
        role: "tool_result",
        rawPayload: JSON.stringify({ tool_response: "big data" }),
        estimatedInputTokens: 0, estimatedOutputTokens: 5000, estimatedTotalTokens: 5000,
      }),
    ];
    const report = analyzeSession(events, { contextAuditRoot: "/tmp" });
    const toolFlag = report!.redFlags.find((f) => f.title === "large tool result");
    expect(toolFlag).toBeDefined();
    expect(toolFlag!.severity).toBe("MEDIUM");
  });

  it("detects thrashing loop red flag when failed shell commands repeat", () => {
    const events = [];
    for (let i = 0; i < 3; i++) {
      events.push(
        mockEvent({
          id: i * 2 + 1,
          role: "shell_command",
          estimatedInputTokens: 10, estimatedOutputTokens: 0, estimatedTotalTokens: 10,
        }),
        mockEvent({
          id: i * 2 + 2,
          role: "shell_output",
          rawPayload: JSON.stringify({ command: "npm test", stderr: "Error: failed" }),
          estimatedInputTokens: 0, estimatedOutputTokens: 100, estimatedTotalTokens: 100,
        }),
      );
    }
    const report = analyzeSession(events, { contextAuditRoot: "/tmp" });
    const thrashFlag = report!.redFlags.find((f) => f.title === "thrashing loop");
    expect(thrashFlag).toBeDefined();
    expect(thrashFlag!.severity).toBe("HIGH");
  });

  it("detects oversized prompt red flag", () => {
    const events = [
      mockEvent({
        id: 1,
        role: "user_prompt",
        estimatedInputTokens: 9000, estimatedOutputTokens: 0, estimatedTotalTokens: 9000,
      }),
    ];
    const report = analyzeSession(events, { contextAuditRoot: "/tmp" });
    const promptFlag = report!.redFlags.find((f) => f.title === "oversized prompt");
    expect(promptFlag).toBeDefined();
    expect(promptFlag!.severity).toBe("MEDIUM");
  });

  it("detects low-signal session red flag", () => {
    const events = [
      mockEvent({
        id: 1,
        role: "user_prompt",
        estimatedInputTokens: 5000, estimatedOutputTokens: 0, estimatedTotalTokens: 5000,
      }),
      mockEvent({
        id: 2,
        role: "assistant_output",
        estimatedInputTokens: 0, estimatedOutputTokens: 8000, estimatedTotalTokens: 8000,
      }),
    ];
    const report = analyzeSession(events, { contextAuditRoot: "/tmp" });
    const lowSignalFlag = report!.redFlags.find((f) => f.title === "low-signal session");
    expect(lowSignalFlag).toBeDefined();
    expect(lowSignalFlag!.severity).toBe("MEDIUM");
  });

  it("does not flag low-signal if file edits exist", () => {
    const events = [
      mockEvent({ id: 1, role: "user_prompt", estimatedInputTokens: 5000, estimatedOutputTokens: 0, estimatedTotalTokens: 5000 }),
      mockEvent({ id: 2, role: "file_edit", rawPayload: JSON.stringify({ filePath: "x.ts" }), estimatedInputTokens: 0, estimatedOutputTokens: 8000, estimatedTotalTokens: 8000 }),
    ];
    const report = analyzeSession(events, { contextAuditRoot: "/tmp" });
    const lowSignalFlag = report!.redFlags.find((f) => f.title === "low-signal session");
    expect(lowSignalFlag).toBeUndefined();
  });

  it("penalties reduce score but never below 0", () => {
    const events = [];
    for (let i = 0; i < 3; i++) {
      events.push(
        mockEvent({ id: i * 2 + 1, role: "shell_command", estimatedInputTokens: 10, estimatedOutputTokens: 0, estimatedTotalTokens: 10 }),
        mockEvent({ id: i * 2 + 2, role: "shell_output", rawPayload: JSON.stringify({ command: "npm test", stderr: "Error: failed" }), estimatedInputTokens: 0, estimatedOutputTokens: 5000, estimatedTotalTokens: 5000 }),
      );
    }
    const report = analyzeSession(events, { contextAuditRoot: "/tmp" });
    // Score should be reduced but not negative
    expect(report!.efficiencyScore).toBeGreaterThanOrEqual(0);
    expect(report!.efficiencyScore).toBeLessThan(100);
  });

  it("tracks largest events", () => {
    const events = [
      mockEvent({ id: 1, role: "user_prompt", estimatedInputTokens: 10, estimatedOutputTokens: 0, estimatedTotalTokens: 10 }),
      mockEvent({ id: 2, role: "assistant_output", estimatedInputTokens: 0, estimatedOutputTokens: 500, estimatedTotalTokens: 500 }),
      mockEvent({ id: 3, role: "tool_result", estimatedInputTokens: 0, estimatedOutputTokens: 1000, estimatedTotalTokens: 1000 }),
    ];
    const report = analyzeSession(events, { contextAuditRoot: "/tmp" });
    expect(report!.largestEvents.length).toBeLessThanOrEqual(10);
    // Largest event should be first
    expect(report!.largestEvents[0].estimatedTotalTokens).toBe(1000);
  });

  it("tracks session shape (turns, edits, shell, tool calls)", () => {
    const events = [
      mockEvent({ id: 1, role: "user_prompt", turnId: "t1" }),
      mockEvent({ id: 2, role: "tool_call", turnId: "t1" }),
      mockEvent({ id: 3, role: "shell_command", turnId: "t1" }),
      mockEvent({ id: 4, role: "file_edit", turnId: "t2", rawPayload: JSON.stringify({ filePath: "a.ts" }) }),
      mockEvent({ id: 5, role: "file_edit", turnId: "t2", rawPayload: JSON.stringify({ filePath: "b.ts" }) }),
    ];
    const report = analyzeSession(events, { contextAuditRoot: "/tmp" });
    expect(report!.sessionShape.turns).toBe(2);
    expect(report!.sessionShape.fileEdits).toBe(2);
    expect(report!.sessionShape.shellCalls).toBe(1);
    expect(report!.sessionShape.toolCalls).toBe(1);
  });

  it("generates recommendations from red flags", () => {
    const events = [
      mockEvent({ id: 1, role: "file_edit", rawPayload: JSON.stringify({ filePath: "x.ts" }) }),
      mockEvent({ id: 2, role: "file_edit", rawPayload: JSON.stringify({ filePath: "x.ts" }) }),
      mockEvent({ id: 3, role: "file_edit", rawPayload: JSON.stringify({ filePath: "x.ts" }) }),
      mockEvent({ id: 4, role: "file_edit", rawPayload: JSON.stringify({ filePath: "x.ts" }) }),
      mockEvent({ id: 5, role: "file_edit", rawPayload: JSON.stringify({ filePath: "x.ts" }) }),
    ];
    const report = analyzeSession(events, { contextAuditRoot: "/tmp" });
    expect(report!.recommendations.length).toBeGreaterThan(0);
  });

  it("provides a default recommendation when no red flags", () => {
    const events = [mockEvent({ id: 1 })];
    const report = analyzeSession(events, { contextAuditRoot: "/tmp" });
    expect(report!.recommendations.length).toBe(1);
    expect(report!.recommendations[0]).toContain("No major waste pattern");
  });
});

describe("formatTokens", () => {
  it("formats numbers with locale separators", () => {
    const result = formatTokens(1500);
    expect(result).toContain("1,500");
    expect(result).toContain("tokens");
  });

  it("formats 0 tokens", () => {
    expect(formatTokens(0)).toBe("~0 tokens");
  });

  it("formats large numbers", () => {
    expect(formatTokens(1000000)).toContain("1,000,000");
  });
});
