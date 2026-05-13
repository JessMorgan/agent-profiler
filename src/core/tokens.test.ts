import { describe, it, expect } from "vitest";
import { estimateTokens } from "./tokens.js";

describe("estimateTokens", () => {
  it("should return 0 for empty text", () => {
    expect(estimateTokens("")).toBe(0);
  });

  it("should return 0 for null or undefined text", () => {
    expect(estimateTokens(null as any)).toBe(0);
    expect(estimateTokens(undefined as any)).toBe(0);
  });

  it("should return at least 1 token for any non-empty text", () => {
    expect(estimateTokens("a")).toBe(1);          // 1/4 -> ceil 1
    expect(estimateTokens("ab")).toBe(1);          // 2/4 -> ceil 1
    expect(estimateTokens("abc")).toBe(1);         // 3/4 -> ceil 1
    expect(estimateTokens("a".repeat(4))).toBe(1); // 4/4 -> ceil 1
  });

  it("should estimate tokens correctly based on text length", () => {
    // 1-4 characters = 1 token
    expect(estimateTokens("abcd")).toBe(1);
    
    // 5-8 characters = 2 tokens
    expect(estimateTokens("abcde")).toBe(2);
    expect(estimateTokens("abcdefgh")).toBe(2);
    
    // 9-12 characters = 3 tokens
    expect(estimateTokens("abcdefghijk")).toBe(3);
    
    // 13-16 characters = 4 tokens
    expect(estimateTokens("abcdefghijklmnop")).toBe(4);
  });

  it("should handle large text appropriately", () => {
    const longText = "a".repeat(1000);
    expect(estimateTokens(longText)).toBe(250);
  });

  it("should handle whitespace text", () => {
    expect(estimateTokens("   ")).toBe(1);
    expect(estimateTokens("\n\t")).toBe(1);
  });

  it("should round up to nearest whole number", () => {
    expect(estimateTokens("a".repeat(5))).toBe(2);  // 5/4 = 1.25 -> 2
    expect(estimateTokens("a".repeat(7))).toBe(2);  // 7/4 = 1.75 -> 2
  });

  it("should handle edge cases", () => {
    expect(estimateTokens("a".repeat(3))).toBe(1);   // 3/4 = 0.75 -> 1 
    expect(estimateTokens("a".repeat(4))).toBe(1);   // 4/4 = 1 -> 1
    expect(estimateTokens("a".repeat(5))).toBe(2);   // 5/4 = 1.25 -> 2
  });
});