import { describe, it, expect } from "vitest";
import { estimateTokens } from "./tokens.js";

describe("estimateTokens", () => {
  it("returns 0 for empty string", () => {
    expect(estimateTokens("")).toBe(0);
  });

  it("returns 1 for a single character", () => {
    // Math.ceil(1/4) = 1, Math.max(1, 1) = 1
    expect(estimateTokens("a")).toBe(1);
  });

  it("returns 1 for 4 or fewer characters", () => {
    expect(estimateTokens("abcd")).toBe(1);
    expect(estimateTokens("abc")).toBe(1);
    expect(estimateTokens("ab")).toBe(1);
    expect(estimateTokens("a")).toBe(1);
  });

  it("returns ceil(length/4) for longer text", () => {
    expect(estimateTokens("hello world")).toBe(3); // 11/4 = 2.75 -> ceil = 3
    expect(estimateTokens("a".repeat(100))).toBe(25); // 100/4 = 25
    expect(estimateTokens("a".repeat(101))).toBe(26); // 101/4 = 25.25 -> ceil = 26
    expect(estimateTokens("a".repeat(400))).toBe(100);
  });

  it("handles whitespace-only strings", () => {
    expect(estimateTokens("   ")).toBe(1); // Math.max(1, ceil(3/4)) = 1
    expect(estimateTokens(" ".repeat(10))).toBe(3); // ceil(10/4) = 3
  });

  it("handles strings with newlines", () => {
    expect(estimateTokens("line1\nline2\nline3")).toBe(5); // 17 chars, ceil(17/4) = 5
  });

  it("handles Unicode characters", () => {
    // Note: emoji are surrogate pairs, so length is 2 each in JS
    expect(estimateTokens("😀")).toBe(1); // ceil(2/4) = 1, Math.max(1,1) = 1
    expect(estimateTokens("你好世界")).toBe(1); // 4 chars, ceil(4/4) = 1
    expect(estimateTokens("😀".repeat(10))).toBe(5); // 20 chars, ceil(20/4) = 5
  });

  it("returns at least 1 for any non-empty text", () => {
    expect(estimateTokens("x")).toBe(1);
    expect(estimateTokens("  ")).toBe(1);
    expect(estimateTokens("\n")).toBe(1);
    expect(estimateTokens("\t")).toBe(1);
  });

  it("handles falsy values robustly", () => {
    expect(estimateTokens("")).toBe(0);
  });
});
